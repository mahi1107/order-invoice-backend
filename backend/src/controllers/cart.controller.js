const cartService = require('../services/cart.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

const getCart = asyncHandler(async (req, res) => {
  const cart = await cartService.getCart(req.user);
  return sendSuccess(res, 200, 'Cart retrieved successfully.', cart);
});

const addItem = asyncHandler(async (req, res) => {
  const cart = await cartService.addItemToCart(req.user, req.body);
  return sendSuccess(res, 201, 'Item added to cart successfully.', cart);
});

const updateItem = asyncHandler(async (req, res) => {
  const cart = await cartService.updateCartItem(req.user, req.params.id, req.body);
  return sendSuccess(res, 200, 'Cart item updated successfully.', cart);
});

const removeItem = asyncHandler(async (req, res) => {
  const cart = await cartService.removeCartItem(req.user, req.params.id);
  return sendSuccess(res, 200, 'Cart item removed successfully.', cart);
});

module.exports = { getCart, addItem, updateItem, removeItem };
