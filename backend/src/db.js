const { openDatabase } = require('./db/connection');
const { runMigrations } = require('./db/migrator');

const db = openDatabase();
runMigrations(db);

module.exports = db;
