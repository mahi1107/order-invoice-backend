const jwt = require('jsonwebtoken');
const config = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Verifies JWT Bearer token and attaches req.user (with customer relation if present).
 */
const authenticate = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Provide a valid Bearer token.', 401, 'UNAUTHORIZED');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Authentication token is missing.', 401, 'UNAUTHORIZED');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, config.jwt.secret);
  } catch (err) {
    const message =
      err.name === 'TokenExpiredError'
        ? 'Authentication token has expired.'
        : 'Invalid authentication token.';
    throw new AppError(message, 401, 'INVALID_TOKEN');
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      customer: {
        select: {
          id: true,
          businessName: true,
          contactName: true,
          state: true,
          stateCode: true,
          gstin: true,
        },
      },
    },
  });

  if (!user || !user.isActive) {
    throw new AppError('User account not found or deactivated.', 401, 'UNAUTHORIZED');
  }

  req.user = user;
  next();
});

/**
 * Role-based access control middleware.
 */
const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new AppError(
        `Access denied. Required role(s): ${allowedRoles.join(', ')}.`,
        403,
        'FORBIDDEN'
      )
    );
  }
  return next();
};

/**
 * Optionally parses Bearer JWT if present without failing public requests.
 */
const optionalAuthenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice(7).trim();
  if (!token) return next();
  try {
    const decoded = jwt.verify(token, config.jwt.secret);
    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: { id: true, email: true, name: true, role: true, isActive: true },
    });
    if (user && user.isActive) {
      req.user = user;
    }
  } catch (_) {
    // Ignore invalid tokens on public routes
  }
  return next();
};

module.exports = {
  authenticate,
  optionalAuthenticate,
  authorize,
};
