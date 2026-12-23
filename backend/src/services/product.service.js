const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');

const formatProduct = (p) => ({
  ...p,
  gstRate: p.gstRate !== undefined && p.gstRate !== null ? Number(p.gstRate).toFixed(2) : null,
  unitPrice: p.unitPrice !== undefined && p.unitPrice !== null ? Number(p.unitPrice).toFixed(2) : null,
});

const listProducts = async ({ page = 1, limit = 20, search, category, hsnCode, includeInactive = false }, isAdmin = false) => {
  const where = {};

  if (!isAdmin || !includeInactive) {
    where.isActive = true;
  }
  if (category) {
    where.category = { equals: category, mode: 'insensitive' };
  }
  if (hsnCode) {
    where.hsnCode = hsnCode;
  }
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { sku: { contains: search, mode: 'insensitive' } },
      { fabricType: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
    ];
  }

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.product.count({ where }),
  ]);

  return {
    items: items.map(formatProduct),
    total,
    page,
    limit,
  };
};

const getProductById = async (id, isAdmin = false) => {
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product || (!product.isActive && !isAdmin)) {
    throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
  }
  return formatProduct(product);
};

const createProduct = async (data) => {
  const existing = await prisma.product.findUnique({ where: { sku: data.sku } });
  if (existing) {
    throw new AppError(`Product with SKU '${data.sku}' already exists.`, 409, 'DUPLICATE_SKU');
  }

  const created = await prisma.product.create({
    data: {
      ...data,
      gstRate: Number(data.gstRate).toFixed(2),
      unitPrice: Number(data.unitPrice).toFixed(2),
    },
  });

  return formatProduct(created);
};

const updateProduct = async (id, data) => {
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
  }

  if (data.sku && data.sku !== existing.sku) {
    const skuConflict = await prisma.product.findUnique({ where: { sku: data.sku } });
    if (skuConflict) {
      throw new AppError(`Product with SKU '${data.sku}' already exists.`, 409, 'DUPLICATE_SKU');
    }
  }

  const updateData = { ...data };
  if (updateData.gstRate !== undefined) {
    updateData.gstRate = Number(updateData.gstRate).toFixed(2);
  }
  if (updateData.unitPrice !== undefined) {
    updateData.unitPrice = Number(updateData.unitPrice).toFixed(2);
  }

  const updated = await prisma.product.update({
    where: { id },
    data: updateData,
  });

  return formatProduct(updated);
};

const deleteProduct = async (id) => {
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
  }

  // Soft delete to preserve historical order & invoice foreign keys
  const archived = await prisma.product.update({
    where: { id },
    data: { isActive: false },
  });

  return formatProduct(archived);
};

module.exports = {
  formatProduct,
  listProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};
