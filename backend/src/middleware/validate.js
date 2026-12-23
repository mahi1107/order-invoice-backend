const AppError = require('../utils/AppError');

/**
 * Zod request validation middleware.
 * Validates body, params, and/or query according to provided schema map.
 */
const validate = (schemas) => (req, res, next) => {
  try {
    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        return next(
          new AppError('Invalid route parameters.', 400, 'VALIDATION_ERROR', parsed.error.flatten())
        );
      }
      req.params = parsed.data;
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        return next(
          new AppError('Invalid query parameters.', 400, 'VALIDATION_ERROR', parsed.error.flatten())
        );
      }
      req.query = parsed.data;
    }

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body);
      if (!parsed.success) {
        return next(
          new AppError('Validation failed.', 400, 'VALIDATION_ERROR', parsed.error.flatten())
        );
      }
      req.body = parsed.data;
    }

    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = validate;
