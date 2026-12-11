const { getSessionUser } = require("../services/authService");

const COOKIE = "session";

function readSessionCookie(req) {
  const match = (req.headers.cookie || "").match(/(?:^|;\s*)session=([^;]*)/);
  return match ? match[1] : null;
}

// Toute route protégée : req.user = { id, username, role }
async function requireAuth(req, res, next) {
  try {
    const user = await getSessionUser(readSessionCookie(req));
    if (!user) return res.status(401).json({ error: "Connexion requise" });
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

// À placer après requireAuth
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ error: "Action réservée à l'administrateur" });
    }
    next();
  };
}

module.exports = { COOKIE, readSessionCookie, requireAuth, requireRole };
