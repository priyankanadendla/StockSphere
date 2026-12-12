const bcrypt = require('bcryptjs');
const { openDatabase } = require('./connection');
const { runMigrations } = require('./migrator');

const DEMO_ADMIN = {
  name: 'StockSphere Admin',
  email: 'admin@stocksphere.local',
  password: 'Admin123!'
};

function seedDatabase(db) {
  const runSeed = db.transaction(() => {
    let seededAdmin = false;
    let seededCatalog = false;

    const existingUser = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(DEMO_ADMIN.email);

    if (!existingUser) {
      const hash = bcrypt.hashSync(DEMO_ADMIN.password, 10);
      db.prepare('INSERT INTO users(name, email, password_hash) VALUES (?, ?, ?)')
        .run(DEMO_ADMIN.name, DEMO_ADMIN.email, hash);
      seededAdmin = true;
    }

    const supplierCount = db.prepare('SELECT COUNT(*) AS n FROM suppliers').get().n;
    const productCount = db.prepare('SELECT COUNT(*) AS n FROM products').get().n;

    if (supplierCount === 0 && productCount === 0) {
      const addSupplier = db.prepare(
        'INSERT INTO suppliers(name, email, phone, company) VALUES (?, ?, ?, ?)'
      );
      const s1 = addSupplier.run(
        'Apex Wholesale',
        'sales@apex.example',
        '+91 98765 43210',
        'Apex Wholesale'
      ).lastInsertRowid;
      const s2 = addSupplier.run(
        'Northstar Components',
        'hello@northstar.example',
        '+91 91234 56789',
        'Northstar Components'
      ).lastInsertRowid;

      const addProduct = db.prepare(
        'INSERT INTO products(sku, name, category, description, quantity, reorder_level, unit_price, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      );
      addProduct.run('SKU-1001', 'Wireless Mouse', 'Electronics', 'Ergonomic wireless mouse', 42, 10, 599, s1);
      addProduct.run('SKU-1002', 'Mechanical Keyboard', 'Electronics', 'Compact mechanical keyboard', 8, 12, 2499, s2);
      addProduct.run('SKU-1003', 'Notebook Pack', 'Stationery', 'Pack of five notebooks', 120, 20, 180, s1);
      seededCatalog = true;
    }

    db.exec(`
      INSERT OR IGNORE INTO categories(name)
      SELECT DISTINCT TRIM(category)
      FROM products
      WHERE category IS NOT NULL AND TRIM(category) <> '';
    `);

    return { seededAdmin, seededCatalog };
  });

  return runSeed();
}

function main() {
  const db = openDatabase();
  try {
    runMigrations(db);
    const result = seedDatabase(db);
    console.log(
      `Seed complete. Admin created: ${result.seededAdmin}, Demo catalog created: ${result.seededCatalog}`
    );
  } finally {
    db.close();
  }
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(`Seed failed: ${err.message}`);
    process.exit(1);
  }
}

module.exports = {
  DEMO_ADMIN,
  seedDatabase,
  main
};
