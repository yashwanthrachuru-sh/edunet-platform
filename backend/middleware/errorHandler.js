// ============================================================
// backend/middleware/errorHandler.js — Global Error Handler
// ============================================================
'use strict';

const logger = require('../utils/logger');

const errorHandler = (err, req, res, next) => {
  err.statusCode = err.statusCode || 500;
  err.status = err.status || 'error';

  const isDev = process.env.NODE_ENV !== 'production';

  if (err.isOperational) {
    logger.warn(`Operational error: ${err.message}`, { path: req.originalUrl, statusCode: err.statusCode });
  } else {
    logger.error(`Unhandled unexpected error: ${err.message}`, { stack: err.stack, path: req.originalUrl });
  }

  res.status(err.statusCode).json({
    success: false,
    status: err.status,
    message: isDev || err.isOperational ? err.message : 'Internal server error.'
  });
};

module.exports = errorHandler;
