const { getEnvConfig } = require('./config/env');
const createApp = require('./app');

const { port } = getEnvConfig();
const app = createApp();

function startServer() {
  const server = app.listen(port, () => {
    console.log(`StockSphere API running at http://localhost:${port}`);
  });

  const shutdown = (signal) => {
    console.log(`Received ${signal}, shutting down StockSphere API...`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = app;
