const express = require('express');
const orderController = require('../controllers/order.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const {
  createOrderSchema,
  updateOrderStatusSchema,
  orderIdSchema,
  listOrdersQuerySchema,
} = require('../validators/order.validator');

const router = express.Router();

router.use(authenticate);

router.post('/', validate(createOrderSchema), orderController.createOrder);
router.get('/', validate(listOrdersQuerySchema), orderController.listOrders);
router.get('/:id', validate(orderIdSchema), orderController.getOrder);
router.patch('/:id/status', validate(updateOrderStatusSchema), orderController.updateOrderStatus);

module.exports = router;
