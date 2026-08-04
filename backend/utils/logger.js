// ============================================================
// backend/utils/logger.js — Structured Application Logger
// ============================================================
'use strict';

const isProduction = process.env.NODE_ENV === 'production';

const LOG_LEVELS = {
  DEBUG: 0,
  INFO: 1,
  WARN: 2,
  ERROR: 3
};

const currentLevel = isProduction ? LOG_LEVELS.INFO : LOG_LEVELS.DEBUG;

function formatMessage(level, message, meta = {}) {
  const timestamp = new Date().toISOString();
  if (isProduction) {
    // JSON format for cloud log aggregation (Render, Datadog, AWS CloudWatch)
    return JSON.stringify({
      timestamp,
      level,
      message,
      ...meta
    });
  } else {
    // Human-readable format for development
    const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
    let prefix = 'ℹ️ ';
    if (level === 'ERROR') prefix = '❌ ';
    if (level === 'WARN') prefix = '⚠️ ';
    if (level === 'DEBUG') prefix = '🐛 ';
    return `[${timestamp}] ${prefix}${level}: ${message}${metaStr}`;
  }
}

const logger = {
  debug: (message, meta) => {
    if (currentLevel <= LOG_LEVELS.DEBUG) {
      console.log(formatMessage('DEBUG', message, meta));
    }
  },
  info: (message, meta) => {
    if (currentLevel <= LOG_LEVELS.INFO) {
      console.log(formatMessage('INFO', message, meta));
    }
  },
  warn: (message, meta) => {
    if (currentLevel <= LOG_LEVELS.WARN) {
      console.warn(formatMessage('WARN', message, meta));
    }
  },
  error: (message, meta) => {
    if (currentLevel <= LOG_LEVELS.ERROR) {
      console.error(formatMessage('ERROR', message, meta));
    }
  }
};

module.exports = logger;
