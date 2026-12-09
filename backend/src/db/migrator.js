const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DEFAULT_MIGRATIONS_DIR = path.join(__dirname, 'migrations');
const MIGRATION_FILE_RE = /^(\d+)_(.+)\.sql$/;

function ensureMigrationsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      version TEXT NOT NULL UNIQUE,
      filename TEXT NOT NULL UNIQUE,
      checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

function computeChecksum(sql) {
  const normalized = sql.replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

function listMigrationFiles(migrationsDir = DEFAULT_MIGRATIONS_DIR) {
  if (!fs.existsSync(migrationsDir)) {
    return [];
  }

  const entries = fs.readdirSync(migrationsDir, { withFileTypes: true });
  const parsed = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.sql')) {
      continue;
    }

    const match = MIGRATION_FILE_RE.exec(entry.name);
    if (!match) {
      throw new Error(
        `Invalid migration filename "${entry.name}". Expected <digits>_<name>.sql`
      );
    }

    parsed.push({
      version: match[1],
      numericVersion: Number(match[1]),
      filename: entry.name,
      fullPath: path.join(migrationsDir, entry.name)
    });
  }

  parsed.sort((a, b) => {
    if (a.numericVersion !== b.numericVersion) {
      return a.numericVersion - b.numericVersion;
    }
    return a.filename.localeCompare(b.filename);
  });

  // Guard against duplicate numeric prefixes like 001_a.sql and 1_b.sql
  for (let i = 1; i < parsed.length; i += 1) {
    if (parsed[i].numericVersion === parsed[i - 1].numericVersion) {
      throw new Error(
        `Duplicate migration version number: ${parsed[i - 1].filename} and ${parsed[i].filename}`
      );
    }
  }

  return parsed;
}

function getAppliedMigrations(db) {
  ensureMigrationsTable(db);
  return db
    .prepare('SELECT id, version, filename, checksum, applied_at FROM schema_migrations ORDER BY id ASC')
    .all();
}

function getMigrationStatus(db, options = {}) {
  const migrationsDir = options.migrationsDir || DEFAULT_MIGRATIONS_DIR;
  const files = listMigrationFiles(migrationsDir);
  const appliedRows = getAppliedMigrations(db);
  const byVersion = new Map(appliedRows.map((row) => [row.version, row]));

  const applied = [];
  const pending = [];

  for (const file of files) {
    const record = byVersion.get(file.version);
    if (record) {
      applied.push(record);
    } else {
      pending.push(file.filename);
    }
  }

  return { applied, pending };
}

function runMigrations(db, options = {}) {
  const migrationsDir = options.migrationsDir || DEFAULT_MIGRATIONS_DIR;
  ensureMigrationsTable(db);

  const files = listMigrationFiles(migrationsDir);
  const appliedRows = getAppliedMigrations(db);
  const byVersion = new Map(appliedRows.map((row) => [row.version, row]));

  const applied = [];
  const skipped = [];

  const recordStmt = db.prepare(
    'INSERT INTO schema_migrations(version, filename, checksum) VALUES (?, ?, ?)'
  );

  for (const file of files) {
    const sql = fs.readFileSync(file.fullPath, 'utf8');
    const checksum = computeChecksum(sql);
    const existing = byVersion.get(file.version);

    if (existing) {
      if (existing.filename !== file.filename) {
        throw new Error(
          `Migration version ${file.version} already applied as "${existing.filename}", found "${file.filename}"`
        );
      }
      if (existing.checksum !== checksum) {
        throw new Error(
          `Migration checksum mismatch for "${file.filename}". Applied migrations must not be modified.`
        );
      }
      skipped.push(file.filename);
      continue;
    }

    const applyOne = db.transaction(() => {
      db.exec(sql);
      recordStmt.run(file.version, file.filename, checksum);
    });

    try {
      applyOne();
    } catch (err) {
      throw new Error(
        `Failed applying migration "${file.filename}": ${err.message}`
      );
    }

    applied.push(file.filename);
  }

  return { applied, skipped };
}

module.exports = {
  DEFAULT_MIGRATIONS_DIR,
  ensureMigrationsTable,
  computeChecksum,
  listMigrationFiles,
  getAppliedMigrations,
  getMigrationStatus,
  runMigrations
};
