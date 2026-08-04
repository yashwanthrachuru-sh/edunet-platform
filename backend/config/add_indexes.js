// ============================================================
// backend/config/add_indexes.js — Safe Database Index Migration
// ============================================================
'use strict';

const db = require('./db');
const logger = require('../utils/logger');

async function addIndexSafe(table, indexName, columns) {
  try {
    const [rows] = await db.query(
      `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
      [table, indexName]
    );

    if (rows.length === 0) {
      await db.query(`CREATE INDEX \`${indexName}\` ON \`${table}\` (${columns})`);
      logger.info(`  + Created index \`${indexName}\` on table \`${table}\` (${columns})`);
    } else {
      logger.info(`  ✓ Index \`${indexName}\` on table \`${table}\` already exists.`);
    }
  } catch (err) {
    logger.warn(`Could not add index \`${indexName}\` on \`${table}\`: ${err.message}`);
  }
}

async function run() {
  logger.info('📐 Starting database index verification and optimization...');

  const indexesToAdd = [
    { table: 'results', indexName: 'idx_results_user_id', columns: 'user_id' },
    { table: 'results', indexName: 'idx_results_test_id', columns: 'test_id' },
    { table: 'certificates', indexName: 'idx_certificates_user_id', columns: 'user_id' },
    { table: 'code_files', indexName: 'idx_code_files_user_id', columns: 'user_id' },
    { table: 'progress', indexName: 'idx_progress_user_id', columns: 'user_id' },
    { table: 'portfolio_projects', indexName: 'idx_portfolio_projects_user_id', columns: 'user_id' },
    { table: 'tool_usage', indexName: 'idx_tool_usage_user_id', columns: 'user_id' },
    { table: 'notifications', indexName: 'idx_notifications_user_id', columns: 'user_id' },
    { table: 'user_activity', indexName: 'idx_user_activity_user_id', columns: 'user_id' }
  ];

  for (const item of indexesToAdd) {
    await addIndexSafe(item.table, item.indexName, item.columns);
  }

  logger.info('✅ Database index verification complete.');
}

if (require.main === module) {
  run().then(() => process.exit(0)).catch(() => process.exit(1));
}

module.exports = { run };
