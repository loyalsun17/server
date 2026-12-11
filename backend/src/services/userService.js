const { pool } = require('../db/pool');
const { USER_PUBLIC_COLUMNS } = require('../db/userSchema');
const { ROLES, usesBotAccessScope } = require('../constants/roles');
const { hashPassword } = require('../utils/password');

async function countSuperAdmins() {
  const [rows] = await pool.query(
    'SELECT COUNT(*)::int AS count FROM users WHERE role = $1',
    [ROLES.SUPER_ADMIN]
  );
  return Number(rows[0].count);
}

async function findUserByEmail(email) {
  const [rows] = await pool.query('SELECT * FROM users WHERE email = $1 LIMIT 1', [
    email,
  ]);
  return rows[0] ?? null;
}

async function findUserById(id) {
  const [rows] = await pool.query(
    `SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE id = $1 LIMIT 1`,
    [id]
  );
  return rows[0] ?? null;
}

async function listUsers() {
  const [rows] = await pool.query(
    `SELECT ${USER_PUBLIC_COLUMNS} FROM users ORDER BY id ASC`
  );
  return rows;
}

async function listUsersWithBotAccess() {
  const users = await listUsers();
  const scopedIds = users.filter((u) => usesBotAccessScope(u.role)).map((u) => u.id);
  const { getBotAccessMapForUserIds } = require('./adminBotAccessService');
  const accessMap = await getBotAccessMapForUserIds(scopedIds);
  return users.map((user) => ({
    ...user,
    botTokenIds: usesBotAccessScope(user.role) ? accessMap.get(user.id) ?? [] : [],
  }));
}

async function createUser({ email, name, password, role, botTokenIds }) {
  const passwordHash = await hashPassword(password);
  const [rows] = await pool.query(
    `INSERT INTO users (email, name, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [email, name, passwordHash, role]
  );
  const id = rows[0].id;
  if (usesBotAccessScope(role)) {
    const { setAdminBotAccess } = require('./adminBotAccessService');
    await setAdminBotAccess(id, botTokenIds ?? []);
  }
  return findUserByIdWithBotAccess(id);
}

async function findUserByIdWithBotAccess(id) {
  const user = await findUserById(id);
  if (!user) return null;
  if (!usesBotAccessScope(user.role)) {
    return { ...user, botTokenIds: [] };
  }
  const { getBotTokenIdsForUser } = require('./adminBotAccessService');
  const botTokenIds = await getBotTokenIdsForUser(id);
  return { ...user, botTokenIds };
}

async function updateUser(id, { email, name, password, role, botTokenIds }) {
  const existing = await findUserById(id);
  if (!existing) return null;

  const fields = [];
  const values = [];
  let i = 1;

  if (email !== undefined) {
    fields.push(`email = $${i++}`);
    values.push(email);
  }
  if (name !== undefined) {
    fields.push(`name = $${i++}`);
    values.push(name);
  }
  if (role !== undefined) {
    fields.push(`role = $${i++}`);
    values.push(role);
  }
  if (password !== undefined && password !== '') {
    fields.push(`password_hash = $${i++}`);
    values.push(await hashPassword(password));
  }

  if (fields.length > 0) {
    values.push(id);
    await pool.query(
      `UPDATE users SET ${fields.join(', ')} WHERE id = $${i}`,
      values
    );
  }

  const updated = await findUserById(id);
  const { setAdminBotAccess, clearAdminBotAccess } = require('./adminBotAccessService');

  if (updated.role === ROLES.SUPER_ADMIN) {
    await clearAdminBotAccess(id);
  } else if (usesBotAccessScope(updated.role) && botTokenIds !== undefined) {
    await setAdminBotAccess(id, botTokenIds);
  }

  return findUserByIdWithBotAccess(id);
}

async function deleteUserById(id) {
  const [rows] = await pool.query(
    `DELETE FROM users WHERE id = $1 RETURNING id`,
    [id]
  );
  return rows.length > 0;
}

async function createSuperAdmin({ email, name, password }) {
  const existing = await countSuperAdmins();
  if (existing > 0) {
    const err = new Error('A super admin already exists. Use the admin UI to add users.');
    err.status = 409;
    throw err;
  }
  return createUser({
    email,
    name,
    password,
    role: ROLES.SUPER_ADMIN,
  });
}

module.exports = {
  countSuperAdmins,
  findUserByEmail,
  findUserById,
  findUserByIdWithBotAccess,
  listUsers,
  listUsersWithBotAccess,
  createUser,
  updateUser,
  deleteUserById,
  createSuperAdmin,
};
