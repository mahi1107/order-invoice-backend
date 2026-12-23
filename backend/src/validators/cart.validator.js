const { z } = require('zod');

const addCartItemSchema = {
  body: z.object({
    productId: z.string().uuid('Valid productId UUID is required.'),
    quantity: z.coerce.number().int().positive('Quantity must be a positive integer.').max(100000),
  }),
};

const updateCartItemSchema = {
  params: z.object({
    id: z.string().uuid('Valid cart item ID UUID is required.'),
  }),
  body: z.object({
    quantity: z.coerce.number().int().positive('Quantity must be a positive integer.').max(100000),
  }),
};

const cartItemIdSchema = {
  params: z.object({
    id: z.string().uuid('Valid cart item ID UUID is required.'),
  }),
};

module.exports = {
  addCartItemSchema,
  updateCartItemSchema,
  cartItemIdSchema,
};
