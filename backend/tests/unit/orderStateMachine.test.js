const {
  isValidTransition,
  assertValidTransition,
} = require('../../src/utils/orderStateMachine');

describe('Order State Machine', () => {
  test('allows valid forward lifecycle transitions', () => {
    expect(isValidTransition('PENDING', 'CONFIRMED')).toBe(true);
    expect(isValidTransition('CONFIRMED', 'PROCESSING')).toBe(true);
    expect(isValidTransition('PROCESSING', 'SHIPPED')).toBe(true);
    expect(isValidTransition('SHIPPED', 'DELIVERED')).toBe(true);
  });

  test('allows cancellation before shipment', () => {
    expect(isValidTransition('PENDING', 'CANCELLED')).toBe(true);
    expect(isValidTransition('CONFIRMED', 'CANCELLED')).toBe(true);
    expect(isValidTransition('PROCESSING', 'CANCELLED')).toBe(true);
    expect(isValidTransition('SHIPPED', 'CANCELLED')).toBe(false);
  });

  test('rejects skipping stages and backwards transitions', () => {
    expect(() => assertValidTransition('PENDING', 'SHIPPED')).toThrow(/Invalid order status transition/);
    expect(() => assertValidTransition('PROCESSING', 'CONFIRMED')).toThrow(/Invalid order status transition/);
  });

  test('prevents modification of terminal statuses', () => {
    expect(() => assertValidTransition('DELIVERED', 'CANCELLED')).toThrow(/terminal status/);
    expect(() => assertValidTransition('DELIVERED', 'PROCESSING')).toThrow(/terminal status/);
    expect(() => assertValidTransition('CANCELLED', 'CONFIRMED')).toThrow(/terminal status/);
  });
});
