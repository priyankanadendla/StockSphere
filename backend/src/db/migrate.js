const { openDatabase } = require('./connection');
const { runMigrations, getMigrationStatus } = require('./migrator');

function main() {
  const showStatus = process.argv.includes('--status');
  const db = openDatabase();

  try {
    if (showStatus) {
      const status = getMigrationStatus(db);
      console.log(`Applied migrations (${status.applied.length}):`);
      for (const item of status.applied) {
        console.log(`  - ${item.filename} (${item.applied_at})`);
      }
      console.log(`Pending migrations (${status.pending.length}):`);
      for (const file of status.pending) {
        console.log(`  - ${file}`);
      }
      return;
    }

    const result = runMigrations(db);
    console.log(
      `Migrations complete. Applied: ${result.applied.length}, Skipped: ${result.skipped.length}`
    );
    for (const file of result.applied) {
      console.log(`  + Applied ${file}`);
    }
  } finally {
    db.close();
  }
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(`Migration failed: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { main };
