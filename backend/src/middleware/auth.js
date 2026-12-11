const { verifyToken } = require('../utils/jwt');
const { getSessionUser } = require('../services/authService');
const { isAdminRole, ROLES } = require('../constants/roles');

function authenticate(required = true) {
  return async (req, res, next) => {
    const header = req.headers.authorization;
    const token =
      header && header.startsWith('Bearer ') ? header.slice(7) : null;

    if (!token) {
      if (required) {
        return res.status(401).json({ error: 'Authentication required' });
      }
      req.user = null;
      return next();
    }

    try {
      const payload = verifyToken(token);
      if (payload.purpose === '2fa') {
        return res.status(401).json({ error: 'Complete two-factor sign-in first' });
      }
      const user = await getSessionUser(Number(payload.sub));
      if (!user) {
        return res.status(401).json({ error: 'Invalid or expired session' });
      }
      req.user = user;
      next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
  };
}

function requireAdmin() {
  return (req, res, next) => {
    if (!req.user || !isAdminRole(req.user.role)) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    next();
  };
}

function requireSuperAdmin() {
  return (req, res, next) => {
    if (!req.user || req.user.role !== ROLES.SUPER_ADMIN) {
      return res.status(403).json({ error: 'Super admin access required' });
    }
    next();
  };
}

module.exports = { authenticate, requireAdmin, requireSuperAdmin };
