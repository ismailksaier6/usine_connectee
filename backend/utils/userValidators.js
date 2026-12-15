const { ROLES } = require("../middleware/auth");

const USERNAME = /^[A-Za-z0-9._-]{3,50}$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 200;

function checkPassword(password) {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return `Mot de passe trop court (${MIN_PASSWORD_LENGTH} caractères minimum)`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Mot de passe trop long (${MAX_PASSWORD_LENGTH} caractères maximum)`;
  }
  return null;
}

function checkRole(role) {
  return ROLES.includes(role) ? null : "Rôle invalide (admin, moderator ou operator)";
}

// Création : { username, password, role }
function validateNewUser(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Données JSON invalides" };
  }
  const username = typeof body.username === "string" ? body.username.trim() : "";
  if (!USERNAME.test(username)) {
    return {
      ok: false,
      error: "Identifiant invalide (3 à 50 caractères : lettres sans accent, chiffres, . _ -)",
    };
  }
  const error = checkPassword(body.password) || checkRole(body.role);
  if (error) return { ok: false, error };
  return { ok: true, value: { username, password: body.password, role: body.role } };
}

// Modification : { role } et / ou { password }
function validateUserUpdate(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Données JSON invalides" };
  }
  const value = {};
  if (body.role !== undefined) {
    const error = checkRole(body.role);
    if (error) return { ok: false, error };
    value.role = body.role;
  }
  if (body.password !== undefined) {
    const error = checkPassword(body.password);
    if (error) return { ok: false, error };
    value.password = body.password;
  }
  if (!Object.keys(value).length) return { ok: false, error: "Rien à modifier" };
  return { ok: true, value };
}

module.exports = { validateNewUser, validateUserUpdate, MIN_PASSWORD_LENGTH };
