const { ROLES } = require('../constants/roles');
const {
  listUsersWithBotAccess,
  createUser,
  updateUser,
  deleteUserById,
  findUserById,
} = require('../services/userService');

const ASSIGNABLE_ROLES = [ROLES.ADMIN, ROLES.USER];

function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

function parseBotTokenIds(raw) {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    const err = new Error('botTokenIds must be an array');
    err.status = 400;
    throw err;
  }
  return raw;
}

async function getUsers(req, res, next) {
  try {
    const users = await listUsersWithBotAccess();
    res.json({ data: users });
  } catch (err) {
    next(err);
  }
}

async function postUser(req, res, next) {
  try {
    const { email, name, password, role = ROLES.USER, botTokenIds } = req.body ?? {};
    if (!email || !name || !password) {
      const err = new Error('email, name, and password are required');
      err.status = 400;
      throw err;
    }
    if (password.length < 8) {
      const err = new Error('password must be at least 8 characters');
      err.status = 400;
      throw err;
    }
    if (!ASSIGNABLE_ROLES.includes(role)) {
      const err = new Error('Invalid role');
      err.status = 400;
      throw err;
    }
    const tokenIds = parseBotTokenIds(botTokenIds) ?? [];

    const user = await createUser({
      email: normalizeEmail(email),
      name: String(name).trim(),
      password,
      role,
      botTokenIds: tokenIds,
    });
    res.status(201).json({ data: user });
  } catch (err) {
    if (err.code === '23505') {
      err.status = 409;
      err.message = 'Email already exists';
    }
    next(err);
  }
}

async function patchUser(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await findUserById(id);
    if (!existing) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }
    if (existing.role === ROLES.SUPER_ADMIN) {
      const err = new Error('Super admin accounts cannot be edited here');
      err.status = 403;
      throw err;
    }

    const { email, name, password, role, botTokenIds } = req.body ?? {};
    if (role !== undefined && !ASSIGNABLE_ROLES.includes(role)) {
      const err = new Error('Invalid role');
      err.status = 400;
      throw err;
    }
    if (password !== undefined && password !== '' && password.length < 8) {
      const err = new Error('password must be at least 8 characters');
      err.status = 400;
      throw err;
    }

    const tokenIds = parseBotTokenIds(botTokenIds);

    const updates = {
      email: email !== undefined ? normalizeEmail(email) : undefined,
      name: name !== undefined ? String(name).trim() : undefined,
      password,
      role,
    };
    if (tokenIds !== undefined) {
      updates.botTokenIds = tokenIds;
    }

    const user = await updateUser(id, updates);
    res.json({ data: user });
  } catch (err) {
    if (err.code === '23505') {
      err.status = 409;
      err.message = 'Email already exists';
    }
    next(err);
  }
}

async function removeUser(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (id === req.user.id) {
      const err = new Error('You cannot delete your own account');
      err.status = 400;
      throw err;
    }
    const existing = await findUserById(id);
    if (!existing) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }
    if (existing.role === ROLES.SUPER_ADMIN) {
      const err = new Error('Super admin accounts cannot be deleted');
      err.status = 403;
      throw err;
    }
    await deleteUserById(id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

module.exports = { getUsers, postUser, patchUser, removeUser };
