const { AppError, ValidationError, NotFoundError, mapDatabaseError } = require('../utils/errors');

function notFoundHandler(req, res, next) {
  next(new NotFoundError('API endpoint not found'));
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  let normalized = err;

  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    normalized = new ValidationError('Invalid JSON payload');
  } else if (!(err instanceof AppError)) {
    const dbMapped = mapDatabaseError(err);
    if (dbMapped) {
      normalized = dbMapped;
    }
  }

  if (normalized instanceof AppError && normalized.isOperational) {
    const payload = { message: normalized.message };
    if (normalized.details !== undefined) {
      payload.details = normalized.details;
    }
    return res.status(normalized.statusCode).json(payload);
  }

  console.error(err);
  return res.status(500).json({
    message: 'Internal server error'
  });
}

module.exports = {
  notFoundHandler,
  errorHandler
};
