const express = require('express');
const cartController = require('../controllers/cart.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const {
  addCartItemSchema,
  updateCartItemSchema,
  cartItemIdSchema,
} = require('../validators/cart.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', cartController.getCart);
router.post('/items', validate(addCartItemSchema), cartController.addItem);
router.put('/items/:id', validate(updateCartItemSchema), cartController.updateItem);
router.delete('/items/:id', validate(cartItemIdSchema), cartController.removeItem);

module.exports = router;
