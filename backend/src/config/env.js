const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function getEnvConfig() {
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error(
      'JWT_SECRET must be configured with at least 32 characters'
    );
  }

  return {
    port: Number(process.env.PORT || 4000),
    jwtSecret,
    clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    nodeEnv: process.env.NODE_ENV || 'development'
  };
}

module.exports = {
  getEnvConfig
};
