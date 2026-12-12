const db = require('../db');
const {
  ValidationError,
  NotFoundError,
  mapDatabaseError
} = require('../utils/errors');

function listProducts(options = {}) {
  const query = typeof options === 'string' ? options : options.q;
  const q = String(query || '').trim().slice(0, 100);
  const pageValue = Number.parseInt(options.page, 10);
  const limitValue = Number.parseInt(options.limit, 10);
  const page = Number.isInteger(pageValue) && pageValue > 0 ? pageValue : 1;
  const limit = Number.isInteger(limitValue) && limitValue > 0
    ? Math.min(limitValue, 100)
    : 20;
  const offset = (page - 1) * limit;
  const pattern = `%${q}%`;
  const where = q
    ? 'WHERE p.name LIKE @pattern OR p.sku LIKE @pattern OR p.category LIKE @pattern'
    : '';

  const total = db.prepare(`
    SELECT COUNT(*) AS count
    FROM products p
    ${where}
  `).get(q ? { pattern } : {}).count;

  const products = db.prepare(`
    SELECT p.*, s.name AS supplier_name
    FROM products p
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    ${where}
    ORDER BY p.id DESC
    LIMIT @limit OFFSET @offset
  `).all({ ...(q ? { pattern } : {}), limit, offset });

  return {
    products,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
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

  if (![quantity, reorder_level, unit_price].every(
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
    ![quantity, reorder, price].every((v) => Number.isFinite(v) && v >= 0)
  ) {
    throw new ValidationError('Invalid product fields');
  }

  const runUpdate = db.transaction(() => {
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

    const delta = quantity - old.quantity;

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
  const result = db.prepare('DELETE FROM products WHERE id=?').run(Number(rawId));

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
