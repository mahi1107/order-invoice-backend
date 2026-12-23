const config = require('../config/env');
const AppError = require('../utils/AppError');

const notFoundHandler = (req, res, next) => {
  next(new AppError(`Route ${req.method} ${req.originalUrl} not found.`, 404, 'NOT_FOUND'));
};

const handlePrismaError = (err) => {
  switch (err.code) {
    case 'P2002': {
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'field';
      return new AppError(`Duplicate value for unique ${target}.`, 409, 'DUPLICATE_ENTRY', {
        target: err.meta?.target,
      });
    }
    case 'P2025':
      return new AppError('Requested record was not found.', 404, 'NOT_FOUND');
    case 'P2003':
      return new AppError('Referenced record does not exist.', 400, 'FOREIGN_KEY_VIOLATION');
    case 'P2034':
      return new AppError(
        'Concurrent transaction conflict. Please retry the operation.',
        409,
        'TRANSACTION_CONFLICT'
      );
    default:
      return null;
  }
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let error = err;

  if (err && typeof err.code === 'string' && err.code.startsWith('P')) {
    const mapped = handlePrismaError(err);
    if (mapped) error = mapped;
  }

  if (err && err.type === 'entity.parse.failed') {
    error = new AppError('Malformed JSON request body.', 400, 'INVALID_JSON');
  }

  const statusCode = error.statusCode || 500;
  const code = error.code || 'INTERNAL_ERROR';
  const message =
    statusCode >= 500 && config.env === 'production'
      ? 'An unexpected internal server error occurred.'
      : error.message || 'Internal server error.';

  const response = {
    success: false,
    error: {
      code,
      message,
    },
  };

  if (error.details) {
    response.error.details = error.details;
  }

  if (config.env !== 'production' && config.env !== 'test' && statusCode >= 500) {
    response.error.stack = err.stack;
  }

  if (statusCode >= 500 && config.env !== 'test') {
    // eslint-disable-next-line no-console
    console.error('[ERROR]', err);
  }

  return res.status(statusCode).json(response);
};

module.exports = {
  notFoundHandler,
  errorHandler,
};
