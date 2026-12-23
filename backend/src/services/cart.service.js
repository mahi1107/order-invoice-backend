const prisma = require('../config/prisma');
const config = require('../config/env');
const AppError = require('../utils/AppError');
const { calculateOrderTotals } = require('../utils/gstCalculator');

const ensureCustomerProfile = (user) => {
  if (!user.customer) {
    throw new AppError(
      'A customer profile is required for cart and order operations.',
      403,
      'CUSTOMER_PROFILE_REQUIRED'
    );
  }
  return user.customer;
};

const findOrCreateActiveCart = async (customerId) => {
  let cart = await prisma.cart.findFirst({
    where: { customerId, status: 'ACTIVE' },
    include: {
      items: {
        include: { product: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!cart) {
    cart = await prisma.cart.create({
      data: {
        customerId,
        status: 'ACTIVE',
      },
      include: {
        items: {
          include: { product: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  return cart;
};

const buildCartSummary = (cart, customerStateCode) => {
  const activeItems = cart.items || [];

  const totals = activeItems.length
    ? calculateOrderTotals({
        items: activeItems.map((item) => ({
          cartItemId: item.id,
          productId: item.productId,
          sku: item.product.sku,
          productName: item.product.name,
          hsnCode: item.product.hsnCode,
          unit: item.product.unit,
          unitPrice: item.product.unitPrice.toString(),
          gstRate: item.product.gstRate.toString(),
          quantity: item.quantity,
          stockQuantity: item.product.stockQuantity,
          isActive: item.product.isActive,
        })),
        sellerStateCode: config.seller.stateCode,
        placeOfSupplyCode: customerStateCode || config.seller.stateCode,
      })
    : {
        isIntraState:
          String(config.seller.stateCode).padStart(2, '0') ===
          String(customerStateCode || config.seller.stateCode).padStart(2, '0'),
        items: [],
        subtotal: '0.00',
        totalCgst: '0.00',
        totalSgst: '0.00',
        totalIgst: '0.00',
        totalTax: '0.00',
        roundOff: '0.00',
        totalAmount: '0.00',
      };

  return {
    id: cart.id,
    customerId: cart.customerId,
    status: cart.status,
    itemCount: activeItems.length,
    totalQuantity: activeItems.reduce((sum, i) => sum + i.quantity, 0),
    isIntraState: totals.isIntraState,
    subtotal: totals.subtotal,
    totalCgst: totals.totalCgst,
    totalSgst: totals.totalSgst,
    totalIgst: totals.totalIgst,
    totalTax: totals.totalTax,
    roundOff: totals.roundOff,
    estimatedTotal: totals.totalAmount,
    items: totals.items,
    updatedAt: cart.updatedAt,
  };
};

const getCart = async (user) => {
  const customer = ensureCustomerProfile(user);
  const cart = await findOrCreateActiveCart(customer.id);
  return buildCartSummary(cart, customer.stateCode);
};

const addItemToCart = async (user, { productId, quantity }) => {
  const customer = ensureCustomerProfile(user);
  const product = await prisma.product.findUnique({ where: { id: productId } });

  if (!product || !product.isActive) {
    throw new AppError('Product not found or currently unavailable.', 404, 'PRODUCT_UNAVAILABLE');
  }

  const cart = await findOrCreateActiveCart(customer.id);
  const existingItem = await prisma.cartItem.findUnique({
    where: {
      cartId_productId: {
        cartId: cart.id,
        productId,
      },
    },
  });

  const newQuantity = existingItem ? existingItem.quantity + quantity : quantity;
  if (newQuantity < product.minOrderQty) {
    throw new AppError(
      `Minimum order quantity for '${product.name}' is ${product.minOrderQty} ${product.unit}.`,
      400,
      'BELOW_MIN_ORDER_QTY'
    );
  }
  if (newQuantity > product.stockQuantity) {
    throw new AppError(
      `Insufficient stock for '${product.name}'. Available: ${product.stockQuantity}, requested: ${newQuantity}.`,
      400,
      'INSUFFICIENT_STOCK'
    );
  }

  if (existingItem) {
    await prisma.cartItem.update({
      where: { id: existingItem.id },
      data: { quantity: newQuantity },
    });
  } else {
    await prisma.cartItem.create({
      data: {
        cartId: cart.id,
        productId,
        quantity: newQuantity,
      },
    });
  }

  const updatedCart = await findOrCreateActiveCart(customer.id);
  return buildCartSummary(updatedCart, customer.stateCode);
};

const updateCartItem = async (user, cartItemId, { quantity }) => {
  const customer = ensureCustomerProfile(user);

  const item = await prisma.cartItem.findUnique({
    where: { id: cartItemId },
    include: { cart: true, product: true },
  });

  if (!item || item.cart.customerId !== customer.id || item.cart.status !== 'ACTIVE') {
    throw new AppError('Cart item not found.', 404, 'CART_ITEM_NOT_FOUND');
  }

  if (!item.product.isActive) {
    throw new AppError('Product is no longer available.', 400, 'PRODUCT_UNAVAILABLE');
  }

  if (quantity < item.product.minOrderQty) {
    throw new AppError(
      `Minimum order quantity for '${item.product.name}' is ${item.product.minOrderQty} ${item.product.unit}.`,
      400,
      'BELOW_MIN_ORDER_QTY'
    );
  }

  if (quantity > item.product.stockQuantity) {
    throw new AppError(
      `Insufficient stock for '${item.product.name}'. Available: ${item.product.stockQuantity}.`,
      400,
      'INSUFFICIENT_STOCK'
    );
  }

  await prisma.cartItem.update({
    where: { id: cartItemId },
    data: { quantity },
  });

  const updatedCart = await findOrCreateActiveCart(customer.id);
  return buildCartSummary(updatedCart, customer.stateCode);
};

const removeCartItem = async (user, cartItemId) => {
  const customer = ensureCustomerProfile(user);

  const item = await prisma.cartItem.findUnique({
    where: { id: cartItemId },
    include: { cart: true },
  });

  if (!item || item.cart.customerId !== customer.id || item.cart.status !== 'ACTIVE') {
    throw new AppError('Cart item not found.', 404, 'CART_ITEM_NOT_FOUND');
  }

  await prisma.cartItem.delete({ where: { id: cartItemId } });

  const updatedCart = await findOrCreateActiveCart(customer.id);
  return buildCartSummary(updatedCart, customer.stateCode);
};

module.exports = {
  ensureCustomerProfile,
  getCart,
  addItemToCart,
  updateCartItem,
  removeCartItem,
};
