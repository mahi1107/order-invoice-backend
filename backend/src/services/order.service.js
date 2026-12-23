const crypto = require('crypto');
const prisma = require('../config/prisma');
const config = require('../config/env');
const AppError = require('../utils/AppError');
const { calculateOrderTotals } = require('../utils/gstCalculator');
const { assertValidTransition } = require('../utils/orderStateMachine');
const { ensureCustomerProfile } = require('./cart.service');

const generateOrderNumber = () => {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${datePart}-${randomPart}`;
};

const formatOrder = (order) => ({
  ...order,
  subtotal: Number(order.subtotal).toFixed(2),
  totalCgst: Number(order.totalCgst).toFixed(2),
  totalSgst: Number(order.totalSgst).toFixed(2),
  totalIgst: Number(order.totalIgst).toFixed(2),
  totalTax: Number(order.totalTax).toFixed(2),
  roundOff: Number(order.roundOff).toFixed(2),
  totalAmount: Number(order.totalAmount).toFixed(2),
  items: order.items
    ? order.items.map((item) => ({
        ...item,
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
      }))
    : undefined,
  payments: order.payments
    ? order.payments.map((p) => ({
        ...p,
        amount: Number(p.amount).toFixed(2),
      }))
    : undefined,
});

const createOrderFromCart = async (user, payload = {}) => {
  const customer = ensureCustomerProfile(user);

  // Prevent duplicate processing via idempotency key
  if (payload.idempotencyKey) {
    const existingByKey = await prisma.order.findUnique({
      where: { idempotencyKey: payload.idempotencyKey },
      include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
    });
    if (existingByKey) {
      if (existingByKey.customerId !== customer.id) {
        throw new AppError('Idempotency key already in use.', 409, 'IDEMPOTENCY_CONFLICT');
      }
      return { order: formatOrder(existingByKey), idempotentReplay: true };
    }
  }

  const order = await prisma.$transaction(async (tx) => {
    const cartWhere = payload.cartId
      ? { id: payload.cartId, customerId: customer.id }
      : { customerId: customer.id, status: 'ACTIVE' };

    const cart = await tx.cart.findFirst({
      where: cartWhere,
      include: {
        items: {
          include: { product: true },
        },
      },
    });

    if (!cart) {
      throw new AppError('Active shopping cart not found.', 404, 'CART_NOT_FOUND');
    }

    if (cart.status !== 'ACTIVE') {
      throw new AppError(
        'This cart has already been converted into an order.',
        409,
        'DUPLICATE_ORDER_ATTEMPT'
      );
    }

    if (!cart.items || cart.items.length === 0) {
      throw new AppError('Cannot create an order from an empty cart.', 400, 'EMPTY_CART');
    }

    // Validate every product's availability, MOQ, and stock
    for (const item of cart.items) {
      if (!item.product || !item.product.isActive) {
        throw new AppError(
          `Product '${item.product ? item.product.name : item.productId}' is no longer available.`,
          400,
          'PRODUCT_UNAVAILABLE'
        );
      }
      if (item.quantity < item.product.minOrderQty) {
        throw new AppError(
          `Quantity for '${item.product.name}' is below minimum order quantity (${item.product.minOrderQty}).`,
          400,
          'BELOW_MIN_ORDER_QTY'
        );
      }
      if (item.quantity > item.product.stockQuantity) {
        throw new AppError(
          `Insufficient stock for '${item.product.name}'. Available: ${item.product.stockQuantity}, requested: ${item.quantity}.`,
          400,
          'INSUFFICIENT_STOCK'
        );
      }
    }

    const fullCustomer = await tx.customer.findUnique({ where: { id: customer.id } });
    const shippingAddress = payload.shippingAddress || {
      addressLine1: fullCustomer.addressLine1,
      addressLine2: fullCustomer.addressLine2,
      city: fullCustomer.city,
      state: fullCustomer.state,
      stateCode: fullCustomer.stateCode,
      pincode: fullCustomer.pincode,
    };

    const placeOfSupply = payload.placeOfSupply || shippingAddress.state || fullCustomer.state;
    const placeOfSupplyCode =
      payload.placeOfSupplyCode || shippingAddress.stateCode || fullCustomer.stateCode;

    const totals = calculateOrderTotals({
      items: cart.items.map((item) => ({
        productId: item.product.id,
        productName: item.product.name,
        sku: item.product.sku,
        hsnCode: item.product.hsnCode,
        unit: item.product.unit,
        quantity: item.quantity,
        unitPrice: item.product.unitPrice.toString(),
        gstRate: item.product.gstRate.toString(),
      })),
      sellerStateCode: config.seller.stateCode,
      placeOfSupplyCode,
    });

    // Atomically mark cart as CONVERTED (guards against concurrent double-checkout)
    const cartLock = await tx.cart.updateMany({
      where: { id: cart.id, status: 'ACTIVE' },
      data: { status: 'CONVERTED' },
    });
    if (cartLock.count !== 1) {
      throw new AppError(
        'This cart has already been converted into an order.',
        409,
        'DUPLICATE_ORDER_ATTEMPT'
      );
    }

    // Conditionally decrement stock for each ordered product (prevents overselling under concurrency)
    for (const item of cart.items) {
      const stockUpdate = await tx.product.updateMany({
        where: {
          id: item.productId,
          isActive: true,
          stockQuantity: { gte: item.quantity },
        },
        data: { stockQuantity: { decrement: item.quantity } },
      });
      if (stockUpdate.count !== 1) {
        throw new AppError(
          `Insufficient stock for '${item.product.name}' during checkout. Please retry.`,
          409,
          'INSUFFICIENT_STOCK'
        );
      }
    }

    const createdOrder = await tx.order.create({
      data: {
        orderNumber: generateOrderNumber(),
        customerId: customer.id,
        cartId: cart.id,
        idempotencyKey: payload.idempotencyKey || null,
        status: 'PENDING',
        paymentStatus: 'PENDING',
        placeOfSupply,
        placeOfSupplyCode,
        isIntraState: totals.isIntraState,
        subtotal: totals.subtotal,
        totalCgst: totals.totalCgst,
        totalSgst: totals.totalSgst,
        totalIgst: totals.totalIgst,
        totalTax: totals.totalTax,
        roundOff: totals.roundOff,
        totalAmount: totals.totalAmount,
        shippingAddress,
        notes: payload.notes || null,
        items: {
          create: totals.items.map((line) => ({
            productId: line.productId,
            productName: line.productName,
            sku: line.sku,
            hsnCode: line.hsnCode,
            unit: line.unit,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            taxableAmount: line.taxableAmount,
            gstRate: line.gstRate,
            cgstRate: line.cgstRate,
            sgstRate: line.sgstRate,
            igstRate: line.igstRate,
            cgstAmount: line.cgstAmount,
            sgstAmount: line.sgstAmount,
            igstAmount: line.igstAmount,
            totalAmount: line.totalAmount,
          })),
        },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: 'PENDING',
            changedById: user.id,
            reason: 'Order created from shopping cart.',
          },
        },
      },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    return createdOrder;
  });

  return { order: formatOrder(order), idempotentReplay: false };
};

const listOrders = async (user, { page = 1, limit = 20, status, paymentStatus }) => {
  const where = {};

  if (user.role === 'CUSTOMER') {
    const customer = ensureCustomerProfile(user);
    where.customerId = customer.id;
  }
  if (status) where.status = status;
  if (paymentStatus) where.paymentStatus = paymentStatus;

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.order.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        items: true,
        customer: {
          select: {
            id: true,
            businessName: true,
            contactName: true,
            city: true,
            state: true,
            gstin: true,
          },
        },
        invoice: {
          select: { id: true, invoiceNumber: true, status: true },
        },
      },
    }),
    prisma.order.count({ where }),
  ]);

  return {
    items: items.map(formatOrder),
    total,
    page,
    limit,
  };
};

const getOrderById = async (user, orderId) => {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      customer: true,
      payments: { orderBy: { createdAt: 'desc' } },
      invoice: true,
      refunds: { orderBy: { createdAt: 'desc' } },
      statusHistory: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!order) {
    throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
  }

  if (user.role === 'CUSTOMER' && (!user.customer || order.customerId !== user.customer.id)) {
    throw new AppError('Access denied to this order.', 403, 'FORBIDDEN');
  }

  return formatOrder(order);
};

const updateOrderStatus = async (user, orderId, { status: toStatus, reason }) => {
  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    if (!order) {
      throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
    }

    // Customers may only cancel their own PENDING orders
    if (user.role === 'CUSTOMER') {
      if (!user.customer || order.customerId !== user.customer.id) {
        throw new AppError('Access denied to this order.', 403, 'FORBIDDEN');
      }
      if (toStatus !== 'CANCELLED' || order.status !== 'PENDING') {
        throw new AppError(
          'Customers can only cancel orders that are in PENDING status.',
          403,
          'FORBIDDEN'
        );
      }
    }

    assertValidTransition(order.status, toStatus);

    const data = { status: toStatus };
    if (toStatus === 'DELIVERED') {
      data.completedAt = new Date();
    }
    if (toStatus === 'CANCELLED') {
      data.cancelledAt = new Date();
      // Restock products when cancelling before shipment
      for (const item of order.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stockQuantity: { increment: item.quantity } },
        });
      }
    }

    const updatedOrder = await tx.order.update({
      where: { id: orderId },
      data: {
        ...data,
        statusHistory: {
          create: {
            fromStatus: order.status,
            toStatus,
            changedById: user.id,
            reason: reason || `Status transitioned from ${order.status} to ${toStatus}.`,
          },
        },
      },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    return updatedOrder;
  });

  return formatOrder(updated);
};

module.exports = {
  formatOrder,
  createOrderFromCart,
  listOrders,
  getOrderById,
  updateOrderStatus,
};
