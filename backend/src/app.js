const express = require('express');
const cors = require('cors');

const { getEnvConfig } = require('./config/env');
const apiRoutes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { securityHeaders } = require('./middleware/security');

function createApp() {
  const { clientOrigin } = getEnvConfig();
  const app = express();

  app.disable('x-powered-by');
  app.use(securityHeaders);

  app.use(cors({
    origin: clientOrigin
  }));

  app.use(express.json({ limit: '2mb' }));

  app.use('/api', apiRoutes);
  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
