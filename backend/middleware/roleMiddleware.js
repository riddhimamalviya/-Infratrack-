const ApiError = require('../utils/ApiError');

const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required.'));
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new ApiError(
        403,
        `Access denied for role '${req.user.role}'. Required role: ${allowedRoles.join(' or ')}.`
      )
    );
  }

  return next();
};

module.exports = { authorize };
