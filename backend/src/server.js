const app = require('./app');
const config = require('./config/env');
const prisma = require('./config/prisma');

const server = app.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(
    `[SERVER] Tapti Weave Textiles API running in ${config.env} mode on http://localhost:${config.port}`
  );
});

const shutdown = async (signal) => {
  // eslint-disable-next-line no-console
  console.log(`[SERVER] Received ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
