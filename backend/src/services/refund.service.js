const crypto = require('crypto');
const Decimal = require('decimal.js');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { round2 } = require('../utils/gstCalculator');
const { ensureCustomerProfile } = require('./cart.service');

const generateRefundNumber = () => {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rnd = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `REF-${datePart}-${rnd}`;
};

const formatRefund = (refund) => ({
  ...refund,
  amount: Number(refund.amount).toFixed(2),
});

const ALLOWED_REFUND_TRANSITIONS = Object.freeze({
  PENDING: ['APPROVED', 'REJECTED'],
  APPROVED: ['PROCESSED', 'REJECTED'],
  REJECTED: [],
  PROCESSED: [],
});

const createRefundRequest = async (user, { orderId, paymentId, type, amount, reason, idempotencyKey }) => {
  if (idempotencyKey) {
    const existingByKey = await prisma.refund.findUnique({
      where: { idempotencyKey },
      include: { order: { select: { id: true, customerId: true } } },
    });
    if (existingByKey) {
      const isOwner =
        existingByKey.requestedById === user.id ||
        (user.customer && existingByKey.order?.customerId === user.customer.id);
      if (user.role === 'CUSTOMER' && !isOwner) {
        throw new AppError('Idempotency key already in use.', 409, 'IDEMPOTENCY_CONFLICT');
      }
      return { refund: formatRefund(existingByKey), idempotentReplay: true };
    }
  }

  const refund = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      include: {
        order: true,
        refunds: true,
      },
    });

    if (!payment || payment.orderId !== orderId) {
      throw new AppError(
        'Original payment not found for the specified order.',
        404,
        'PAYMENT_NOT_FOUND'
      );
    }

    if (user.role === 'CUSTOMER' && (!user.customer || payment.order.customerId !== user.customer.id)) {
      throw new AppError('Access denied to this order payment.', 403, 'FORBIDDEN');
    }

    if (!['PAID', 'PARTIALLY_REFUNDED'].includes(payment.status)) {
      throw new AppError(
        `Cannot refund a payment with status '${payment.status}'.`,
        400,
        'PAYMENT_NOT_REFUNDABLE'
      );
    }

    // Sum all non-rejected refunds already requested/approved/processed for this payment
    const committedRefunds = payment.refunds
      .filter((r) => r.status !== 'REJECTED')
      .reduce((acc, r) => acc.plus(r.amount), new Decimal(0));

    const paymentAmount = round2(payment.amount);
    const refundableBalance = round2(paymentAmount.minus(committedRefunds));

    if (refundableBalance.lte(0)) {
      throw new AppError(
        'This payment has already been fully refunded or has a full refund in progress.',
        409,
        'DUPLICATE_REFUND'
      );
    }

    // Prevent duplicate pending full refund or duplicate identical pending refund
    const duplicateFullPending = payment.refunds.find(
      (r) => r.status === 'PENDING' && r.type === 'FULL'
    );
    if (duplicateFullPending) {
      throw new AppError(
        'A full refund request is already pending for this payment.',
        409,
        'DUPLICATE_REFUND'
      );
    }

    let requestedAmount;
    if (type === 'FULL') {
      if (committedRefunds.gt(0)) {
        throw new AppError(
          `Cannot request a FULL refund after partial refunds (₹${committedRefunds.toFixed(2)}) exist. Request a PARTIAL refund for the remaining balance (₹${refundableBalance.toFixed(2)}).`,
          400,
          'FULL_REFUND_NOT_ELIGIBLE'
        );
      }
      requestedAmount = paymentAmount;
    } else {
      if (!amount || new Decimal(amount).lte(0)) {
        throw new AppError(
          'A positive refund amount is required for PARTIAL refunds.',
          400,
          'REFUND_AMOUNT_REQUIRED'
        );
      }
      requestedAmount = round2(amount);
    }

    if (requestedAmount.gt(refundableBalance)) {
      throw new AppError(
        `Refund amount (₹${requestedAmount.toFixed(2)}) exceeds remaining refundable balance (₹${refundableBalance.toFixed(2)}).`,
        400,
        'REFUND_EXCEEDS_PAYMENT'
      );
    }

    const created = await tx.refund.create({
      data: {
        refundNumber: generateRefundNumber(),
        orderId: payment.orderId,
        paymentId: payment.id,
        requestedById: user.id,
        idempotencyKey: idempotencyKey || null,
        type,
        amount: requestedAmount.toFixed(2),
        reason,
        status: 'PENDING',
      },
      include: {
        order: { select: { id: true, orderNumber: true, totalAmount: true } },
        payment: { select: { id: true, paymentReference: true, amount: true, status: true } },
      },
    });

    return created;
  });

  return { refund: formatRefund(refund), idempotentReplay: false };
};

const listRefunds = async (user, { page = 1, limit = 20, status, orderId }) => {
  const where = {};

  if (user.role === 'CUSTOMER') {
    const customer = ensureCustomerProfile(user);
    where.order = { customerId: customer.id };
  }
  if (status) where.status = status;
  if (orderId) where.orderId = orderId;

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.refund.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        order: { select: { id: true, orderNumber: true, status: true, paymentStatus: true } },
        payment: { select: { id: true, paymentReference: true, amount: true, status: true } },
      },
    }),
    prisma.refund.count({ where }),
  ]);

  return {
    items: items.map(formatRefund),
    total,
    page,
    limit,
  };
};

const getRefundById = async (user, refundId) => {
  const refund = await prisma.refund.findUnique({
    where: { id: refundId },
    include: {
      order: { select: { id: true, orderNumber: true, customerId: true, paymentStatus: true } },
      payment: { select: { id: true, paymentReference: true, amount: true, status: true } },
      requestedBy: { select: { id: true, name: true, email: true } },
      processedBy: { select: { id: true, name: true, email: true } },
    },
  });

  if (!refund) {
    throw new AppError('Refund not found.', 404, 'REFUND_NOT_FOUND');
  }

  if (user.role === 'CUSTOMER' && (!user.customer || refund.order.customerId !== user.customer.id)) {
    throw new AppError('Access denied to this refund.', 403, 'FORBIDDEN');
  }

  return formatRefund(refund);
};

const updateRefundStatus = async (user, refundId, { status: toStatus, adminNotes }) => {
  const updated = await prisma.$transaction(async (tx) => {
    const refund = await tx.refund.findUnique({
      where: { id: refundId },
      include: {
        payment: { include: { refunds: true } },
        order: { include: { payments: true } },
      },
    });

    if (!refund) {
      throw new AppError('Refund not found.', 404, 'REFUND_NOT_FOUND');
    }

    const allowed = ALLOWED_REFUND_TRANSITIONS[refund.status] || [];
    if (!allowed.includes(toStatus)) {
      throw new AppError(
        `Invalid refund status transition from '${refund.status}' to '${toStatus}'. Allowed: ${allowed.join(', ') || 'none'}.`,
        400,
        'INVALID_REFUND_TRANSITION'
      );
    }

    const updatedRefund = await tx.refund.update({
      where: { id: refundId },
      data: {
        status: toStatus,
        processedById: user.id,
        adminNotes: adminNotes || refund.adminNotes,
        processedAt: ['PROCESSED', 'REJECTED'].includes(toStatus) ? new Date() : refund.processedAt,
      },
    });

    // When a refund is marked PROCESSED, recalculate payment & order payment status atomically
    if (toStatus === 'PROCESSED') {
      const processedTotalForPayment = refund.payment.refunds
        .filter((r) => r.status === 'PROCESSED' || r.id === refund.id)
        .reduce((acc, r) => acc.plus(r.amount), new Decimal(0));

      const paymentAmount = round2(refund.payment.amount);
      if (processedTotalForPayment.gt(paymentAmount)) {
        throw new AppError(
          'Processed refund total would exceed original payment amount.',
          409,
          'REFUND_EXCEEDS_PAYMENT'
        );
      }

      const newPaymentStatus = processedTotalForPayment.gte(paymentAmount)
        ? 'REFUNDED'
        : 'PARTIALLY_REFUNDED';

      await tx.payment.update({
        where: { id: refund.paymentId },
        data: { status: newPaymentStatus },
      });

      // Recompute overall order payment status
      const allOrderRefunds = await tx.refund.findMany({
        where: { orderId: refund.orderId, status: 'PROCESSED' },
      });
      const totalOrderRefunded = allOrderRefunds.reduce(
        (acc, r) => acc.plus(r.amount),
        new Decimal(0)
      );
      const totalOrderPaid = refund.order.payments
        .filter((p) => ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status))
        .reduce((acc, p) => acc.plus(p.amount), new Decimal(0));

      const orderPaymentStatus = totalOrderRefunded.gte(totalOrderPaid)
        ? 'REFUNDED'
        : 'PARTIALLY_REFUNDED';

      await tx.order.update({
        where: { id: refund.orderId },
        data: { paymentStatus: orderPaymentStatus },
      });
    }

    return updatedRefund;
  });

  return formatRefund(updated);
};

module.exports = {
  createRefundRequest,
  listRefunds,
  getRefundById,
  updateRefundStatus,
};
