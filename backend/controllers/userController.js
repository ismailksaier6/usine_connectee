const userService = require("../services/userService");
const { validateNewUser, validateUserUpdate } = require("../utils/userValidators");
const { readSessionCookie } = require("../middleware/auth");

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function handle(error, res, next) {
  if (error instanceof userService.UserError) {
    return res.status(error.status).json({ error: error.message });
  }
  next(error);
}

// GET /api/users
async function list(_req, res, next) {
  try {
    res.json(await userService.listUsers());
  } catch (error) {
    next(error);
  }
}

// POST /api/users  { username, password, role }
async function create(req, res, next) {
  const validation = validateNewUser(req.body);
  if (!validation.ok) return res.status(400).json({ error: validation.error });

  try {
    res.status(201).json(await userService.createUser(validation.value));
  } catch (error) {
    handle(error, res, next);
  }
}

// PUT /api/users/:id  { role } et / ou { password }
async function update(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: "Identifiant invalide" });

  const validation = validateUserUpdate(req.body);
  if (!validation.ok) return res.status(400).json({ error: validation.error });

  try {
    res.json(await userService.updateUser(id, validation.value, req.user, readSessionCookie(req)));
  } catch (error) {
    handle(error, res, next);
  }
}

// DELETE /api/users/:id
async function remove(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: "Identifiant invalide" });

  try {
    await userService.deleteUser(id, req.user);
    res.json({ message: "Utilisateur supprimé" });
  } catch (error) {
    handle(error, res, next);
  }
}

module.exports = { list, create, update, remove };
