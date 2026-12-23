const orderService = require('../services/order.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendPaginated } = require('../utils/response');

const createOrder = asyncHandler(async (req, res) => {
  const { order, idempotentReplay } = await orderService.createOrderFromCart(req.user, req.body);
  return sendSuccess(
    res,
    idempotentReplay ? 200 : 201,
    idempotentReplay ? 'Existing order returned (idempotent replay).' : 'Order created successfully.',
    order
  );
});

const listOrders = asyncHandler(async (req, res) => {
  const result = await orderService.listOrders(req.user, req.query);
  return sendPaginated(res, {
    message: 'Orders retrieved successfully.',
    ...result,
  });
});

const getOrder = asyncHandler(async (req, res) => {
  const order = await orderService.getOrderById(req.user, req.params.id);
  return sendSuccess(res, 200, 'Order details retrieved successfully.', order);
});

const updateOrderStatus = asyncHandler(async (req, res) => {
  const order = await orderService.updateOrderStatus(req.user, req.params.id, req.body);
  return sendSuccess(res, 200, 'Order status updated successfully.', order);
});

module.exports = {
  createOrder,
  listOrders,
  getOrder,
  updateOrderStatus,
};
