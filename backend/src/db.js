const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, 'stocksphere.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,
 role TEXT NOT NULL DEFAULT 'ADMIN',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS suppliers (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 email TEXT,
 phone TEXT,
 company TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS products (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 sku TEXT NOT NULL UNIQUE,
 name TEXT NOT NULL,
 category TEXT NOT NULL DEFAULT 'General',
 description TEXT DEFAULT '',
 quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0),
 reorder_level INTEGER NOT NULL DEFAULT 5 CHECK(reorder_level >= 0),
 unit_price REAL NOT NULL DEFAULT 0 CHECK(unit_price >= 0),
 supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS stock_movements (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 change_amount INTEGER NOT NULL,
 reason TEXT NOT NULL,
 note TEXT DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);
const user = db.prepare('SELECT id FROM users WHERE email=?').get('admin@stocksphere.local');
if (!user) {
 const hash = bcrypt.hashSync('Admin123!', 10);
 db.prepare('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)')
   .run('StockSphere Admin','admin@stocksphere.local',hash);
}
const count = db.prepare('SELECT COUNT(*) AS n FROM suppliers').get().n;
if (!count) {
 const addSupplier = db.prepare('INSERT INTO suppliers(name,email,phone,company) VALUES(?,?,?,?)');
 const s1 = addSupplier.run('Apex Wholesale','sales@apex.example','+91 98765 43210','Apex Wholesale').lastInsertRowid;
 const s2 = addSupplier.run('Northstar Components','hello@northstar.example','+91 91234 56789','Northstar Components').lastInsertRowid;
 const addProduct = db.prepare('INSERT INTO products(sku,name,category,description,quantity,reorder_level,unit_price,supplier_id) VALUES(?,?,?,?,?,?,?,?)');
 addProduct.run('SKU-1001','Wireless Mouse','Electronics','Ergonomic wireless mouse',42,10,599,s1);
 addProduct.run('SKU-1002','Mechanical Keyboard','Electronics','Compact mechanical keyboard',8,12,2499,s2);
 addProduct.run('SKU-1003','Notebook Pack','Stationery','Pack of five notebooks',120,20,180,s1);
}
module.exports = db;
