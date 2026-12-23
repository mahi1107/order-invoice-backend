require('dotenv').config();

const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 5000,
  jwt: {
    secret: process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'dev-only-secret-change-in-production-min-32-chars'),
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
  },
  bcrypt: {
    saltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS, 10) || 10,
  },
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  seller: {
    name: process.env.SELLER_NAME || 'Tapti Weave Textiles Pvt. Ltd.',
    address:
      process.env.SELLER_ADDRESS ||
      'Plot No. 42, GIDC Apparel & Textile Park, Sachin, Surat, Gujarat - 394230',
    city: process.env.SELLER_CITY || 'Surat',
    state: process.env.SELLER_STATE || 'Gujarat',
    stateCode: process.env.SELLER_STATE_CODE || '24',
    pincode: process.env.SELLER_PINCODE || '394230',
    gstin: process.env.SELLER_GSTIN || '24AABCT1234F1Z5',
    phone: process.env.SELLER_PHONE || '+91-261-2345678',
    email: process.env.SELLER_EMAIL || 'billing@taptiweaves.example.com',
  },
  invoicePrefix: process.env.INVOICE_PREFIX || 'TW',
};

if (config.env === 'production') {
  if (
    !config.jwt.secret ||
    config.jwt.secret.length < 32 ||
    config.jwt.secret.startsWith('replace-with-')
  ) {
    throw new Error('JWT_SECRET must be set to a strong secret (>= 32 characters) in production.');
  }
  if (config.bcrypt.saltRounds < 10 || config.bcrypt.saltRounds > 15) {
    throw new Error('BCRYPT_SALT_ROUNDS must be between 10 and 15 in production.');
  }
}

module.exports = config;
