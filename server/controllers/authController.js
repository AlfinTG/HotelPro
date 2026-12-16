const { z } = require('zod');
const User = require('../models/User');
const { hashPassword, comparePassword, signToken } = require('../utils/auth');
const { ApiError, asyncHandler } = require('../middleware/error');

const passwordRule = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password is too long.');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100, 'Name is too long.'),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: passwordRule,
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{7,20}$/, 'Enter a valid phone number.'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const updateMeSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100, 'Name is too long.'),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{7,20}$/, 'Enter a valid phone number.'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: passwordRule,
});

function tokenFor(user) {
  return signToken({ userId: user._id, role: user.role, hotel: user.hotel || null });
}

/** POST /api/auth/register — public signup always creates a guest account. */
const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.body;
  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.', 'EMAIL_TAKEN');
  }
  const passwordHash = await hashPassword(password);
  const user = await User.create({
    name,
    email,
    phone,
    passwordHash,
    role: 'guest',
    hotel: null,
  });
  res.status(201).json({
    message: 'Account created.',
    token: tokenFor(user),
    user: user.toSafeObject(),
  });
});

/** POST /api/auth/login */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash').populate('hotel', 'name slug area address');
  const invalid = () => new ApiError(401, 'Invalid email or password.', 'BAD_CREDENTIALS');
  if (!user) throw invalid();
  const ok = await comparePassword(password, user.passwordHash);
  if (!ok) throw invalid();
  if (!user.active) {
    throw new ApiError(403, 'This account has been deactivated. Contact your hotel admin.', 'ACCOUNT_INACTIVE');
  }
  res.status(200).json({
    message: 'Signed in.',
    token: tokenFor(user),
    user: user.toSafeObject(),
  });
});

/** GET /api/auth/me */
const getMe = asyncHandler(async (req, res) => {
  await req.user.populate('hotel', 'name slug area address');
  res.json({ user: req.user.toSafeObject() });
});

/** PUT /api/auth/me */
const updateMe = asyncHandler(async (req, res) => {
  req.user.name = req.body.name;
  req.user.phone = req.body.phone;
  await req.user.save();
  await req.user.populate('hotel', 'name slug area address');
  res.json({ message: 'Profile updated.', user: req.user.toSafeObject() });
});

/** PUT /api/auth/me/password */
const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+passwordHash');
  const ok = await comparePassword(req.body.currentPassword, user.passwordHash);
  if (!ok) throw new ApiError(400, 'Current password is not correct.', 'WRONG_PASSWORD');
  user.passwordHash = await hashPassword(req.body.newPassword);
  await user.save();
  res.json({ message: 'Password updated.' });
});

module.exports = {
  register,
  login,
  getMe,
  updateMe,
  changePassword,
  schemas: { registerSchema, loginSchema, updateMeSchema, changePasswordSchema },
};
