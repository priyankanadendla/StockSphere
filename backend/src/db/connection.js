const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DEFAULT_DB_PATH = path.resolve(__dirname, '../../data/stocksphere.db');

function resolveDatabasePath(dbPath) {
  const target = dbPath || process.env.DB_PATH || DEFAULT_DB_PATH;
  if (target === ':memory:') {
    return target;
  }
  return path.resolve(target);
}

function openDatabase(dbPath) {
  const resolved = resolveDatabasePath(dbPath);

  if (resolved !== ':memory:') {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
  }

  const db = new Database(resolved);

  if (resolved !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('busy_timeout = 5000');
  db.pragma('foreign_keys = ON');

  return db;
}

module.exports = {
  DEFAULT_DB_PATH,
  resolveDatabasePath,
  openDatabase
};
