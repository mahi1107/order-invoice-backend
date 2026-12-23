const crypto = require('crypto');

/**
 * Lightweight in-memory Prisma Client double for running Jest + Supertest
 * integration tests when PostgreSQL is not installed locally.
 *
 * Mirrors Prisma API semantics used across services (CRUD, unique keys,
 * nested creates, atomic numeric increment/decrement, relations, and $transaction).
 */
function createMockPrisma() {
  const tables = {
    user: [],
    customer: [],
    product: [],
    cart: [],
    cartItem: [],
    order: [],
    orderItem: [],
    payment: [],
    invoice: [],
    refund: [],
    orderStatusHistory: [],
    invoiceSequence: [],
  };

  const reset = () => {
    Object.keys(tables).forEach((k) => {
      tables[k] = [];
    });
  };

  const clone = (obj) => (obj === null || obj === undefined ? obj : JSON.parse(JSON.stringify(obj)));

  const matchValue = (actual, cond) => {
    if (cond === undefined) return true;
    if (cond === null || typeof cond !== 'object' || cond instanceof Date) {
      return actual === cond;
    }
    if ('equals' in cond) {
      if (cond.mode === 'insensitive') {
        return String(actual || '').toLowerCase() === String(cond.equals || '').toLowerCase();
      }
      return actual === cond.equals;
    }
    if ('contains' in cond) {
      const a = cond.mode === 'insensitive' ? String(actual || '').toLowerCase() : String(actual || '');
      const b = cond.mode === 'insensitive' ? String(cond.contains || '').toLowerCase() : String(cond.contains || '');
      return a.includes(b);
    }
    if ('in' in cond) {
      return cond.in.includes(actual);
    }
    if ('gte' in cond) {
      return Number(actual) >= Number(cond.gte);
    }
    // Nested relation filter
    if (actual && typeof actual === 'object') {
      return matchWhere(actual, cond);
    }
    return false;
  };

  const attachRelations = (tableName, record, include, select) => {
    if (!record) return null;
    const base = { ...record };

    if (tableName === 'user') {
      if (include?.customer || select?.customer) {
        const cust = tables.customer.find((c) => c.userId === record.id) || null;
        base.customer = cust ? pickFields(cust, select?.customer?.select) : null;
      }
    } else if (tableName === 'customer') {
      if (include?.user) {
        base.user = tables.user.find((u) => u.id === record.userId) || null;
      }
    } else if (tableName === 'cart') {
      if (include?.items) {
        base.items = tables.cartItem
          .filter((ci) => ci.cartId === record.id)
          .map((ci) => attachRelations('cartItem', ci, include.items.include));
      }
    } else if (tableName === 'cartItem') {
      if (include?.cart) {
        base.cart = tables.cart.find((c) => c.id === record.cartId) || null;
      }
      if (include?.product) {
        base.product = tables.product.find((p) => p.id === record.productId) || null;
      }
    } else if (tableName === 'order') {
      if (include?.items) {
        base.items = tables.orderItem.filter((i) => i.orderId === record.id);
      }
      if (include?.customer) {
        const cust = tables.customer.find((c) => c.id === record.customerId) || null;
        base.customer = cust ? pickFields(cust, include.customer.select) : null;
      }
      if (include?.payments) {
        base.payments = tables.payment.filter((p) => p.orderId === record.id);
      }
      if (include?.invoice) {
        const inv = tables.invoice.find((i) => i.orderId === record.id) || null;
        base.invoice = inv ? pickFields(inv, include.invoice.select) : null;
      }
      if (include?.refunds) {
        base.refunds = tables.refund.filter((r) => r.orderId === record.id);
      }
      if (include?.statusHistory) {
        base.statusHistory = tables.orderStatusHistory.filter((h) => h.orderId === record.id);
      }
    } else if (tableName === 'payment') {
      if (include?.order) {
        base.order = tables.order.find((o) => o.id === record.orderId) || null;
      }
      if (include?.refunds) {
        base.refunds = tables.refund.filter((r) => r.paymentId === record.id);
      }
    } else if (tableName === 'invoice') {
      if (include?.order) {
        const ord = tables.order.find((o) => o.id === record.orderId) || null;
        base.order = ord ? pickFields(ord, include.order.select) : null;
      }
    } else if (tableName === 'refund') {
      if (include?.order) {
        const ord = tables.order.find((o) => o.id === record.orderId) || null;
        if (ord) {
          base.order = include.order.include
            ? attachRelations('order', ord, include.order.include)
            : pickFields(ord, include.order.select);
        } else {
          base.order = null;
        }
      }
      if (include?.payment) {
        const pay = tables.payment.find((p) => p.id === record.paymentId) || null;
        if (pay) {
          base.payment = include.payment.include
            ? attachRelations('payment', pay, include.payment.include)
            : pickFields(pay, include.payment.select);
        } else {
          base.payment = null;
        }
      }
      if (include?.requestedBy) {
        const u = tables.user.find((x) => x.id === record.requestedById) || null;
        base.requestedBy = u ? pickFields(u, include.requestedBy.select) : null;
      }
      if (include?.processedBy) {
        const u = tables.user.find((x) => x.id === record.processedById) || null;
        base.processedBy = u ? pickFields(u, include.processedBy.select) : null;
      }
    }

    if (select) {
      return pickFields(base, select);
    }
    return clone(base);
  };

  const pickFields = (obj, select) => {
    if (!select) return clone(obj);
    const out = {};
    Object.keys(select).forEach((key) => {
      if (select[key]) {
        out[key] = obj[key];
      }
    });
    return clone(out);
  };

  const matchWhere = (row, where = {}, tableName) => {
    if (!where) return true;
    return Object.entries(where).every(([key, cond]) => {
      if (key === 'OR') {
        return cond.some((sub) => matchWhere(row, sub, tableName));
      }
      if (key === 'cartId_productId') {
        return row.cartId === cond.cartId && row.productId === cond.productId;
      }
      if (key === 'order' && tableName === 'refund') {
        const ord = tables.order.find((o) => o.id === row.orderId);
        return ord && matchWhere(ord, cond, 'order');
      }
      return matchValue(row[key], cond);
    });
  };

  const TABLE_DEFAULTS = {
    user: { role: 'CUSTOMER', isActive: true },
    product: { unit: 'METER', stockQuantity: 0, minOrderQty: 1, isActive: true },
    cart: { status: 'ACTIVE' },
    order: { status: 'PENDING', paymentStatus: 'PENDING', roundOff: '0.00' },
    payment: { status: 'PENDING', currency: 'INR' },
    invoice: { status: 'ISSUED', roundOff: '0.00' },
    refund: { status: 'PENDING' },
    invoiceSequence: { lastNumber: 0 },
  };

  const makeModel = (tableName, pk = 'id') => ({
    findUnique: async ({ where, include, select }) => {
      const found = tables[tableName].find((row) => matchWhere(row, where, tableName));
      return found ? attachRelations(tableName, found, include, select) : null;
    },
    findFirst: async ({ where, include, select }) => {
      const found = tables[tableName].find((row) => matchWhere(row, where, tableName));
      return found ? attachRelations(tableName, found, include, select) : null;
    },
    findMany: async ({ where, include, select, skip = 0, take, orderBy } = {}) => {
      let rows = tables[tableName].filter((row) => matchWhere(row, where, tableName));
      if (orderBy) {
        const [field, dir] = Object.entries(orderBy)[0];
        rows = [...rows].sort((a, b) => {
          const av = a[field];
          const bv = b[field];
          if (av < bv) return dir === 'desc' ? 1 : -1;
          if (av > bv) return dir === 'desc' ? -1 : 1;
          return 0;
        });
      }
      rows = rows.slice(skip, take !== undefined ? skip + take : undefined);
      return rows.map((r) => attachRelations(tableName, r, include, select));
    },
    count: async ({ where } = {}) =>
      tables[tableName].filter((row) => matchWhere(row, where, tableName)).length,
    create: async ({ data, include, select }) => {
      const now = new Date().toISOString();
      const record = {
        ...(pk === 'id' ? { id: data.id || crypto.randomUUID() } : {}),
        ...(TABLE_DEFAULTS[tableName] || {}),
        createdAt: data.createdAt || now,
        updatedAt: data.updatedAt || now,
      };
      const nested = {};

      Object.entries(data).forEach(([k, v]) => {
        if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && 'create' in v) {
          nested[k] = v.create;
        } else {
          record[k] = v instanceof Date ? v.toISOString() : v;
        }
      });

      tables[tableName].push(record);

      // Handle nested creates used in order/cart/user
      if (tableName === 'order') {
        if (Array.isArray(nested.items)) {
          nested.items.forEach((item) => {
            tables.orderItem.push({
              id: crypto.randomUUID(),
              orderId: record.id,
              ...item,
              createdAt: now,
              updatedAt: now,
            });
          });
        }
        if (nested.statusHistory) {
          const histList = Array.isArray(nested.statusHistory)
            ? nested.statusHistory
            : [nested.statusHistory];
          histList.forEach((h) => {
            tables.orderStatusHistory.push({
              id: crypto.randomUUID(),
              orderId: record.id,
              ...h,
              createdAt: now,
            });
          });
        }
      }

      return attachRelations(tableName, record, include, select);
    },
    update: async ({ where, data, include, select }) => {
      const row = tables[tableName].find((r) => matchWhere(r, where, tableName));
      if (!row) {
        const err = new Error(`Record not found in ${tableName}`);
        err.code = 'P2025';
        throw err;
      }

      const now = new Date().toISOString();
      Object.entries(data).forEach(([k, v]) => {
        if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
          if ('increment' in v) {
            row[k] = Number(row[k] || 0) + Number(v.increment);
          } else if ('decrement' in v) {
            row[k] = Number(row[k] || 0) - Number(v.decrement);
          } else if ('create' in v && tableName === 'order' && k === 'statusHistory') {
            tables.orderStatusHistory.push({
              id: crypto.randomUUID(),
              orderId: row.id,
              ...v.create,
              createdAt: now,
            });
          } else {
            row[k] = v;
          }
        } else {
          row[k] = v instanceof Date ? v.toISOString() : v;
        }
      });
      row.updatedAt = now;

      return attachRelations(tableName, row, include, select);
    },
    updateMany: async ({ where, data }) => {
      const matched = tables[tableName].filter((r) => matchWhere(r, where, tableName));
      const now = new Date().toISOString();
      matched.forEach((row) => {
        Object.entries(data).forEach(([k, v]) => {
          if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
            if ('increment' in v) {
              row[k] = Number(row[k] || 0) + Number(v.increment);
            } else if ('decrement' in v) {
              row[k] = Number(row[k] || 0) - Number(v.decrement);
            } else {
              row[k] = v;
            }
          } else {
            row[k] = v instanceof Date ? v.toISOString() : v;
          }
        });
        row.updatedAt = now;
      });
      return { count: matched.length };
    },
    upsert: async ({ where, create, update, include, select }) => {
      const existing = tables[tableName].find((r) => matchWhere(r, where, tableName));
      if (existing) {
        return makeModel(tableName, pk).update({ where, data: update, include, select });
      }
      return makeModel(tableName, pk).create({ data: create, include, select });
    },
    delete: async ({ where }) => {
      const idx = tables[tableName].findIndex((r) => matchWhere(r, where, tableName));
      if (idx === -1) {
        const err = new Error(`Record not found in ${tableName}`);
        err.code = 'P2025';
        throw err;
      }
      const [removed] = tables[tableName].splice(idx, 1);
      return clone(removed);
    },
  });

  const client = {
    user: makeModel('user'),
    customer: makeModel('customer'),
    product: makeModel('product'),
    cart: makeModel('cart'),
    cartItem: makeModel('cartItem'),
    order: makeModel('order'),
    orderItem: makeModel('orderItem'),
    payment: makeModel('payment'),
    invoice: makeModel('invoice'),
    refund: makeModel('refund'),
    orderStatusHistory: makeModel('orderStatusHistory'),
    invoiceSequence: makeModel('invoiceSequence', 'financialYear'),
    $transaction: async (callback) => callback(client),
    $disconnect: async () => {},
    __tables: tables,
    __reset: reset,
  };

  return client;
}

module.exports = { createMockPrisma };
