const db = require('../db');
const batchStockLedger = require('./batchStockLedger');
const {
  ValidationError,
  NotFoundError,
  ConflictError,
  mapDatabaseError
} = require('../utils/errors');

function listProducts(options = {}) {
  const normalized = typeof options === 'string' ? { q: options } : (options || {});
  const q = String(normalized.q || '').trim();
  const page = Number(normalized.page ?? 1);
  const pageSize = Number(normalized.pageSize ?? 10);
  const lowStockOnly = normalized.lowStockOnly === true;

  if (!Number.isInteger(page) || page < 1) {
    throw new ValidationError('Page must be a positive integer');
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new ValidationError('Page size must be an integer between 1 and 100');
  }

  const conditions = [];
  const parameters = [];
  if (q) {
    conditions.push('(p.name LIKE ? OR p.sku LIKE ? OR p.category LIKE ?)');
    parameters.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (lowStockOnly) {
    conditions.push('p.quantity <= p.reorder_level');
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const totalItems = db.prepare(`
    SELECT COUNT(*) AS total
    FROM products p
    ${where}
  `).get(...parameters).total;
  const totalPages = Math.ceil(totalItems / pageSize);
  const offset = (page - 1) * pageSize;
  const products = db.prepare(`
    SELECT p.*,s.name supplier_name
    FROM products p
    LEFT JOIN suppliers s ON s.id=p.supplier_id
    ${where}
    ORDER BY p.id DESC
    LIMIT ? OFFSET ?
  `).all(...parameters, pageSize, offset);

  return {
    products,
    pagination: {
      page,
      pageSize,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1 && totalPages > 0
    }
  };
}

function createProduct(payload = {}) {
  const {
    sku,
    name,
    category = 'General',
    description = '',
    quantity = 0,
    reorder_level = 5,
    unit_price = 0,
    supplier_id = null
  } = payload;

  if (!sku || !name) {
    throw new ValidationError('SKU and product name are required');
  }

  if (!Number.isSafeInteger(Number(quantity)) || ![quantity, reorder_level, unit_price].every(
    (v) => Number.isFinite(Number(v)) && Number(v) >= 0
  )) {
    throw new ValidationError(
      'Quantity, reorder level and price must be non-negative numbers'
    );
  }

  const runCreate = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO products(
        sku,name,category,description,quantity,
        reorder_level,unit_price,supplier_id
      )
      VALUES(?,?,?,?,?,?,?,?)
    `).run(
      String(sku).trim(),
      String(name).trim(),
      category,
      description,
      Number(quantity),
      Number(reorder_level),
      Number(unit_price),
      supplier_id || null
    );

    if (Number(quantity) > 0) {
      batchStockLedger.recordStockIncrease(Number(result.lastInsertRowid), Number(quantity), 'LEGACY-INITIAL');
      db.prepare(`
        INSERT INTO stock_movements(
          product_id,change_amount,reason,note
        ) VALUES(?,?,?,?)
      `).run(
        result.lastInsertRowid,
        Number(quantity),
        'Initial stock',
        'Product created'
      );
    }

    return db.prepare('SELECT * FROM products WHERE id=?').get(result.lastInsertRowid);
  });

  try {
    return runCreate();
  } catch (err) {
    const mapped = mapDatabaseError(err, {
      unique: 'SKU already exists',
      foreignKey: 'Referenced supplier does not exist'
    });
    if (mapped) {
      throw mapped;
    }
    throw err;
  }
}

function updateProduct(rawId, payload = {}) {
  const id = Number(rawId);
  const old = db.prepare('SELECT * FROM products WHERE id=?').get(id);

  if (!old) {
    throw new NotFoundError('Product not found');
  }

  const sku = payload.sku ?? old.sku;
  const name = payload.name ?? old.name;
  const category = payload.category ?? old.category;
  const description = payload.description ?? old.description;
  const quantity = Number(payload.quantity ?? old.quantity);
  const reorder = Number(payload.reorder_level ?? old.reorder_level);
  const price = Number(payload.unit_price ?? old.unit_price);
  const supplier = payload.supplier_id ?? old.supplier_id;

  if (
    !sku ||
    !name ||
    !Number.isSafeInteger(quantity) ||
    ![quantity, reorder, price].every((v) => Number.isFinite(v) && v >= 0)
  ) {
    throw new ValidationError('Invalid product fields');
  }

  const runUpdate = db.transaction(() => {
    const delta = quantity - old.quantity;
    if (delta) batchStockLedger.applyStockDelta(id, delta);

    db.prepare(`
      UPDATE products
      SET sku=?,name=?,category=?,description=?,quantity=?,
      reorder_level=?,unit_price=?,supplier_id=?,
      updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(
      sku,
      name,
      category,
      description,
      quantity,
      reorder,
      price,
      supplier || null,
      id
    );

    if (delta) {
      db.prepare(`
        INSERT INTO stock_movements(
          product_id,change_amount,reason,note
        ) VALUES(?,?,?,?)
      `).run(
        id,
        delta,
        'Product edit',
        'Quantity adjusted while editing'
      );
    }

    return db.prepare('SELECT * FROM products WHERE id=?').get(id);
  });

  try {
    return runUpdate();
  } catch (err) {
    const mapped = mapDatabaseError(err, {
      unique: 'SKU already exists',
      foreignKey: 'Referenced supplier does not exist'
    });
    if (mapped) {
      throw mapped;
    }
    throw err;
  }
}

function deleteProduct(rawId) {
  const id = Number(rawId);
  const hasBatches = db.prepare('SELECT 1 FROM product_batches WHERE product_id=? LIMIT 1').get(id);
  if (hasBatches) throw new ConflictError('Products with batch history cannot be deleted; deplete or archive the product instead');
  const result = db.prepare('DELETE FROM products WHERE id=?').run(id);

  if (!result.changes) {
    throw new NotFoundError('Product not found');
  }
}

function adjustStock(rawId, payload = {}) {
  const id = Number(rawId);
  const amount = Number(payload.change_amount);
  const reason = String(payload.reason || 'Manual adjustment').trim();

  const product = db.prepare('SELECT * FROM products WHERE id=?').get(id);

  if (!product) {
    throw new NotFoundError('Product not found');
  }

  if (
    !Number.isInteger(amount) ||
    amount === 0 ||
    product.quantity + amount < 0
  ) {
    throw new ValidationError(
      'Enter a non-zero whole number; stock cannot become negative'
    );
  }

  const runAdjust = db.transaction(() => {
    batchStockLedger.applyStockDelta(id, amount);
    db.prepare(`
      UPDATE products
      SET quantity=quantity+?,updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(amount, id);

    db.prepare(`
      INSERT INTO stock_movements(
        product_id,change_amount,reason,note
      ) VALUES(?,?,?,?)
    `).run(
      id,
      amount,
      reason,
      String(payload.note || '')
    );

    return db.prepare('SELECT * FROM products WHERE id=?').get(id);
  });

  return runAdjust();
}

module.exports = {
  listProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  adjustStock
};
