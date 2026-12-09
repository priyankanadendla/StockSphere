const express = require('express');
const cors = require('cors');

const { getEnvConfig } = require('./config/env');
const apiRoutes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function createApp() {
  const { clientOrigin } = getEnvConfig();
  const app = express();

  app.use(cors({
    origin: clientOrigin
  }));

  app.use(express.json({ limit: '1mb' }));

  app.use('/api', apiRoutes);
  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
