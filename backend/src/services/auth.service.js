const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');

const sanitizeUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  createdAt: user.createdAt,
  customer: user.customer || null,
});

const signToken = (user) =>
  jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );

const register = async (payload) => {
  const existing = await prisma.user.findUnique({ where: { email: payload.email } });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(payload.password, config.bcrypt.saltRounds);

  const user = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        name: payload.name,
        email: payload.email,
        passwordHash,
        role: 'CUSTOMER',
      },
    });

    const customer = await tx.customer.create({
      data: {
        userId: createdUser.id,
        businessName: payload.businessName || `${payload.name} Textiles`,
        contactName: payload.name,
        email: payload.email,
        phone: payload.phone || '0000000000',
        addressLine1: payload.addressLine1 || 'Address pending',
        addressLine2: payload.addressLine2 || null,
        city: payload.city || 'Surat',
        state: payload.state || 'Gujarat',
        stateCode: payload.stateCode || '24',
        pincode: payload.pincode || '395003',
        gstin: payload.gstin || null,
      },
    });

    return { ...createdUser, customer };
  });

  const token = signToken(user);

  return {
    token,
    user: sanitizeUser(user),
  };
};

const login = async ({ email, password }) => {
  const user = await prisma.user.findUnique({
    where: { email },
    include: { customer: true },
  });

  if (!user || !user.isActive) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const token = signToken(user);

  return {
    token,
    user: sanitizeUser(user),
  };
};

module.exports = {
  register,
  login,
  sanitizeUser,
  signToken,
};
