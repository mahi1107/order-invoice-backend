const { z } = require('zod');
const { STATE_CODE_REGEX } = require('./auth.validator');

const ORDER_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
];

const PAYMENT_STATUSES = [
  'PENDING',
  'PARTIALLY_PAID',
  'PAID',
  'FAILED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
];

const createOrderSchema = {
  body: z.object({
    cartId: z.string().uuid().optional(),
    idempotencyKey: z.string().trim().min(4).max(120).optional(),
    placeOfSupply: z.string().trim().min(2).max(100).optional(),
    placeOfSupplyCode: z
      .string()
      .trim()
      .regex(STATE_CODE_REGEX, 'Place of supply code must be 2 digits.')
      .optional(),
    shippingAddress: z
      .object({
        addressLine1: z.string().trim().min(3).max(255),
        addressLine2: z.string().trim().max(255).optional(),
        city: z.string().trim().min(2).max(100),
        state: z.string().trim().min(2).max(100),
        stateCode: z.string().trim().regex(STATE_CODE_REGEX),
        pincode: z.string().trim().min(4).max(10),
      })
      .optional(),
    notes: z.string().trim().max(1000).optional(),
  }),
};

const updateOrderStatusSchema = {
  params: z.object({
    id: z.string().uuid('Invalid order ID UUID.'),
  }),
  body: z.object({
    status: z.enum(ORDER_STATUSES),
    reason: z.string().trim().max(500).optional(),
  }),
};

const orderIdSchema = {
  params: z.object({
    id: z.string().uuid('Invalid order ID UUID.'),
  }),
};

const listOrdersQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(ORDER_STATUSES).optional(),
    paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  }),
};

module.exports = {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  createOrderSchema,
  updateOrderStatusSchema,
  orderIdSchema,
  listOrdersQuerySchema,
};
