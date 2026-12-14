const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../utils/jwt');

const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, phone, department, organization } = req.body;

  if (!name || !email || !password) {
    throw new ApiError(400, 'Name, email, and password are required.');
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  // Prevent privilege escalation to Admin via public self-registration unless explicitly permitted
  const allowedSelfRoles = ['Project Manager', 'Site Engineer', 'Public Viewer'];
  const assignedRole = allowedSelfRoles.includes(role) ? role : 'Public Viewer';

  const user = await User.create({
    name,
    email,
    password,
    role: assignedRole,
    phone: phone || '',
    department: department || 'General Infrastructure',
    organization: organization || 'InfraTrack',
  });

  const token = signToken(user);

  res.status(201).json({
    success: true,
    token,
    user: user.toSafeJSON(),
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    throw new ApiError(400, 'Email and password are required.');
  }

  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user || !user.isActive) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signToken(user);
  res.json({
    success: true,
    token,
    user: user.toSafeJSON(),
  });
});

const getMe = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    user: req.user.toSafeJSON(),
  });
});

const listUsers = asyncHandler(async (req, res) => {
  const filter = { isActive: true };
  if (req.query.role) {
    filter.role = req.query.role;
  }

  const users = await User.find(filter)
    .select('name email role department organization phone')
    .sort({ role: 1, name: 1 });

  res.json({
    success: true,
    count: users.length,
    users,
  });
});

module.exports = { register, login, getMe, listUsers };
