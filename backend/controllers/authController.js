const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../utils/jwt');
const { syncNotificationsForUserProjects } = require('../services/notificationService');

const PHONE_REGEX = /^\+?[1-9]\d{6,14}$/;

const normalizePhone = (rawPhone) => {
  if (!rawPhone || typeof rawPhone !== 'string') return '';
  return rawPhone.trim().replace(/[\s().-]/g, '');
};

const isValidPhone = (rawPhone) => {
  const cleaned = normalizePhone(rawPhone);
  return PHONE_REGEX.test(cleaned);
};

const validateStrongPassword = (password) => {
  const pwd = String(password || '');
  const missing = [];
  if (pwd.length < 8) missing.push('at least 8 characters');
  if (!/[A-Z]/.test(pwd)) missing.push('one uppercase letter');
  if (!/[a-z]/.test(pwd)) missing.push('one lowercase letter');
  if (!/[0-9]/.test(pwd)) missing.push('one number');
  if (!/[^A-Za-z0-9]/.test(pwd)) missing.push('one special character');
  return missing;
};

const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, phone, department, organization } = req.body;

  if (!name || !email || !password) {
    throw new ApiError(400, 'Name, email, and password are required.');
  }

  const missingPwdRules = validateStrongPassword(password);
  if (missingPwdRules.length > 0) {
    throw new ApiError(
      400,
      `Password is too weak. It must include ${missingPwdRules.join(', ')}.`
    );
  }

  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  let normalizedPhone = '';
  if (phone && String(phone).trim()) {
    if (!isValidPhone(phone)) {
      throw new ApiError(
        400,
        'Phone number must be valid (7-15 digits, optional leading +).'
      );
    }
    normalizedPhone = normalizePhone(phone);
  }

  // Prevent privilege escalation to Admin via public self-registration unless explicitly permitted
  const allowedSelfRoles = ['Project Manager', 'Site Engineer', 'Public Viewer'];
  const assignedRole = allowedSelfRoles.includes(role) ? role : 'Public Viewer';

  const user = await User.create({
    name: name.trim(),
    email: email.toLowerCase().trim(),
    password,
    role: assignedRole,
    phone: normalizedPhone,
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

  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
  if (!user || !user.isActive) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  user.lastLoginAt = new Date();
  await user.save();

  try {
    await syncNotificationsForUserProjects(user);
  } catch (syncErr) {
    console.warn('[Notifications] Login sync warning:', syncErr.message);
  }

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

const updateProfile = asyncHandler(async (req, res) => {
  const { name, email, phone, department, organization } = req.body;

  const user = await User.findById(req.user._id);
  if (!user) {
    throw new ApiError(404, 'User not found.');
  }

  if (name !== undefined) {
    const trimmedName = String(name).trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      throw new ApiError(400, 'Full name must be between 2 and 100 characters.');
    }
    user.name = trimmedName;
  }

  if (email !== undefined) {
    const normalizedEmail = String(email).trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      throw new ApiError(400, 'Please enter a valid email address.');
    }
    if (normalizedEmail !== user.email) {
      const existingEmail = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: user._id },
      });
      if (existingEmail) {
        throw new ApiError(409, 'Another account with this email already exists.');
      }
      user.email = normalizedEmail;
    }
  }

  if (phone !== undefined) {
    const trimmedPhone = String(phone || '').trim();
    if (!trimmedPhone) {
      user.phone = '';
    } else {
      if (!isValidPhone(trimmedPhone)) {
        throw new ApiError(
          400,
          'Phone number must be valid (7-15 digits, optional leading +).'
        );
      }
      user.phone = normalizePhone(trimmedPhone);
    }
  }

  if (department !== undefined) {
    user.department = String(department || '').trim() || 'General Infrastructure';
  }

  if (organization !== undefined) {
    user.organization = String(organization || '').trim() || 'InfraTrack Authority';
  }

  await user.save();

  const token = signToken(user);

  res.json({
    success: true,
    message: 'Account details updated successfully.',
    token,
    user: user.toSafeJSON(),
  });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    throw new ApiError(400, 'Current password and new password are required.');
  }

  const missingPwdRules = validateStrongPassword(newPassword);
  if (missingPwdRules.length > 0) {
    throw new ApiError(
      400,
      `New password is too weak. It must include ${missingPwdRules.join(', ')}.`
    );
  }

  const user = await User.findById(req.user._id).select('+password');
  if (!user) {
    throw new ApiError(404, 'User not found.');
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new ApiError(401, 'Current password is incorrect.');
  }

  user.password = newPassword;
  await user.save();

  res.json({
    success: true,
    message: 'Password updated successfully.',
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

module.exports = {
  register,
  login,
  getMe,
  updateProfile,
  changePassword,
  listUsers,
  validateStrongPassword,
};
