const authService = require("../services/authService");
const { COOKIE, readSessionCookie } = require("../middleware/auth");

// Pas de Secure : l'application est servie en HTTP sur le réseau de l'usine
const COOKIE_OPTIONS = { httpOnly: true, sameSite: "strict", path: "/" };

async function login(req, res, next) {
  const { username, password } = req.body || {};
  if (typeof username !== "string" || typeof password !== "string" || !username || !password) {
    return res.status(400).json({ error: "Identifiant et mot de passe requis" });
  }

  try {
    const result = await authService.login(username.trim(), password);
    if (!result) {
      return res.status(401).json({ error: "Identifiant ou mot de passe incorrect" });
    }
    res.cookie(COOKIE, result.token, {
      ...COOKIE_OPTIONS,
      maxAge: authService.SESSION_HOURS * 3600 * 1000,
    });
    res.json(result.user);
  } catch (error) {
    next(error);
  }
}

async function logout(req, res, next) {
  try {
    await authService.logout(readSessionCookie(req));
    res.clearCookie(COOKIE, COOKIE_OPTIONS);
    res.json({ message: "Déconnecté" });
  } catch (error) {
    next(error);
  }
}

function me(req, res) {
  res.json(req.user);
}

module.exports = { login, logout, me };
