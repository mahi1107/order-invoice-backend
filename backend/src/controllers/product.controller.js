const productService = require('../services/product.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendPaginated } = require('../utils/response');

const listProducts = asyncHandler(async (req, res) => {
  const isAdmin = req.user && ['ADMIN', 'STAFF'].includes(req.user.role);
  const result = await productService.listProducts(req.query, isAdmin);
  return sendPaginated(res, {
    message: 'Products retrieved successfully.',
    ...result,
  });
});

const getProduct = asyncHandler(async (req, res) => {
  const isAdmin = req.user && ['ADMIN', 'STAFF'].includes(req.user.role);
  const product = await productService.getProductById(req.params.id, isAdmin);
  return sendSuccess(res, 200, 'Product details retrieved successfully.', product);
});

const createProduct = asyncHandler(async (req, res) => {
  const product = await productService.createProduct(req.body);
  return sendSuccess(res, 201, 'Product created successfully.', product);
});

const updateProduct = asyncHandler(async (req, res) => {
  const product = await productService.updateProduct(req.params.id, req.body);
  return sendSuccess(res, 200, 'Product updated successfully.', product);
});

const deleteProduct = asyncHandler(async (req, res) => {
  const product = await productService.deleteProduct(req.params.id);
  return sendSuccess(res, 200, 'Product deactivated successfully.', product);
});

module.exports = {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
};
