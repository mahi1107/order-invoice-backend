const crypto = require('crypto');
const Decimal = require('decimal.js');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { round2 } = require('../utils/gstCalculator');
const { generateInvoiceForOrder, formatInvoice } = require('./invoice.service');

const generatePaymentRef = () => {
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PAY-${ts}-${rnd}`;
};

const recordPayment = async (user, { orderId, method, amount, paymentReference, autoGenerateInvoice = true, metadata }) => {
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { payments: true },
    });

    if (!order) {
      throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
    }

    if (user.role === 'CUSTOMER' && (!user.customer || order.customerId !== user.customer.id)) {
      throw new AppError('Access denied to this order.', 403, 'FORBIDDEN');
    }

    if (order.status === 'CANCELLED') {
      throw new AppError('Cannot record payment for a cancelled order.', 400, 'ORDER_CANCELLED');
    }

    const orderTotal = round2(order.totalAmount);
    const alreadyPaid = order.payments
      .filter((p) => ['PAID', 'PARTIALLY_REFUNDED'].includes(p.status))
      .reduce((acc, p) => acc.plus(p.amount), new Decimal(0));

    const payAmount = round2(amount);
    const remaining = round2(orderTotal.minus(alreadyPaid));

    if (remaining.lte(0)) {
      throw new AppError('Order has already been paid in full.', 409, 'ORDER_ALREADY_PAID');
    }

    if (payAmount.gt(remaining)) {
      throw new AppError(
        `Payment amount (₹${payAmount.toFixed(2)}) exceeds remaining balance (₹${remaining.toFixed(2)}).`,
        400,
        'PAYMENT_EXCEEDS_BALANCE'
      );
    }

    const ref = paymentReference || generatePaymentRef();

    const payment = await tx.payment.create({
      data: {
        orderId: order.id,
        paymentReference: ref,
        method,
        status: 'PAID',
        amount: payAmount.toFixed(2),
        currency: 'INR',
        paidAt: new Date(),
        metadata: metadata || null,
      },
    });

    const newTotalPaid = round2(alreadyPaid.plus(payAmount));
    const newPaymentStatus = newTotalPaid.gte(orderTotal) ? 'PAID' : 'PARTIALLY_PAID';

    await tx.order.update({
      where: { id: order.id },
      data: { paymentStatus: newPaymentStatus },
    });

    let invoice = null;
    if (autoGenerateInvoice && newPaymentStatus === 'PAID') {
      invoice = await generateInvoiceForOrder(tx, order.id);
    }

    return {
      payment: { ...payment, amount: Number(payment.amount).toFixed(2) },
      orderPaymentStatus: newPaymentStatus,
      invoice: invoice ? formatInvoice(invoice) : null,
    };
  });

  return result;
};

module.exports = {
  recordPayment,
};
