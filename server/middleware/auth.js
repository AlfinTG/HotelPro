const User = require('../models/User');
const { verifyToken } = require('../utils/auth');
const { ApiError, asyncHandler } = require('./error');

/**
 * Require a valid Bearer token. Loads the current user from the database so
 * deactivated accounts and role changes take effect immediately.
 */
const authMiddleware = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw new ApiError(401, 'Please sign in to continue.', 'AUTH_REQUIRED');
  }
  const token = header.slice(7).trim();
  if (!token) throw new ApiError(401, 'Please sign in to continue.', 'AUTH_REQUIRED');

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch {
    throw new ApiError(401, 'Your session has expired. Please sign in again.', 'TOKEN_INVALID');
  }
  if (!decoded || !decoded.userId) {
    throw new ApiError(401, 'Invalid session token.', 'TOKEN_INVALID');
  }

  const user = await User.findById(decoded.userId);
  if (!user) throw new ApiError(401, 'This account no longer exists.', 'USER_MISSING');
  if (!user.active) throw new ApiError(403, 'This account has been deactivated.', 'ACCOUNT_INACTIVE');
  req.user = user;
  next();
});

/** Allow only the listed roles. */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new ApiError(401, 'Please sign in to continue.', 'AUTH_REQUIRED'));
    if (!roles.includes(req.user.role)) {
      return next(new ApiError(403, 'You do not have access to this area.', 'FORBIDDEN'));
    }
    return next();
  };
}

/** Hotel staff and hotel admin. Requires the account to belong to a hotel. */
function requireStaff(req, res, next) {
  if (!req.user) return next(new ApiError(401, 'Please sign in to continue.', 'AUTH_REQUIRED'));
  if (!['staff', 'admin'].includes(req.user.role)) {
    return next(new ApiError(403, 'Hotel staff access is required.', 'FORBIDDEN'));
  }
  if (!req.user.hotel) {
    return next(new ApiError(403, 'This account is not linked to a hotel.', 'NO_HOTEL'));
  }
  req.hotelId = req.user.hotel;
  return next();
}

/** Hotel admin only (the admin account of a hotel). */
function requireHotelAdmin(req, res, next) {
  if (!req.user) return next(new ApiError(401, 'Please sign in to continue.', 'AUTH_REQUIRED'));
  if (req.user.role !== 'admin' || !req.user.hotel) {
    return next(new ApiError(403, 'Hotel admin access is required.', 'FORBIDDEN'));
  }
  req.hotelId = req.user.hotel;
  return next();
}

module.exports = { authMiddleware, requireRole, requireStaff, requireHotelAdmin };
