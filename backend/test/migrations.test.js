const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { openDatabase } = require('../src/db/connection');
const {
  runMigrations,
  getAppliedMigrations,
  getMigrationStatus
} = require('../src/db/migrator');
const { seedDatabase } = require('../src/db/seed');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('migrations execute in numeric version order and never run twice', () => {
  const dir = makeTempDir('stocksphere-mig-order-');
  const db = openDatabase(':memory:');

  try {
    fs.writeFileSync(
      path.join(dir, '010_add_tag.sql'),
      'ALTER TABLE items ADD COLUMN tag TEXT DEFAULT "";'
    );
    fs.writeFileSync(
      path.join(dir, '001_create_items.sql'),
      'CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT NOT NULL);'
    );
    fs.writeFileSync(
      path.join(dir, '002_seed_item.sql'),
      "INSERT INTO items(name) VALUES ('Widget');"
    );

    const first = runMigrations(db, { migrationsDir: dir });
    assert.deepEqual(first.applied, [
      '001_create_items.sql',
      '002_seed_item.sql',
      '010_add_tag.sql'
    ]);
    assert.deepEqual(first.skipped, []);

    const second = runMigrations(db, { migrationsDir: dir });
    assert.deepEqual(second.applied, []);
    assert.deepEqual(second.skipped, [
      '001_create_items.sql',
      '002_seed_item.sql',
      '010_add_tag.sql'
    ]);

    const applied = getAppliedMigrations(db);
    assert.equal(applied.length, 3);
    assert.deepEqual(
      applied.map((r) => r.filename),
      ['001_create_items.sql', '002_seed_item.sql', '010_add_tag.sql']
    );

    const status = getMigrationStatus(db, { migrationsDir: dir });
    assert.equal(status.applied.length, 3);
    assert.deepEqual(status.pending, []);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('failed migration rolls back cleanly and is not recorded in schema_migrations', () => {
  const dir = makeTempDir('stocksphere-mig-fail-');
  const db = openDatabase(':memory:');

  try {
    fs.writeFileSync(
      path.join(dir, '001_base.sql'),
      'CREATE TABLE alpha (id INTEGER PRIMARY KEY);'
    );
    fs.writeFileSync(
      path.join(dir, '002_broken.sql'),
      'CREATE TABLE should_rollback (id INTEGER PRIMARY KEY);\nINVALID SQL STATEMENT;'
    );

    assert.throws(() => {
      runMigrations(db, { migrationsDir: dir });
    }, /Failed applying migration "002_broken\.sql"/);

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all()
      .map((r) => r.name);

    assert.ok(tables.includes('alpha'));
    assert.ok(!tables.includes('should_rollback'));

    const applied = getAppliedMigrations(db).map((r) => r.filename);
    assert.deepEqual(applied, ['001_base.sql']);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('checksum mismatch and duplicate version numbers are rejected', () => {
  const dir = makeTempDir('stocksphere-mig-guard-');
  const db = openDatabase(':memory:');

  try {
    const file = path.join(dir, '001_init.sql');
    fs.writeFileSync(file, 'CREATE TABLE sample (id INTEGER PRIMARY KEY);');
    runMigrations(db, { migrationsDir: dir });

    fs.writeFileSync(file, 'CREATE TABLE sample (id INTEGER PRIMARY KEY, extra TEXT);');
    assert.throws(() => {
      runMigrations(db, { migrationsDir: dir });
    }, /checksum mismatch/i);

    fs.writeFileSync(path.join(dir, '1_duplicate.sql'), 'SELECT 1;');
    assert.throws(() => {
      runMigrations(db, { migrationsDir: dir });
    }, /Duplicate migration version number/);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('initial baseline migration preserves existing database records without overwriting', () => {
  const db = openDatabase(':memory:');

  try {
    db.exec(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'ADMIN',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE suppliers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT,
        phone TEXT,
        company TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE products (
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
      CREATE TABLE stock_movements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        change_amount INTEGER NOT NULL,
        reason TEXT NOT NULL,
        note TEXT DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    db.prepare('INSERT INTO users(name, email, password_hash) VALUES (?, ?, ?)').run(
      'Existing Owner',
      'owner@existing.local',
      'hash'
    );
    const sId = db
      .prepare('INSERT INTO suppliers(name) VALUES (?)')
      .run('Existing Supplier').lastInsertRowid;
    db.prepare('INSERT INTO products(sku, name, quantity, supplier_id) VALUES (?, ?, ?, ?)').run(
      'EXIST-1',
      'Existing Item',
      25,
      sId
    );

    const result = runMigrations(db);
    const expectedBaseline = [
      '001_initial_schema.sql',
      '002_product_categories.sql',
      '003_cycle_counts.sql',
      '004_product_batches.sql',
      '005_purchase_orders.sql',
      '006_goods_receipts.sql',
      '007_low_stock_alerts.sql',
      '008_product_barcodes.sql',
      '009_audit_logs.sql'
    ];
    for (const migration of expectedBaseline) {
      assert.ok(result.applied.includes(migration), `Missing migration: ${migration}`);
    }
    assert.ok(result.applied.includes('011_inter_warehouse_transfers.sql'));
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM categories WHERE name = ?').get('General').n, 1);

    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
    assert.equal(
      db.prepare('SELECT email FROM users WHERE id=1').get().email,
      'owner@existing.local'
    );
    assert.equal(db.prepare('SELECT quantity FROM products WHERE sku=?').get('EXIST-1').quantity, 25);
    assert.equal(db.prepare('SELECT quantity_available FROM product_batches WHERE product_id=(SELECT id FROM products WHERE sku=?)').get('EXIST-1').quantity_available, 25);
  } finally {
    db.close();
  }
});

test('seedDatabase is idempotent and preserves existing custom records', () => {
  const db = openDatabase(':memory:');

  try {
    runMigrations(db);

    const first = seedDatabase(db);
    assert.deepEqual(first, { seededAdmin: true, seededCatalog: true });
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM suppliers').get().n, 2);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM products').get().n, 3);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM categories').get().n, 3);

    const second = seedDatabase(db);
    assert.deepEqual(second, { seededAdmin: false, seededCatalog: false });
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM suppliers').get().n, 2);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM products').get().n, 3);
  } finally {
    db.close();
  }
});

test('migrate and seed CLI scripts run cleanly against isolated DB_PATH', () => {
  const dir = makeTempDir('stocksphere-cli-');
  const dbFile = path.join(dir, 'test.db');
  const backendDir = path.resolve(__dirname, '..');

  try {
    const migrateOut = execFileSync(process.execPath, ['src/db/migrate.js'], {
      cwd: backendDir,
      env: { ...process.env, DB_PATH: dbFile },
      encoding: 'utf8'
    });
    const migrationCount = fs
      .readdirSync(path.join(backendDir, 'src/db/migrations'))
      .filter((name) => /^\d+_.*\.sql$/.test(name)).length;
    assert.match(migrateOut, new RegExp(`Applied: ${migrationCount}\\b`));

    const statusOut = execFileSync(process.execPath, ['src/db/migrate.js', '--status'], {
      cwd: backendDir,
      env: { ...process.env, DB_PATH: dbFile },
      encoding: 'utf8'
    });
    assert.match(statusOut, new RegExp('Applied migrations \\(' + migrationCount + '\\)'));
    assert.match(statusOut, /001_initial_schema\.sql/);
    assert.match(statusOut, /002_product_categories\.sql/);
    assert.match(statusOut, /003_cycle_counts\.sql/);
    assert.match(statusOut, /004_product_batches\.sql/);
    assert.match(statusOut, /005_purchase_orders\.sql/);
    assert.match(statusOut, /006_goods_receipts\.sql/);
    assert.match(statusOut, /007_low_stock_alerts\.sql/);
    assert.match(statusOut, /008_product_barcodes\.sql/);
    assert.match(statusOut, /009_audit_logs\.sql/);
    assert.match(statusOut, /Pending migrations \(0\)/);

    const seedOut1 = execFileSync(process.execPath, ['src/db/seed.js'], {
      cwd: backendDir,
      env: { ...process.env, DB_PATH: dbFile },
      encoding: 'utf8'
    });
    assert.match(seedOut1, /Admin created: true, Demo catalog created: true/);

    const seedOut2 = execFileSync(process.execPath, ['src/db/seed.js'], {
      cwd: backendDir,
      env: { ...process.env, DB_PATH: dbFile },
      encoding: 'utf8'
    });
    assert.match(seedOut2, /Admin created: false, Demo catalog created: false/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
