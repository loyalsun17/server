const ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  USER: 'user',
};

const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMIN];

function isAdminRole(role) {
  return ADMIN_ROLES.includes(role);
}

function isSuperAdminRole(role) {
  return role === ROLES.SUPER_ADMIN;
}

/** Roles whose targets/activities are limited by admin_bot_access rows. */
function usesBotAccessScope(role) {
  return role === ROLES.ADMIN || role === ROLES.USER;
}

module.exports = {
  ROLES,
  ADMIN_ROLES,
  isAdminRole,
  isSuperAdminRole,
  usesBotAccessScope,
};
