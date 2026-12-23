const prisma = require('../config/prisma');
const config = require('../config/env');
const AppError = require('../utils/AppError');
const { getIndianFinancialYear, formatInvoiceNumber } = require('../utils/gstCalculator');
const { ensureCustomerProfile } = require('./cart.service');

const formatInvoice = (inv) => ({
  ...inv,
  subtotal: Number(inv.subtotal).toFixed(2),
  cgstAmount: Number(inv.cgstAmount).toFixed(2),
  sgstAmount: Number(inv.sgstAmount).toFixed(2),
  igstAmount: Number(inv.igstAmount).toFixed(2),
  totalTax: Number(inv.totalTax).toFixed(2),
  roundOff: Number(inv.roundOff).toFixed(2),
  totalAmount: Number(inv.totalAmount).toFixed(2),
});

/**
 * Concurrency-safe sequential invoice number allocation.
 * In PostgreSQL, upsert with atomic `increment: 1` acquires a row-level lock on
 * the financial_year row in `invoice_sequences` inside the enclosing transaction,
 * preventing duplicate sequence numbers under concurrent checkouts/payments.
 */
const allocateNextInvoiceNumber = async (tx, invoiceDate = new Date()) => {
  const financialYear = getIndianFinancialYear(invoiceDate);

  const sequence = await tx.invoiceSequence.upsert({
    where: { financialYear },
    create: {
      financialYear,
      lastNumber: 1,
    },
    update: {
      lastNumber: {
        increment: 1,
      },
    },
  });

  return {
    financialYear,
    invoiceNumber: formatInvoiceNumber(config.invoicePrefix, financialYear, sequence.lastNumber),
  };
};

const formatAddressString = (addr) => {
  if (!addr) return '';
  if (typeof addr === 'string') return addr;
  return [addr.addressLine1, addr.addressLine2, addr.city, addr.state, addr.pincode]
    .filter(Boolean)
    .join(', ');
};

/**
 * Generate and permanently store a GST-compliant invoice for an order.
 * Idempotent: returns existing invoice if one has already been issued for the order.
 */
const generateInvoiceForOrder = async (tx, orderId) => {
  const existing = await tx.invoice.findUnique({ where: { orderId } });
  if (existing) {
    return existing;
  }

  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: {
      customer: true,
      items: true,
    },
  });

  if (!order) {
    throw new AppError('Order not found for invoice generation.', 404, 'ORDER_NOT_FOUND');
  }

  if (order.status === 'CANCELLED') {
    throw new AppError('Cannot generate an invoice for a cancelled order.', 400, 'ORDER_CANCELLED');
  }

  const invoiceDate = new Date();
  const { financialYear, invoiceNumber } = await allocateNextInvoiceNumber(tx, invoiceDate);

  const lineItemsSnapshot = order.items.map((item) => ({
    productId: item.productId,
    sku: item.sku,
    description: item.productName,
    hsnCode: item.hsnCode,
    unit: item.unit,
    quantity: item.quantity,
    unitPrice: Number(item.unitPrice).toFixed(2),
    taxableAmount: Number(item.taxableAmount).toFixed(2),
    gstRate: Number(item.gstRate).toFixed(2),
    cgstRate: Number(item.cgstRate).toFixed(2),
    sgstRate: Number(item.sgstRate).toFixed(2),
    igstRate: Number(item.igstRate).toFixed(2),
    cgstAmount: Number(item.cgstAmount).toFixed(2),
    sgstAmount: Number(item.sgstAmount).toFixed(2),
    igstAmount: Number(item.igstAmount).toFixed(2),
    totalAmount: Number(item.totalAmount).toFixed(2),
  }));

  const customerAddress = formatAddressString(order.shippingAddress) ||
    formatAddressString({
      addressLine1: order.customer.addressLine1,
      addressLine2: order.customer.addressLine2,
      city: order.customer.city,
      state: order.customer.state,
      pincode: order.customer.pincode,
    });

  const invoice = await tx.invoice.create({
    data: {
      invoiceNumber,
      orderId: order.id,
      customerId: order.customerId,
      invoiceDate,
      financialYear,
      sellerName: config.seller.name,
      sellerAddress: config.seller.address,
      sellerState: config.seller.state,
      sellerStateCode: config.seller.stateCode,
      sellerGstin: config.seller.gstin,
      customerName: order.customer.contactName,
      customerBusinessName: order.customer.businessName,
      customerAddress,
      customerState: order.customer.state,
      customerStateCode: order.customer.stateCode,
      customerGstin: order.customer.gstin || null,
      placeOfSupply: order.placeOfSupply,
      placeOfSupplyCode: order.placeOfSupplyCode,
      isIntraState: order.isIntraState,
      subtotal: order.subtotal,
      cgstAmount: order.totalCgst,
      sgstAmount: order.totalSgst,
      igstAmount: order.totalIgst,
      totalTax: order.totalTax,
      roundOff: order.roundOff,
      totalAmount: order.totalAmount,
      status: 'ISSUED',
      lineItemsSnapshot,
    },
  });

  return invoice;
};

const createInvoiceManually = async (user, orderId) => {
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
    }
    if (user.role === 'CUSTOMER') {
      if (!user.customer || order.customerId !== user.customer.id) {
        throw new AppError('Access denied to this order.', 403, 'FORBIDDEN');
      }
      if (order.paymentStatus !== 'PAID') {
        throw new AppError(
          'Customers can only generate an invoice once the order is paid in full.',
          403,
          'INVOICE_PAYMENT_REQUIRED'
        );
      }
    }
    return generateInvoiceForOrder(tx, orderId);
  });

  return formatInvoice(result);
};

const listInvoices = async (user, { page = 1, limit = 20, financialYear, status }) => {
  const where = {};

  if (user.role === 'CUSTOMER') {
    const customer = ensureCustomerProfile(user);
    where.customerId = customer.id;
  }
  if (financialYear) where.financialYear = financialYear;
  if (status) where.status = status;

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      skip,
      take: limit,
      orderBy: { invoiceDate: 'desc' },
      include: {
        order: {
          select: { id: true, orderNumber: true, status: true, paymentStatus: true },
        },
      },
    }),
    prisma.invoice.count({ where }),
  ]);

  return {
    items: items.map(formatInvoice),
    total,
    page,
    limit,
  };
};

const getInvoiceById = async (user, invoiceId) => {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      order: {
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentStatus: true,
          createdAt: true,
        },
      },
    },
  });

  if (!invoice) {
    throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND');
  }

  if (user.role === 'CUSTOMER' && (!user.customer || invoice.customerId !== user.customer.id)) {
    throw new AppError('Access denied to this invoice.', 403, 'FORBIDDEN');
  }

  return formatInvoice(invoice);
};

module.exports = {
  formatInvoice,
  allocateNextInvoiceNumber,
  generateInvoiceForOrder,
  createInvoiceManually,
  listInvoices,
  getInvoiceById,
};
