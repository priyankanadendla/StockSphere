const db = require('../db');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');

function getCountOrThrow(id) {
  const count = db.prepare('SELECT * FROM cycle_counts WHERE id=?').get(Number(id));
  if (!count) throw new NotFoundError('Cycle count not found');
  return count;
}

function listCycleCounts() {
  return db.prepare(`
    SELECT c.*,
      COUNT(i.id) AS total_items,
      SUM(CASE WHEN i.counted_quantity IS NOT NULL THEN 1 ELSE 0 END) AS counted_items,
      SUM(CASE WHEN i.counted_quantity IS NOT NULL AND i.variance != 0 THEN 1 ELSE 0 END) AS variance_items
    FROM cycle_counts c
    LEFT JOIN cycle_count_items i ON i.cycle_count_id=c.id
    GROUP BY c.id
    ORDER BY c.created_at DESC, c.id DESC
  `).all();
}

function getCycleCount(rawId) {
  const count = getCountOrThrow(rawId);
  const items = db.prepare(`
    SELECT i.id, i.product_id, p.sku, p.name,
      i.expected_quantity, i.counted_quantity,
      CASE WHEN i.counted_quantity IS NULL THEN NULL
           ELSE i.counted_quantity - i.expected_quantity END AS variance,
      i.counted_at
    FROM cycle_count_items i
    JOIN products p ON p.id=i.product_id
    WHERE i.cycle_count_id=?
    ORDER BY p.name COLLATE NOCASE, p.sku
  `).all(count.id);
  return {
    ...count,
    items,
    summary: {
      totalItems: items.length,
      countedItems: items.filter((item) => item.counted_quantity !== null).length,
      varianceItems: items.filter((item) => item.variance !== null && item.variance !== 0).length
    }
  };
}

function createCycleCount(payload = {}, userId = null) {
  const title = String(payload.title || '').trim();
  if (!title || title.length > 120) {
    throw new ValidationError('Cycle count title is required and must be 120 characters or fewer');
  }

  const requestedIds = payload.productIds;
  if (requestedIds !== undefined && (!Array.isArray(requestedIds) || requestedIds.length === 0)) {
    throw new ValidationError('productIds must be a non-empty array when provided');
  }
  if (requestedIds && requestedIds.length > 5000) {
    throw new ValidationError('A cycle count cannot include more than 5,000 products');
  }

  const runCreate = db.transaction(() => {
    let products;
    if (requestedIds) {
      const ids = [...new Set(requestedIds.map(Number))];
      if (ids.length !== requestedIds.length || ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
        throw new ValidationError('productIds must contain unique positive integers');
      }
      const placeholders = ids.map(() => '?').join(',');
      products = db.prepare(`SELECT id, quantity FROM products WHERE id IN (${placeholders}) ORDER BY id`).all(...ids);
      if (products.length !== ids.length) {
        throw new ValidationError('One or more selected products do not exist');
      }
    } else {
      products = db.prepare('SELECT id, quantity FROM products ORDER BY id').all();
    }
    if (!products.length) throw new ValidationError('There are no products to count');

    const reference = `CC-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const result = db.prepare(`
      INSERT INTO cycle_counts(reference,title,created_by)
      VALUES(?,?,?)
    `).run(reference, title, userId || null);
    const insertItem = db.prepare(`
      INSERT INTO cycle_count_items(cycle_count_id,product_id,expected_quantity)
      VALUES(?,?,?)
    `);
    for (const product of products) {
      insertItem.run(result.lastInsertRowid, product.id, product.quantity);
    }
    return Number(result.lastInsertRowid);
  });

  return getCycleCount(runCreate());
}

function recordCounts(rawId, payload = {}) {
  const count = getCountOrThrow(rawId);
  if (count.status !== 'IN_PROGRESS') throw new ConflictError('Only in-progress cycle counts can be edited');
  if (!Array.isArray(payload.items) || !payload.items.length) {
    throw new ValidationError('Provide at least one counted item');
  }

  const update = db.prepare(`
    UPDATE cycle_count_items
    SET counted_quantity=?, counted_at=CURRENT_TIMESTAMP
    WHERE cycle_count_id=? AND product_id=?
  `);
  const run = db.transaction(() => {
    for (const item of payload.items) {
      const productId = Number(item.productId);
      const countedQuantity = Number(item.countedQuantity);
      if (!Number.isSafeInteger(productId) || productId <= 0 ||
          !Number.isSafeInteger(countedQuantity) || countedQuantity < 0) {
        throw new ValidationError('Each item requires a positive productId and non-negative whole countedQuantity');
      }
      const result = update.run(countedQuantity, count.id, productId);
      if (!result.changes) {
        throw new ValidationError(`Product ${productId} is not part of this cycle count`);
      }
    }
    db.prepare('UPDATE cycle_counts SET updated_at=CURRENT_TIMESTAMP WHERE id=?').run(count.id);
  });
  run();
  return getCycleCount(count.id);
}

function reconcileCycleCount(rawId) {
  const count = getCountOrThrow(rawId);
  if (count.status !== 'IN_PROGRESS') throw new ConflictError('Only in-progress cycle counts can be reconciled');

  const run = db.transaction(() => {
    const pending = db.prepare(`
      SELECT COUNT(*) AS total FROM cycle_count_items
      WHERE cycle_count_id=? AND counted_quantity IS NULL
    `).get(count.id).total;
    if (pending > 0) {
      throw new ValidationError(`Record physical counts for all products before reconciliation (${pending} remaining)`);
    }

    const items = db.prepare(`
      SELECT i.product_id, i.expected_quantity, i.counted_quantity, p.quantity AS current_quantity
      FROM cycle_count_items i
      JOIN products p ON p.id=i.product_id
      WHERE i.cycle_count_id=?
    `).all(count.id);

    const updateProduct = db.prepare(`
      UPDATE products SET quantity=?, updated_at=CURRENT_TIMESTAMP WHERE id=?
    `);
    const movement = db.prepare(`
      INSERT INTO stock_movements(product_id,change_amount,reason,note)
      VALUES(?,?,?,?)
    `);
    let adjustedItems = 0;
    for (const item of items) {
      const delta = item.counted_quantity - item.current_quantity;
      if (delta !== 0) {
        updateProduct.run(item.counted_quantity, item.product_id);
        movement.run(
          item.product_id,
          delta,
          'Cycle count reconciliation',
          `${count.reference}: snapshot ${item.expected_quantity}, counted ${item.counted_quantity}`
        );
        adjustedItems += 1;
      }
    }
    db.prepare(`
      UPDATE cycle_counts
      SET status='RECONCILED', reconciled_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(count.id);
    return adjustedItems;
  });

  const adjustedItems = run();
  return { ...getCycleCount(count.id), adjustedItems };
}

function cancelCycleCount(rawId) {
  const count = getCountOrThrow(rawId);
  if (count.status !== 'IN_PROGRESS') throw new ConflictError('Only in-progress cycle counts can be cancelled');
  db.prepare(`
    UPDATE cycle_counts SET status='CANCELLED', updated_at=CURRENT_TIMESTAMP WHERE id=?
  `).run(count.id);
  return getCycleCount(count.id);
}

module.exports = {
  listCycleCounts,
  getCycleCount,
  createCycleCount,
  recordCounts,
  reconcileCycleCount,
  cancelCycleCount
};
