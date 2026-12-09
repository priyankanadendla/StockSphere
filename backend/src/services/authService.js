const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const db = require('../db');
const { getEnvConfig } = require('../config/env');
const {
  ValidationError,
  AuthenticationError,
  NotFoundError
} = require('../utils/errors');

function login(payload = {}) {
  const email = typeof payload.email === 'string'
    ? payload.email.trim().toLowerCase()
    : '';
  const password = typeof payload.password === 'string'
    ? payload.password
    : '';

  if (!email || !password) {
    throw new ValidationError('Email and password are required');
  }

  const user = db.prepare(
    'SELECT id,name,email,password_hash,role FROM users WHERE email=?'
  ).get(email);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    throw new AuthenticationError('Invalid email or password');
  }

  const { jwtSecret } = getEnvConfig();
  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role
    },
    jwtSecret,
    {
      expiresIn: '8h',
      algorithm: 'HS256'
    }
  );

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    }
  };
}

function getCurrentUser(userId) {
  const user = db.prepare(
    'SELECT id,name,email,role FROM users WHERE id=?'
  ).get(userId);

  if (!user) {
    throw new NotFoundError('User not found');
  }

  return user;
}

module.exports = {
  login,
  getCurrentUser
};
