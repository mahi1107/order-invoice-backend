const { z } = require('zod');

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const STATE_CODE_REGEX = /^[0-9]{2}$/;
const PHONE_REGEX = /^\+?[0-9\-\s]{8,20}$/;

const registerSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(255).toLowerCase(),
      password: z
        .string()
        .min(8, 'Password must be at least 8 characters long.')
        .max(128),
      businessName: z.string().trim().min(2).max(180).optional(),
      phone: z
        .string()
        .trim()
        .regex(PHONE_REGEX, 'Phone number must contain 8 to 20 digits/spaces/dashes.')
        .optional(),
      addressLine1: z.string().trim().min(4).max(255).optional(),
      addressLine2: z.string().trim().max(255).optional(),
      city: z.string().trim().min(2).max(100).optional(),
      state: z.string().trim().min(2).max(100).optional(),
      stateCode: z
        .string()
        .trim()
        .regex(STATE_CODE_REGEX, 'State code must be a 2-digit GST state code (e.g. 24 for Gujarat).')
        .optional(),
      pincode: z.string().trim().min(4).max(10).optional(),
      gstin: z
        .string()
        .trim()
        .toUpperCase()
        .regex(GSTIN_REGEX, 'Invalid 15-character GSTIN format.')
        .optional()
        .nullable(),
    })
    .superRefine((data, ctx) => {
      if (data.gstin && data.stateCode && !data.gstin.startsWith(data.stateCode)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['gstin'],
          message: `GSTIN prefix '${data.gstin.slice(0, 2)}' must match stateCode '${data.stateCode}'.`,
        });
      }
    }),
};

const loginSchema = {
  body: z.object({
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(1, 'Password is required.'),
  }),
};

module.exports = {
  registerSchema,
  loginSchema,
  GSTIN_REGEX,
  STATE_CODE_REGEX,
};
