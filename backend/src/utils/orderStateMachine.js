const AppError = require('./AppError');

/**
 * Valid Order Lifecycle Transitions
 *
 * PENDING    -> CONFIRMED | CANCELLED
 * CONFIRMED  -> PROCESSING | CANCELLED
 * PROCESSING -> SHIPPED | CANCELLED
 * SHIPPED    -> DELIVERED
 * DELIVERED  -> (terminal / completed)
 * CANCELLED  -> (terminal / cancelled)
 */
const ALLOWED_TRANSITIONS = Object.freeze({
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
});

const TERMINAL_STATUSES = Object.freeze(['DELIVERED', 'CANCELLED']);

const isValidTransition = (fromStatus, toStatus) => {
  const allowed = ALLOWED_TRANSITIONS[fromStatus];
  if (!allowed) return false;
  return allowed.includes(toStatus);
};

const isTerminalStatus = (status) => TERMINAL_STATUSES.includes(status);

const assertValidTransition = (fromStatus, toStatus) => {
  if (isTerminalStatus(fromStatus)) {
    throw new AppError(
      `Order is already in terminal status '${fromStatus}' and cannot be modified.`,
      409,
      'ORDER_IMMUTABLE'
    );
  }
  if (!isValidTransition(fromStatus, toStatus)) {
    const allowed = ALLOWED_TRANSITIONS[fromStatus] || [];
    throw new AppError(
      `Invalid order status transition from '${fromStatus}' to '${toStatus}'. Allowed transitions: ${allowed.join(', ') || 'none'}.`,
      400,
      'INVALID_ORDER_TRANSITION',
      { fromStatus, toStatus, allowed }
    );
  }
};

module.exports = {
  ALLOWED_TRANSITIONS,
  TERMINAL_STATUSES,
  isValidTransition,
  isTerminalStatus,
  assertValidTransition,
};
