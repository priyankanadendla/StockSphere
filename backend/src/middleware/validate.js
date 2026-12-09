const { ValidationError } = require('../utils/errors');

function validateBody(rules) {
  return (req, res, next) => {
    const body = req.body;

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return next(new ValidationError('Request body must be a JSON object'));
    }

    for (const [field, rule] of Object.entries(rules)) {
      const value = body[field];
      if (value === undefined || value === null) continue;

      if (rule.type === 'string') {
        if (typeof value !== 'string') {
          return next(new ValidationError(field + ' must be a string'));
        }
        if (rule.nonEmpty && !value.trim()) {
          return next(new ValidationError(field + ' cannot be empty'));
        }
        if (rule.max && value.length > rule.max) {
          return next(new ValidationError(field + ' exceeds maximum length'));
        }
        if (rule.email && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          return next(new ValidationError(field + ' must be a valid email'));
        }
      }

      if (rule.type === 'number') {
        const number = Number(value);
        if (!Number.isFinite(number) ||
            (rule.integer && !Number.isInteger(number)) ||
            (rule.min !== undefined && number < rule.min) ||
            (rule.nonZero && number === 0)) {
          return next(new ValidationError(field + ' must be a valid number'));
        }
      }
    }

    next();
  };
}

module.exports = { validateBody };
