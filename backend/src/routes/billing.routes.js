const express = require('express');
const billingController = require('../controllers/billing.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const { z } = require('zod');
const {
  createPaymentSchema,
  listInvoicesQuerySchema,
  invoiceIdSchema,
  createRefundSchema,
  updateRefundStatusSchema,
  listRefundsQuerySchema,
  refundIdSchema,
} = require('../validators/billing.validator');

const paymentRouter = express.Router();
paymentRouter.use(authenticate);
paymentRouter.post(
  '/',
  authorize('ADMIN', 'STAFF'),
  validate(createPaymentSchema),
  billingController.createPayment
);

const invoiceRouter = express.Router();
invoiceRouter.use(authenticate);
invoiceRouter.get('/', validate(listInvoicesQuerySchema), billingController.listInvoices);
invoiceRouter.get('/:id', validate(invoiceIdSchema), billingController.getInvoice);
invoiceRouter.post(
  '/order/:orderId',
  validate({ params: z.object({ orderId: z.string().uuid('Invalid orderId UUID.') }) }),
  billingController.generateInvoice
);

const refundRouter = express.Router();
refundRouter.use(authenticate);
refundRouter.post('/', validate(createRefundSchema), billingController.createRefund);
refundRouter.get('/', validate(listRefundsQuerySchema), billingController.listRefunds);
refundRouter.get('/:id', validate(refundIdSchema), billingController.getRefund);
refundRouter.patch(
  '/:id/status',
  authorize('ADMIN', 'STAFF'),
  validate(updateRefundStatusSchema),
  billingController.updateRefundStatus
);

module.exports = {
  paymentRouter,
  invoiceRouter,
  refundRouter,
};
