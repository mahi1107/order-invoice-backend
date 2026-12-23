const { z } = require('zod');

const uuidParam = z.object({
  id: z.string().uuid('Invalid UUID format.'),
});

const HSN_REGEX = /^[0-9]{4,8}$/;

const createProductSchema = {
  body: z.object({
    sku: z.string().trim().min(2).max(60).toUpperCase(),
    name: z.string().trim().min(2).max(200),
    description: z.string().trim().min(5).max(2000),
    category: z.string().trim().min(2).max(100),
    fabricType: z.string().trim().min(2).max(100),
    gsm: z.coerce.number().int().min(20).max(1500).optional().nullable(),
    color: z.string().trim().min(2).max(60),
    unit: z.enum(['METER', 'PIECE', 'KG', 'ROLL', 'SET']).default('METER'),
    hsnCode: z.string().trim().regex(HSN_REGEX, 'HSN code must be 4 to 8 digits.'),
    gstRate: z.coerce
      .number()
      .min(0)
      .max(28)
      .refine((v) => [0, 5, 12, 18, 28].includes(v), {
        message: 'GST rate must be a standard slab (0, 5, 12, 18, or 28).',
      }),
    unitPrice: z.coerce.number().positive('Unit price must be greater than 0.').max(10000000),
    stockQuantity: z.coerce.number().int().min(0).default(0),
    minOrderQty: z.coerce.number().int().min(1).default(1),
    isActive: z.boolean().optional(),
    imageUrl: z.string().url().optional().nullable(),
  }),
};

const updateProductSchema = {
  params: uuidParam,
  body: createProductSchema.body.partial().refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update.',
  }),
};

const listProductsQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(120).optional(),
    category: z.string().trim().max(100).optional(),
    hsnCode: z.string().trim().max(8).optional(),
    includeInactive: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
  }),
};

const productIdSchema = {
  params: uuidParam,
};

module.exports = {
  createProductSchema,
  updateProductSchema,
  listProductsQuerySchema,
  productIdSchema,
};
