const bcrypt = require('bcrypt');
const request = require('supertest');
const { createMockPrisma } = require('../helpers/mockPrisma');

const mockPrisma = createMockPrisma();
jest.mock('../../src/config/prisma', () => mockPrisma);

const app = require('../../src/app');

describe('Order & Invoice REST API (Integration via Mocked Prisma)', () => {
  let adminToken;
  let gujaratCustomerToken;
  let mumbaiCustomerToken;
  let product5Pct;
  let product12Pct;

  beforeAll(async () => {
    mockPrisma.__reset();

    // Seed an ADMIN user directly (registration always assigns CUSTOMER role)
    const adminHash = await bcrypt.hash('Admin@12345', 4);
    await mockPrisma.user.create({
      data: {
        name: 'Admin User',
        email: 'admin@taptiweaves.example.com',
        passwordHash: adminHash,
        role: 'ADMIN',
        isActive: true,
      },
    });
  });

  describe('Authentication', () => {
    test('registers an intra-state Gujarat customer successfully', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Meera Shah',
        email: 'meera@surat.example.com',
        password: 'Password@123',
        businessName: 'Narmada Textiles',
        phone: '9876543210',
        addressLine1: 'Ring Road Textile Market',
        city: 'Surat',
        state: 'Gujarat',
        stateCode: '24',
        pincode: '395002',
        gstin: '24AAACN1234F1Z2',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.token).toBeTruthy();
      expect(res.body.data.user.passwordHash).toBeUndefined();
      gujaratCustomerToken = res.body.data.token;
    });

    test('registers an inter-state Mumbai customer successfully', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Vikram Deshmukh',
        email: 'vikram@mumbai.example.com',
        password: 'Password@123',
        businessName: 'Deccan Fabrics',
        phone: '9820012345',
        addressLine1: 'Kalbadevi Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        stateCode: '27',
        pincode: '400002',
        gstin: '27AAACD5678G1Z9',
      });

      expect(res.status).toBe(201);
      mumbaiCustomerToken = res.body.data.token;
    });

    test('logs in admin user successfully', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'admin@taptiweaves.example.com',
        password: 'Admin@12345',
      });

      expect(res.status).toBe(200);
      expect(res.body.data.user.role).toBe('ADMIN');
      adminToken = res.body.data.token;
    });

    test('rejects invalid password with 401', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'meera@surat.example.com',
        password: 'WrongPassword!',
      });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    test('rejects registration when GSTIN prefix mismatches stateCode', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Mismatch Buyer',
        email: 'mismatch@demo.example.com',
        password: 'Password@123',
        stateCode: '24',
        gstin: '27AAACD5678G1Z9',
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    test('blocks unauthenticated access to protected routes', async () => {
      const res = await request(app).get('/api/cart');
      expect(res.status).toBe(401);
    });
  });

  describe('Products', () => {
    test('admin creates products with different GST rates', async () => {
      const p1 = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          sku: 'TW-GEO-001',
          name: 'Surat Viscose Georgette',
          description: 'Soft-drape viscose georgette fabric woven in Surat.',
          category: 'Georgette',
          fabricType: 'Viscose Georgette',
          gsm: 60,
          color: 'Maroon',
          unit: 'METER',
          hsnCode: '5407',
          gstRate: 5,
          unitPrice: 145,
          stockQuantity: 1000,
          minOrderQty: 10,
        });

      expect(p1.status).toBe(201);
      product5Pct = p1.body.data;

      const p2 = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          sku: 'TW-EMB-005',
          name: 'Schiffli Embroidered Rayon',
          description: 'Computerised Surat Schiffli embroidered rayon fabric.',
          category: 'Embroidered',
          fabricType: 'Rayon',
          gsm: 145,
          color: 'Mustard',
          unit: 'METER',
          hsnCode: '5810',
          gstRate: 12,
          unitPrice: 265,
          stockQuantity: 500,
          minOrderQty: 5,
        });

      expect(p2.status).toBe(201);
      product12Pct = p2.body.data;
    });

    test('rejects customer attempting to create a product (RBAC)', async () => {
      const res = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({
          sku: 'UNAUTH-01',
          name: 'Unauthorized Fabric',
          description: 'Should be rejected by role middleware.',
          category: 'Cotton',
          fabricType: 'Cotton',
          color: 'White',
          hsnCode: '5208',
          gstRate: 5,
          unitPrice: 100,
          stockQuantity: 10,
        });

      expect(res.status).toBe(403);
    });

    test('rejects invalid product data via Zod validation', async () => {
      const res = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          sku: 'BAD',
          name: 'Bad GST Slab',
          description: 'Testing invalid GST rate and negative price.',
          category: 'Silk',
          fabricType: 'Silk',
          color: 'Red',
          hsnCode: 'ABC',
          gstRate: 15, // Not a valid GST slab
          unitPrice: -50,
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    test('lists active products publicly with pagination', async () => {
      const res = await request(app).get('/api/products?page=1&limit=10');
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(2);
      expect(res.body.meta.pagination.total).toBe(2);
    });
  });

  describe('Cart', () => {
    let cartItemId;

    test('adds products to Gujarat customer cart and calculates GST totals', async () => {
      const r1 = await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({ productId: product5Pct.id, quantity: 100 }); // 14500 + 5% (362.50+362.50)

      expect(r1.status).toBe(201);

      const r2 = await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({ productId: product12Pct.id, quantity: 10 }); // 2650 + 12% (159+159)

      expect(r2.status).toBe(201);
      expect(r2.body.data.itemCount).toBe(2);
      expect(r2.body.data.isIntraState).toBe(true);
      expect(r2.body.data.subtotal).toBe('17150.00');
      expect(r2.body.data.totalCgst).toBe('521.50');
      expect(r2.body.data.totalSgst).toBe('521.50');
      expect(r2.body.data.totalIgst).toBe('0.00');
      expect(r2.body.data.estimatedTotal).toBe('18193.00');

      cartItemId = r2.body.data.items[1].cartItemId;
    });

    test('updates cart item quantity', async () => {
      const res = await request(app)
        .put(`/api/cart/items/${cartItemId}`)
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({ quantity: 20 }); // 5300 + 12% (318+318) -> subtotal 19800, tax 1361, total 21161

      expect(res.status).toBe(200);
      expect(res.body.data.subtotal).toBe('19800.00');
      expect(res.body.data.totalCgst).toBe('680.50');
      expect(res.body.data.totalSgst).toBe('680.50');
      expect(res.body.data.estimatedTotal).toBe('21161.00');
    });

    test('removes item from cart and re-adds it for checkout', async () => {
      const delRes = await request(app)
        .delete(`/api/cart/items/${cartItemId}`)
        .set('Authorization', `Bearer ${gujaratCustomerToken}`);

      expect(delRes.status).toBe(200);
      expect(delRes.body.data.itemCount).toBe(1);

      const reAdd = await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({ productId: product12Pct.id, quantity: 20 });

      expect(reAdd.status).toBe(201);
    });
  });

  describe('Orders, State Machine, GST Invoices & Refunds', () => {
    let gujaratOrder;
    let gujaratPayment;
    let mumbaiOrder;

    test('converts Gujarat cart into intra-state order with idempotency protection', async () => {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({ idempotencyKey: 'checkout-key-gj-001' });

      expect(res.status).toBe(201);
      gujaratOrder = res.body.data;
      expect(gujaratOrder.isIntraState).toBe(true);
      expect(gujaratOrder.subtotal).toBe('19800.00');
      expect(gujaratOrder.totalCgst).toBe('680.50');
      expect(gujaratOrder.totalSgst).toBe('680.50');
      expect(gujaratOrder.totalIgst).toBe('0.00');
      expect(gujaratOrder.totalAmount).toBe('21161.00');
      expect(gujaratOrder.status).toBe('PENDING');

      // Replaying with same idempotencyKey returns existing order without duplicating
      const replay = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({ idempotencyKey: 'checkout-key-gj-001' });

      expect(replay.status).toBe(200);
      expect(replay.body.data.id).toBe(gujaratOrder.id);
    });

    test('blocks customer from self-recording payments (RBAC) and unpaid manual invoice generation', async () => {
      const custPay = await request(app)
        .post('/api/payments')
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({
          orderId: gujaratOrder.id,
          method: 'NEFT_RTGS',
          amount: 21161,
        });
      expect(custPay.status).toBe(403);

      const unpaidInv = await request(app)
        .post(`/api/invoices/order/${gujaratOrder.id}`)
        .set('Authorization', `Bearer ${gujaratCustomerToken}`);
      expect(unpaidInv.status).toBe(403);
    });

    test('records payment (admin) and automatically generates sequential GST invoice (CGST + SGST)', async () => {
      const payRes = await request(app)
        .post('/api/payments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          orderId: gujaratOrder.id,
          method: 'NEFT_RTGS',
          amount: 21161,
        });

      expect(payRes.status).toBe(201);
      gujaratPayment = payRes.body.data.payment;
      const invoice = payRes.body.data.invoice;

      expect(payRes.body.data.orderPaymentStatus).toBe('PAID');
      expect(invoice).toBeTruthy();
      expect(invoice.invoiceNumber).toMatch(/^TW\/\d{2}-\d{2}\/0001$/);
      expect(invoice.isIntraState).toBe(true);
      expect(invoice.cgstAmount).toBe('680.50');
      expect(invoice.sgstAmount).toBe('680.50');
      expect(invoice.igstAmount).toBe('0.00');
      expect(invoice.totalAmount).toBe('21161.00');
      expect(invoice.sellerGstin).toBe('24AABCT1234F1Z5');
      expect(invoice.customerGstin).toBe('24AAACN1234F1Z2');
      expect(invoice.lineItemsSnapshot.length).toBe(2);
    });

    test('creates inter-state Mumbai order and generates sequential IGST invoice (0002)', async () => {
      await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${mumbaiCustomerToken}`)
        .send({ productId: product12Pct.id, quantity: 10 }); // 2650 + 12% IGST (318) = 2968

      const orderRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${mumbaiCustomerToken}`)
        .send({});

      expect(orderRes.status).toBe(201);
      mumbaiOrder = orderRes.body.data;
      expect(mumbaiOrder.isIntraState).toBe(false);
      expect(mumbaiOrder.totalCgst).toBe('0.00');
      expect(mumbaiOrder.totalSgst).toBe('0.00');
      expect(mumbaiOrder.totalIgst).toBe('318.00');
      expect(mumbaiOrder.totalAmount).toBe('2968.00');

      const payRes = await request(app)
        .post('/api/payments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          orderId: mumbaiOrder.id,
          method: 'UPI',
          amount: 2968,
        });

      expect(payRes.status).toBe(201);
      expect(payRes.body.data.invoice.invoiceNumber).toMatch(/^TW\/\d{2}-\d{2}\/0002$/);
      expect(payRes.body.data.invoice.igstAmount).toBe('318.00');
      expect(payRes.body.data.invoice.cgstAmount).toBe('0.00');
      expect(payRes.body.data.invoice.sgstAmount).toBe('0.00');
    });

    test('validates order state machine transitions and rejects invalid/completed edits', async () => {
      // Reject invalid skip PENDING -> SHIPPED
      const invalid = await request(app)
        .patch(`/api/orders/${gujaratOrder.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'SHIPPED' });

      expect(invalid.status).toBe(400);
      expect(invalid.body.error.code).toBe('INVALID_ORDER_TRANSITION');

      // Walk valid lifecycle: CONFIRMED -> PROCESSING -> SHIPPED -> DELIVERED
      for (const nextStatus of ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED']) {
        const res = await request(app)
          .patch(`/api/orders/${gujaratOrder.id}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: nextStatus });

        expect(res.status).toBe(200);
        expect(res.body.data.status).toBe(nextStatus);
      }

      // Reject modification of completed DELIVERED order
      const afterDelivered = await request(app)
        .patch(`/api/orders/${gujaratOrder.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'CANCELLED' });

      expect(afterDelivered.status).toBe(409);
      expect(afterDelivered.body.error.code).toBe('ORDER_IMMUTABLE');
    });

    test('supports partial refund, rejects excessive refund, and prevents duplicate refund', async () => {
      // Partial refund ₹5,000 against ₹21,161 payment
      const r1 = await request(app)
        .post('/api/refunds')
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({
          orderId: gujaratOrder.id,
          paymentId: gujaratPayment.id,
          type: 'PARTIAL',
          amount: 5000,
          reason: 'Minor shade variation on 2 rolls.',
        });

      expect(r1.status).toBe(201);
      expect(r1.body.data.amount).toBe('5000.00');
      const refundId = r1.body.data.id;

      // Admin approves and processes partial refund
      const approve = await request(app)
        .patch(`/api/refunds/${refundId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'APPROVED', adminNotes: 'Verified by QC team.' });
      expect(approve.status).toBe(200);

      const process = await request(app)
        .patch(`/api/refunds/${refundId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'PROCESSED', adminNotes: 'NEFT credit issued.' });
      expect(process.status).toBe(200);

      // Excessive refund (> remaining ₹16,161) rejected
      const excessive = await request(app)
        .post('/api/refunds')
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({
          orderId: gujaratOrder.id,
          paymentId: gujaratPayment.id,
          type: 'PARTIAL',
          amount: 17000,
          reason: 'Attempting excessive refund.',
        });

      expect(excessive.status).toBe(400);
      expect(excessive.body.error.code).toBe('REFUND_EXCEEDS_PAYMENT');

      // Full refund after partial refund rejected
      const fullAfterPartial = await request(app)
        .post('/api/refunds')
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({
          orderId: gujaratOrder.id,
          paymentId: gujaratPayment.id,
          type: 'FULL',
          reason: 'Should fail because partial refund already exists.',
        });

      expect(fullAfterPartial.status).toBe(400);

      // Refund remaining ₹16,161
      const rest = await request(app)
        .post('/api/refunds')
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({
          orderId: gujaratOrder.id,
          paymentId: gujaratPayment.id,
          type: 'PARTIAL',
          amount: 16161,
          reason: 'Returning remaining rolls.',
        });

      expect(rest.status).toBe(201);

      // Duplicate refund when remaining refundable balance is 0 -> rejected with 409
      const dup = await request(app)
        .post('/api/refunds')
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({
          orderId: gujaratOrder.id,
          paymentId: gujaratPayment.id,
          type: 'PARTIAL',
          amount: 100,
          reason: 'Duplicate refund attempt.',
        });

      expect(dup.status).toBe(409);
      expect(dup.body.error.code).toBe('DUPLICATE_REFUND');
    });

    test('supports full refund workflow on Mumbai payment', async () => {
      const mumbaiOrderFull = await request(app)
        .get(`/api/orders/${mumbaiOrder.id}`)
        .set('Authorization', `Bearer ${mumbaiCustomerToken}`);

      const paymentId = mumbaiOrderFull.body.data.payments[0].id;

      const fullRefund = await request(app)
        .post('/api/refunds')
        .set('Authorization', `Bearer ${mumbaiCustomerToken}`)
        .send({
          orderId: mumbaiOrder.id,
          paymentId,
          type: 'FULL',
          reason: 'Customer cancelled prior to dispatch.',
          idempotencyKey: 'refund-mumbai-key-001',
        });

      expect(fullRefund.status).toBe(201);
      expect(fullRefund.body.data.amount).toBe('2968.00');

      // Cross-customer replay with same idempotencyKey must be blocked (no data leak)
      const crossReplay = await request(app)
        .post('/api/refunds')
        .set('Authorization', `Bearer ${gujaratCustomerToken}`)
        .send({
          orderId: mumbaiOrder.id,
          paymentId,
          type: 'FULL',
          reason: 'Attempted cross-account idempotency replay.',
          idempotencyKey: 'refund-mumbai-key-001',
        });

      expect(crossReplay.status).toBe(409);
      expect(crossReplay.body.error.code).toBe('IDEMPOTENCY_CONFLICT');

      const dupFull = await request(app)
        .post('/api/refunds')
        .set('Authorization', `Bearer ${mumbaiCustomerToken}`)
        .send({
          orderId: mumbaiOrder.id,
          paymentId,
          type: 'FULL',
          reason: 'Duplicate full refund request.',
        });

      expect(dupFull.status).toBe(409);
      expect(dupFull.body.error.code).toBe('DUPLICATE_REFUND');
    });

    test('restores product stock when customer cancels a PENDING order', async () => {
      const beforeProd = await request(app).get(`/api/products/${product5Pct.id}`);
      const stockBefore = beforeProd.body.data.stockQuantity;

      await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${mumbaiCustomerToken}`)
        .send({ productId: product5Pct.id, quantity: 25 });

      const ordRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${mumbaiCustomerToken}`)
        .send({});
      expect(ordRes.status).toBe(201);

      const afterOrderProd = await request(app).get(`/api/products/${product5Pct.id}`);
      expect(afterOrderProd.body.data.stockQuantity).toBe(stockBefore - 25);

      const cancelRes = await request(app)
        .patch(`/api/orders/${ordRes.body.data.id}/status`)
        .set('Authorization', `Bearer ${mumbaiCustomerToken}`)
        .send({ status: 'CANCELLED', reason: 'Ordered wrong shade.' });
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.data.status).toBe('CANCELLED');
      expect(cancelRes.body.data.statusHistory.length).toBe(2);

      const afterCancelProd = await request(app).get(`/api/products/${product5Pct.id}`);
      expect(afterCancelProd.body.data.stockQuantity).toBe(stockBefore);
    });
  });
});
