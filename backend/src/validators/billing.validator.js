const { z } = require('zod');

const createPaymentSchema = {
  body: z.object({
    orderId: z.string().uuid('Valid orderId UUID is required.'),
    method: z.enum(['BANK_TRANSFER', 'UPI', 'CARD', 'NEFT_RTGS', 'CHEQUE', 'CASH']),
    amount: z.coerce.number().finite().positive('Payment amount must be greater than 0.').max(100000000),
    paymentReference: z.string().trim().min(3).max(120).optional(),
    autoGenerateInvoice: z.boolean().optional().default(true),
    metadata: z.record(z.any()).optional(),
  }),
};

const listInvoicesQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    financialYear: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}$/, 'Financial year must match YYYY-YY.')
      .optional(),
    status: z.enum(['ISSUED', 'CANCELLED']).optional(),
  }),
};

const invoiceIdSchema = {
  params: z.object({
    id: z.string().uuid('Invalid invoice ID UUID.'),
  }),
};

const createRefundSchema = {
  body: z
    .object({
      orderId: z.string().uuid('Valid orderId UUID is required.'),
      paymentId: z.string().uuid('Valid paymentId UUID is required.'),
      type: z.enum(['FULL', 'PARTIAL']),
      amount: z.coerce
        .number()
        .finite()
        .positive('Refund amount must be greater than 0.')
        .max(100000000)
        .optional(),
      reason: z.string().trim().min(5, 'Refund reason must be at least 5 characters.').max(1000),
      idempotencyKey: z.string().trim().min(4).max(120).optional(),
    })
    .superRefine((data, ctx) => {
      if (data.type === 'PARTIAL' && (data.amount === undefined || data.amount <= 0)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['amount'],
          message: 'A positive refund amount is required for PARTIAL refunds.',
        });
      }
    }),
};

const updateRefundStatusSchema = {
  params: z.object({
    id: z.string().uuid('Invalid refund ID UUID.'),
  }),
  body: z.object({
    status: z.enum(['APPROVED', 'REJECTED', 'PROCESSED']),
    adminNotes: z.string().trim().max(1000).optional(),
  }),
};

const listRefundsQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'PROCESSED']).optional(),
    orderId: z.string().uuid().optional(),
  }),
};

const refundIdSchema = {
  params: z.object({
    id: z.string().uuid('Invalid refund ID UUID.'),
  }),
};

module.exports = {
  createPaymentSchema,
  listInvoicesQuerySchema,
  invoiceIdSchema,
  createRefundSchema,
  updateRefundStatusSchema,
  listRefundsQuerySchema,
  refundIdSchema,
};
