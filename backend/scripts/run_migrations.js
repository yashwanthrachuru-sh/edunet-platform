// ============================================================
// backend/scripts/run_migrations.js — Standalone Migration Runner
// Run: node scripts/run_migrations.js
// ============================================================
'use strict';

const logger = require('../utils/logger');

async function runAllMigrations() {
  logger.info('🚀 Starting standalone database migrations...');

  const migrationModules = [
    { name: 'Base Schema Migration', path: '../config/migrate_base' },
    { name: 'Portfolio Migration', path: '../config/migrate_portfolio' },
    { name: 'Phase 1 Migration', path: '../config/migrate_phase1' },
    { name: 'Phase 2 Migration', path: '../config/migrate_phase2' },
    { name: 'Phase 3 Migration', path: '../config/migrate_phase3' },
    { name: 'Phase 4 Migration', path: '../config/migrate_phase4' },
    { name: 'Phase 5 Migration', path: '../config/migrate_phase5' },
    { name: 'Roadmap System Migration', path: '../config/migrate_roadmap_system' },
    { name: 'Foreign Key Index Migration', path: '../config/add_indexes' }
  ];

  for (const m of migrationModules) {
    try {
      logger.info(`  ⏳ Executing ${m.name}...`);
      const mod = require(m.path);
      if (typeof mod.migrate === 'function') {
        await mod.migrate();
      }
      logger.info(`  ✅ ${m.name} completed.`);
    } catch (err) {
      logger.error(`❌ ${m.name} failed:`, { error: err.message });
      throw err;
    }
  }

  logger.info('🎉 All migrations completed successfully.');
}

if (require.main === module) {
  runAllMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration runner failed:', err);
      process.exit(1);
    });
}

module.exports = { runAllMigrations };
