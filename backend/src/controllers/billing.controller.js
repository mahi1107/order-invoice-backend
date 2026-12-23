const invoiceService = require('../services/invoice.service');
const paymentService = require('../services/payment.service');
const refundService = require('../services/refund.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendPaginated } = require('../utils/response');

// Payments
const createPayment = asyncHandler(async (req, res) => {
  const result = await paymentService.recordPayment(req.user, req.body);
  return sendSuccess(res, 201, 'Payment recorded successfully.', result);
});

// Invoices
const listInvoices = asyncHandler(async (req, res) => {
  const result = await invoiceService.listInvoices(req.user, req.query);
  return sendPaginated(res, {
    message: 'Invoices retrieved successfully.',
    ...result,
  });
});

const getInvoice = asyncHandler(async (req, res) => {
  const invoice = await invoiceService.getInvoiceById(req.user, req.params.id);
  return sendSuccess(res, 200, 'Invoice retrieved successfully.', invoice);
});

const generateInvoice = asyncHandler(async (req, res) => {
  const invoice = await invoiceService.createInvoiceManually(req.user, req.params.orderId);
  return sendSuccess(res, 201, 'GST invoice generated successfully.', invoice);
});

// Refunds
const createRefund = asyncHandler(async (req, res) => {
  const { refund, idempotentReplay } = await refundService.createRefundRequest(req.user, req.body);
  return sendSuccess(
    res,
    idempotentReplay ? 200 : 201,
    idempotentReplay ? 'Existing refund returned (idempotent replay).' : 'Refund request created successfully.',
    refund
  );
});

const listRefunds = asyncHandler(async (req, res) => {
  const result = await refundService.listRefunds(req.user, req.query);
  return sendPaginated(res, {
    message: 'Refunds retrieved successfully.',
    ...result,
  });
});

const getRefund = asyncHandler(async (req, res) => {
  const refund = await refundService.getRefundById(req.user, req.params.id);
  return sendSuccess(res, 200, 'Refund details retrieved successfully.', refund);
});

const updateRefundStatus = asyncHandler(async (req, res) => {
  const refund = await refundService.updateRefundStatus(req.user, req.params.id, req.body);
  return sendSuccess(res, 200, 'Refund status updated successfully.', refund);
});

module.exports = {
  createPayment,
  listInvoices,
  getInvoice,
  generateInvoice,
  createRefund,
  listRefunds,
  getRefund,
  updateRefundStatus,
};
