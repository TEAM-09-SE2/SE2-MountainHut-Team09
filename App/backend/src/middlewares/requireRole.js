import { ForbiddenError } from '../errors/ErrorClass.js';

// Always used after requireAuth, which sets req.user or answers 401 NOT_AUTHENTICATED.
export const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ForbiddenError("Access denied: Insufficient permissions", "FORBIDDEN_ROLE"));
    }

    next();
  };
};
