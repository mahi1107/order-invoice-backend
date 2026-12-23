const express = require('express');
const productController = require('../controllers/product.controller');
const validate = require('../middleware/validate');
const { authenticate, optionalAuthenticate, authorize } = require('../middleware/auth');
const {
  createProductSchema,
  updateProductSchema,
  listProductsQuerySchema,
  productIdSchema,
} = require('../validators/product.validator');

const router = express.Router();

// Public read endpoints (used by Next.js SSR/SEO catalog pages)
router.get('/', optionalAuthenticate, validate(listProductsQuerySchema), productController.listProducts);
router.get('/:id', optionalAuthenticate, validate(productIdSchema), productController.getProduct);

// Admin/Staff protected write endpoints
router.post(
  '/',
  authenticate,
  authorize('ADMIN', 'STAFF'),
  validate(createProductSchema),
  productController.createProduct
);
router.put(
  '/:id',
  authenticate,
  authorize('ADMIN', 'STAFF'),
  validate(updateProductSchema),
  productController.updateProduct
);
router.delete(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  validate(productIdSchema),
  productController.deleteProduct
);

module.exports = router;
