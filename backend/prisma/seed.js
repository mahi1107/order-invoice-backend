/* eslint-disable no-console */
require('dotenv').config();
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const {
  calculateOrderTotals,
  getIndianFinancialYear,
  formatInvoiceNumber,
} = require('../src/utils/gstCalculator');

const prisma = new PrismaClient();

const DEMO_PRODUCTS = [
  {
    sku: 'TW-GEO-001',
    name: 'Surat Pure Viscose Georgette (Dyed)',
    description: 'Soft-drape 60-gram viscose georgette woven in Surat, ideal for sarees, anarkalis, and festive dupattas.',
    category: 'Georgette',
    fabricType: 'Viscose Georgette',
    gsm: 60,
    color: 'Maroon',
    unit: 'METER',
    hsnCode: '5407',
    gstRate: '5.00',
    unitPrice: '145.00',
    stockQuantity: 2500,
    minOrderQty: 20,
  },
  {
    sku: 'TW-COT-002',
    name: 'Combed Cotton Poplin Shirting',
    description: 'Breathable 100% combed cotton poplin fabric suitable for formal and casual menswear shirts.',
    category: 'Cotton',
    fabricType: 'Cotton Poplin',
    gsm: 130,
    color: 'Ivory White',
    unit: 'METER',
    hsnCode: '5208',
    gstRate: '5.00',
    unitPrice: '180.00',
    stockQuantity: 3200,
    minOrderQty: 25,
  },
  {
    sku: 'TW-SAR-003',
    name: 'Banarasi Zari Brocade Silk Saree',
    description: 'Hand-finished jacquard silk-blend saree featuring woven antique zari floral motifs and matching blouse piece.',
    category: 'Sarees',
    fabricType: 'Silk Blend',
    gsm: 110,
    color: 'Royal Blue',
    unit: 'PIECE',
    hsnCode: '5007',
    gstRate: '5.00',
    unitPrice: '1850.00',
    stockQuantity: 450,
    minOrderQty: 5,
  },
  {
    sku: 'TW-CHF-004',
    name: 'Micro Poly Chiffon Printed Roll',
    description: 'Lightweight digital-printed polyester chiffon fabric engineered for high colorfastness and flowy garments.',
    category: 'Chiffon',
    fabricType: 'Polyester Chiffon',
    gsm: 55,
    color: 'Emerald Floral',
    unit: 'METER',
    hsnCode: '5407',
    gstRate: '5.00',
    unitPrice: '92.50',
    stockQuantity: 4000,
    minOrderQty: 50,
  },
  {
    sku: 'TW-EMB-005',
    name: 'Schiffli Embroidered Rayon Dress Material',
    description: 'Computerised Surat Schiffli eyelet embroidery on 14kg rayon base for kurtis and summer dresses.',
    category: 'Embroidered',
    fabricType: 'Embroidered Rayon',
    gsm: 145,
    color: 'Mustard Gold',
    unit: 'METER',
    hsnCode: '5810',
    gstRate: '12.00',
    unitPrice: '265.00',
    stockQuantity: 1200,
    minOrderQty: 15,
  },
  {
    sku: 'TW-LIN-006',
    name: 'Pure Linen Slub Suiting Fabric',
    description: 'Textured linen slub weave with natural luster for premium blazers, trousers, and ethnic kurtas.',
    category: 'Linen',
    fabricType: 'Linen',
    gsm: 190,
    color: 'Natural Beige',
    unit: 'METER',
    hsnCode: '5309',
    gstRate: '12.00',
    unitPrice: '420.00',
    stockQuantity: 850,
    minOrderQty: 10,
  },
  {
    sku: 'TW-DEN-007',
    name: 'Indigo Stretch Cotton Denim Twill',
    description: 'Heavyweight 11oz cotton-elastane ring-spun denim roll tailored for jeans and utility jackets.',
    category: 'Denim',
    fabricType: 'Denim Twill',
    gsm: 340,
    color: 'Deep Indigo',
    unit: 'METER',
    hsnCode: '5209',
    gstRate: '12.00',
    unitPrice: '310.00',
    stockQuantity: 1800,
    minOrderQty: 30,
  },
  {
    sku: 'TW-TEC-008',
    name: 'PU Coated Waterproof Canvas Fabric',
    description: 'Industrial-grade polyurethane coated technical textile for luggage, upholstery, and outdoor covers.',
    category: 'Technical',
    fabricType: 'Coated Canvas',
    gsm: 410,
    color: 'Charcoal Grey',
    unit: 'METER',
    hsnCode: '5903',
    gstRate: '18.00',
    unitPrice: '490.00',
    stockQuantity: 600,
    minOrderQty: 10,
  },
  {
    sku: 'TW-KRT-009',
    name: 'Stitched Rayon Kurti 3-Piece Set (Wholesale Pack)',
    description: 'Ready-made straight kurti paired with palazzo and printed dupatta. Priced above ₹1,000 per piece.',
    category: 'Apparel',
    fabricType: 'Rayon Blend',
    gsm: 150,
    color: 'Wine',
    unit: 'SET',
    hsnCode: '6204',
    gstRate: '12.00',
    unitPrice: '1250.00',
    stockQuantity: 300,
    minOrderQty: 4,
  },
  {
    sku: 'TW-YRN-010',
    name: 'Textured Polyester Filament Yarn Cone',
    description: 'High-tenacity DTY polyester filament yarn supplied on 5kg industrial cones for powerloom units.',
    category: 'Yarn',
    fabricType: 'Polyester Yarn',
    gsm: null,
    color: 'Raw White',
    unit: 'KG',
    hsnCode: '5402',
    gstRate: '12.00',
    unitPrice: '138.00',
    stockQuantity: 5000,
    minOrderQty: 25,
  },
];

async function main() {
  console.log('Seeding Tapti Weave Textiles database...');

  const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS, 10) || 10;
  const adminPasswordHash = await bcrypt.hash('Admin@12345', saltRounds);
  const customerPasswordHash = await bcrypt.hash('Customer@12345', saltRounds);

  // 1. Admin user
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@taptiweaves.example.com' },
    update: {},
    create: {
      name: 'Rajesh Patel (Demo Admin)',
      email: 'admin@taptiweaves.example.com',
      passwordHash: adminPasswordHash,
      role: 'ADMIN',
      isActive: true,
    },
  });

  // 2. Intra-state customer (Surat, Gujarat — State Code 24)
  const gujaratUser = await prisma.user.upsert({
    where: { email: 'buyer.gujarat@demo.example.com' },
    update: {},
    create: {
      name: 'Meera Shah',
      email: 'buyer.gujarat@demo.example.com',
      passwordHash: customerPasswordHash,
      role: 'CUSTOMER',
      isActive: true,
      customer: {
        create: {
          businessName: 'Narmada Apparel House (Demo)',
          contactName: 'Meera Shah',
          email: 'buyer.gujarat@demo.example.com',
          phone: '+91-9876543210',
          addressLine1: 'Shop 18, Ring Road Textile Market',
          addressLine2: 'Near Sahara Darwaja',
          city: 'Surat',
          state: 'Gujarat',
          stateCode: '24',
          pincode: '395002',
          gstin: '24AAACN1234F1Z2',
        },
      },
    },
    include: { customer: true },
  });

  // 3. Inter-state customer (Mumbai, Maharashtra — State Code 27)
  await prisma.user.upsert({
    where: { email: 'buyer.mumbai@demo.example.com' },
    update: {},
    create: {
      name: 'Vikram Deshmukh',
      email: 'buyer.mumbai@demo.example.com',
      passwordHash: customerPasswordHash,
      role: 'CUSTOMER',
      isActive: true,
      customer: {
        create: {
          businessName: 'Deccan Ethnic Creations (Demo)',
          contactName: 'Vikram Deshmukh',
          email: 'buyer.mumbai@demo.example.com',
          phone: '+91-9820012345',
          addressLine1: 'Unit 204, Kalbadevi Wholesale Complex',
          addressLine2: 'Marine Lines East',
          city: 'Mumbai',
          state: 'Maharashtra',
          stateCode: '27',
          pincode: '400002',
          gstin: '27AAACD5678G1Z9',
        },
      },
    },
  });

  // 4. Seed 10 realistic textile products
  const products = [];
  for (const prod of DEMO_PRODUCTS) {
    const saved = await prisma.product.upsert({
      where: { sku: prod.sku },
      update: {},
      create: prod,
    });
    products.push(saved);
  }

  // 5. Sample active cart for Gujarat customer
  const existingCart = await prisma.cart.findFirst({
    where: { customerId: gujaratUser.customer.id, status: 'ACTIVE' },
  });

  if (!existingCart) {
    await prisma.cart.create({
      data: {
        customerId: gujaratUser.customer.id,
        status: 'ACTIVE',
        items: {
          create: [
            { productId: products[1].id, quantity: 40 },
            { productId: products[5].id, quantity: 15 },
          ],
        },
      },
    });
  }

  // 6. Sample completed/paid order + payment + GST invoice
  const sampleOrderNumber = 'ORD-DEMO-0001';
  const existingOrder = await prisma.order.findUnique({
    where: { orderNumber: sampleOrderNumber },
  });

  if (!existingOrder) {
    const sellerStateCode = process.env.SELLER_STATE_CODE || '24';
    const orderItemsInput = [
      {
        productId: products[0].id,
        productName: products[0].name,
        sku: products[0].sku,
        hsnCode: products[0].hsnCode,
        unit: products[0].unit,
        quantity: 100,
        unitPrice: products[0].unitPrice.toString(),
        gstRate: products[0].gstRate.toString(),
      },
      {
        productId: products[4].id,
        productName: products[4].name,
        sku: products[4].sku,
        hsnCode: products[4].hsnCode,
        unit: products[4].unit,
        quantity: 20,
        unitPrice: products[4].unitPrice.toString(),
        gstRate: products[4].gstRate.toString(),
      },
    ];

    const totals = calculateOrderTotals({
      items: orderItemsInput,
      sellerStateCode,
      placeOfSupplyCode: gujaratUser.customer.stateCode,
    });

    const shippingAddress = {
      addressLine1: gujaratUser.customer.addressLine1,
      addressLine2: gujaratUser.customer.addressLine2,
      city: gujaratUser.customer.city,
      state: gujaratUser.customer.state,
      stateCode: gujaratUser.customer.stateCode,
      pincode: gujaratUser.customer.pincode,
    };

    const order = await prisma.order.create({
      data: {
        orderNumber: sampleOrderNumber,
        customerId: gujaratUser.customer.id,
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        placeOfSupply: gujaratUser.customer.state,
        placeOfSupplyCode: gujaratUser.customer.stateCode,
        isIntraState: totals.isIntraState,
        subtotal: totals.subtotal,
        totalCgst: totals.totalCgst,
        totalSgst: totals.totalSgst,
        totalIgst: totals.totalIgst,
        totalTax: totals.totalTax,
        roundOff: totals.roundOff,
        totalAmount: totals.totalAmount,
        shippingAddress,
        notes: 'Seeded intra-state wholesale demo order.',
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
          create: [
            {
              fromStatus: null,
              toStatus: 'PENDING',
              changedById: gujaratUser.id,
              reason: 'Seeded demo order created.',
            },
            {
              fromStatus: 'PENDING',
              toStatus: 'CONFIRMED',
              changedById: adminUser.id,
              reason: 'Payment confirmed via NEFT.',
            },
          ],
        },
      },
    });

    await prisma.payment.create({
      data: {
        orderId: order.id,
        paymentReference: 'PAY-DEMO-NEFT-0001',
        method: 'NEFT_RTGS',
        status: 'PAID',
        amount: totals.totalAmount,
        currency: 'INR',
        paidAt: new Date(),
        metadata: { bank: 'Demo Commercial Bank', utr: 'UTR000123456789' },
      },
    });

    const fy = getIndianFinancialYear(new Date());
    const seq = await prisma.invoiceSequence.upsert({
      where: { financialYear: fy },
      create: { financialYear: fy, lastNumber: 1 },
      update: { lastNumber: { increment: 1 } },
    });

    const invoiceNumber = formatInvoiceNumber(process.env.INVOICE_PREFIX || 'TW', fy, seq.lastNumber);

    await prisma.invoice.create({
      data: {
        invoiceNumber,
        orderId: order.id,
        customerId: gujaratUser.customer.id,
        invoiceDate: new Date(),
        financialYear: fy,
        sellerName: process.env.SELLER_NAME || 'Tapti Weave Textiles Pvt. Ltd.',
        sellerAddress:
          process.env.SELLER_ADDRESS ||
          'Plot No. 42, GIDC Apparel & Textile Park, Sachin, Surat, Gujarat - 394230',
        sellerState: process.env.SELLER_STATE || 'Gujarat',
        sellerStateCode,
        sellerGstin: process.env.SELLER_GSTIN || '24AABCT1234F1Z5',
        customerName: gujaratUser.customer.contactName,
        customerBusinessName: gujaratUser.customer.businessName,
        customerAddress: `${shippingAddress.addressLine1}, ${shippingAddress.addressLine2}, ${shippingAddress.city}, ${shippingAddress.state} - ${shippingAddress.pincode}`,
        customerState: gujaratUser.customer.state,
        customerStateCode: gujaratUser.customer.stateCode,
        customerGstin: gujaratUser.customer.gstin,
        placeOfSupply: order.placeOfSupply,
        placeOfSupplyCode: order.placeOfSupplyCode,
        isIntraState: order.isIntraState,
        subtotal: totals.subtotal,
        cgstAmount: totals.totalCgst,
        sgstAmount: totals.totalSgst,
        igstAmount: totals.totalIgst,
        totalTax: totals.totalTax,
        roundOff: totals.roundOff,
        totalAmount: totals.totalAmount,
        status: 'ISSUED',
        lineItemsSnapshot: totals.items,
      },
    });

    console.log(`Created sample order ${sampleOrderNumber} and GST invoice ${invoiceNumber}.`);
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
