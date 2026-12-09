
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const db = require('./db');
const auth = require('./middleware/auth');

const app = express();

const secret = process.env.JWT_SECRET;

if (!secret || secret.length < 32) {
  throw new Error(
    'JWT_SECRET must be configured with at least 32 characters'
  );
}

app.use(cors({
  origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173'
}));

app.use(express.json({ limit: '1mb' }));

// Public health endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'StockSphere API'
  });
});

// Public login endpoint
app.post('/api/auth/login', (req, res) => {
  const email = typeof req.body?.email === 'string'
    ? req.body.email.trim().toLowerCase()
    : '';

  const password = typeof req.body?.password === 'string'
    ? req.body.password
    : '';

  if (!email || !password) {
    return res.status(400).json({
      message: 'Email and password are required'
    });
  }

  const user = db.prepare(
    'SELECT id,name,email,password_hash,role FROM users WHERE email=?'
  ).get(email);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({
      message: 'Invalid email or password'
    });
  }

  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role
    },
    secret,
    {
      expiresIn: '8h',
      algorithm: 'HS256'
    }
  );

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    }
  });
});

// Protect all remaining API endpoints
app.use('/api', auth);

// Current user
app.get('/api/me', (req, res) => {
  const user = db.prepare(
    'SELECT id,name,email,role FROM users WHERE id=?'
  ).get(req.user.id);

  if (!user) {
    return res.status(404).json({
      message: 'User not found'
    });
  }

  res.json({ user });
});

// Dashboard
app.get('/api/dashboard', (req, res) => {
  const products = db.prepare(
    'SELECT COUNT(*) n FROM products'
  ).get().n;

  const suppliers = db.prepare(
    'SELECT COUNT(*) n FROM suppliers'
  ).get().n;

  const units = db.prepare(
    'SELECT COALESCE(SUM(quantity),0) n FROM products'
  ).get().n;

  const lowStock = db.prepare(
    'SELECT COUNT(*) n FROM products WHERE quantity <= reorder_level'
  ).get().n;

  const inventoryValue = db.prepare(
    'SELECT COALESCE(SUM(quantity*unit_price),0) n FROM products'
  ).get().n;

  const recent = db.prepare(`
    SELECT sm.id,sm.change_amount,sm.reason,sm.created_at,
    p.name product_name,p.sku
    FROM stock_movements sm
    JOIN products p ON p.id=sm.product_id
    ORDER BY sm.id DESC LIMIT 6
  `).all();

  res.json({
    stats: {
      products,
      suppliers,
      units,
      lowStock,
      inventoryValue
    },
    recent
  });
});

// Products
app.get('/api/products', (req, res) => {
  const q = String(req.query.q || '').trim();

  const rows = db.prepare(`
    SELECT p.*,s.name supplier_name
    FROM products p
    LEFT JOIN suppliers s ON s.id=p.supplier_id
    WHERE p.name LIKE ? OR p.sku LIKE ? OR p.category LIKE ?
    ORDER BY p.id DESC
  `).all(`%${q}%`, `%${q}%`, `%${q}%`);

  res.json({ products: rows });
});

app.post('/api/products', (req, res) => {
  const {
    sku,
    name,
    category = 'General',
    description = '',
    quantity = 0,
    reorder_level = 5,
    unit_price = 0,
    supplier_id = null
  } = req.body || {};

  if (!sku || !name) {
    return res.status(400).json({
      message: 'SKU and product name are required'
    });
  }

  if (![quantity, reorder_level, unit_price].every(
    v => Number.isFinite(Number(v)) && Number(v) >= 0
  )) {
    return res.status(400).json({
      message: 'Quantity, reorder level and price must be non-negative numbers'
    });
  }

  try {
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

    res.status(201).json({
      product: db.prepare(
        'SELECT * FROM products WHERE id=?'
      ).get(result.lastInsertRowid)
    });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) {
      return res.status(409).json({
        message: 'SKU already exists'
      });
    }
    throw e;
  }
});

app.put('/api/products/:id', (req, res) => {
  const id = Number(req.params.id);

  const old = db.prepare(
    'SELECT * FROM products WHERE id=?'
  ).get(id);

  if (!old) {
    return res.status(404).json({
      message: 'Product not found'
    });
  }

  const b = req.body || {};

  const sku = b.sku ?? old.sku;
  const name = b.name ?? old.name;
  const category = b.category ?? old.category;
  const description = b.description ?? old.description;
  const quantity = Number(b.quantity ?? old.quantity);
  const reorder = Number(b.reorder_level ?? old.reorder_level);
  const price = Number(b.unit_price ?? old.unit_price);
  const supplier = b.supplier_id ?? old.supplier_id;

  if (
    !sku ||
    !name ||
    ![quantity, reorder, price].every(
      v => Number.isFinite(v) && v >= 0
    )
  ) {
    return res.status(400).json({
      message: 'Invalid product fields'
    });
  }

  try {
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

    res.json({
      product: db.prepare(
        'SELECT * FROM products WHERE id=?'
      ).get(id)
    });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) {
      return res.status(409).json({
        message: 'SKU already exists'
      });
    }
    throw e;
  }
});

app.delete('/api/products/:id', (req, res) => {
  const result = db.prepare(
    'DELETE FROM products WHERE id=?'
  ).run(Number(req.params.id));

  if (!result.changes) {
    return res.status(404).json({
      message: 'Product not found'
    });
  }

  res.json({ message: 'Product deleted' });
});

app.post('/api/products/:id/adjust', (req, res) => {
  const id = Number(req.params.id);
  const amount = Number(req.body?.change_amount);
  const reason = String(
    req.body?.reason || 'Manual adjustment'
  ).trim();

  const product = db.prepare(
    'SELECT * FROM products WHERE id=?'
  ).get(id);

  if (!product) {
    return res.status(404).json({
      message: 'Product not found'
    });
  }

  if (
    !Number.isInteger(amount) ||
    amount === 0 ||
    product.quantity + amount < 0
  ) {
    return res.status(400).json({
      message: 'Enter a non-zero whole number; stock cannot become negative'
    });
  }

  const update = db.transaction(() => {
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
      String(req.body?.note || '')
    );
  });

  update();

  res.json({
    product: db.prepare(
      'SELECT * FROM products WHERE id=?'
    ).get(id)
  });
});

// Stock movements
app.get('/api/movements', (req, res) => {
  const rows = db.prepare(`
    SELECT sm.*,p.name product_name,p.sku
    FROM stock_movements sm
    JOIN products p ON p.id=sm.product_id
    ORDER BY sm.id DESC LIMIT 100
  `).all();

  res.json({ movements: rows });
});

// Suppliers
app.get('/api/suppliers', (req, res) => {
  res.json({
    suppliers: db.prepare(
      'SELECT * FROM suppliers ORDER BY name'
    ).all()
  });
});

app.post('/api/suppliers', (req, res) => {
  const {
    name,
    email = '',
    phone = '',
    company = ''
  } = req.body || {};

  if (!name?.trim()) {
    return res.status(400).json({
      message: 'Supplier name is required'
    });
  }

  const result = db.prepare(`
    INSERT INTO suppliers(name,email,phone,company)
    VALUES(?,?,?,?)
  `).run(name.trim(), email, phone, company);

  res.status(201).json({
    supplier: db.prepare(
      'SELECT * FROM suppliers WHERE id=?'
    ).get(result.lastInsertRowid)
  });
});

app.put('/api/suppliers/:id', (req, res) => {
  const old = db.prepare(
    'SELECT * FROM suppliers WHERE id=?'
  ).get(Number(req.params.id));

  if (!old) {
    return res.status(404).json({
      message: 'Supplier not found'
    });
  }

  const b = req.body || {};

  db.prepare(`
    UPDATE suppliers
    SET name=?,email=?,phone=?,company=?
    WHERE id=?
  `).run(
    b.name ?? old.name,
    b.email ?? old.email,
    b.phone ?? old.phone,
    b.company ?? old.company,
    old.id
  );

  res.json({
    supplier: db.prepare(
      'SELECT * FROM suppliers WHERE id=?'
    ).get(old.id)
  });
});

app.delete('/api/suppliers/:id', (req, res) => {
  const result = db.prepare(
    'DELETE FROM suppliers WHERE id=?'
  ).run(Number(req.params.id));

  if (!result.changes) {
    return res.status(404).json({
      message: 'Supplier not found'
    });
  }

  res.json({
    message: 'Supplier deleted; linked products remain'
  });
});

// JSON 404 handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({
    message: 'API endpoint not found'
  });
});

// Central error handler
app.use((err, req, res, next) => {
  console.error(err);

  if (res.headersSent) {
    return next(err);
  }

  res.status(500).json({
    message: 'Internal server error'
  });
});

const port = Number(process.env.PORT || 4000);

if (require.main === module) {
  app.listen(port, () => {
    console.log(`StockSphere API running at http://localhost:${port}`);
  });
}

module.exports = app;
