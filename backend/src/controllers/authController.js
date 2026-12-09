const authService = require('../services/authService');

function login(req, res) {
  const result = authService.login(req.body || {});
  res.json(result);
}

function getMe(req, res) {
  const user = authService.getCurrentUser(req.user.id);
  res.json({ user });
}

module.exports = {
  login,
  getMe
};
