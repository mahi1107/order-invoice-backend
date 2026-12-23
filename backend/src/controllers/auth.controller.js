const authService = require('../services/auth.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body);
  return sendSuccess(res, 201, 'User registered successfully.', result);
});

const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body);
  return sendSuccess(res, 200, 'Login successful.', result);
});

const me = asyncHandler(async (req, res) => {
  return sendSuccess(res, 200, 'Authenticated user profile retrieved.', { user: req.user });
});

module.exports = { register, login, me };
