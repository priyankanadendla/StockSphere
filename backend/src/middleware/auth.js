
const jwt = require('jsonwebtoken');

function auth(req, res, next) {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    return res.status(500).json({
      message: 'Authentication configuration error'
    });
  }

  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ')
    ? header.slice(7).trim()
    : '';

  if (!token) {
    return res.status(401).json({
      message: 'Authentication required'
    });
  }

  try {
    const payload = jwt.verify(token, secret, {
      algorithms: ['HS256']
    });

    if (
      !payload ||
      typeof payload !== 'object' ||
      !Number.isSafeInteger(payload.id) ||
      payload.id <= 0 ||
      typeof payload.email !== 'string' ||
      typeof payload.role !== 'string'
    ) {
      return res.status(401).json({
        message: 'Invalid or expired token'
      });
    }

    req.user = {
      id: payload.id,
      email: payload.email,
      role: payload.role
    };

    return next();
  } catch (error) {
    return res.status(401).json({
      message: 'Invalid or expired token'
    });
  }
}

module.exports = auth;
