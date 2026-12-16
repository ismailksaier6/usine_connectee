const { getSessionUser } = require("../services/authService");

// Nom propre à la v2 : les cookies ne distinguent pas les ports, la v1 sur le même PC écraserait la session
const COOKIE = "session_v2";

function readSessionCookie(req) {
  const match = (req.headers.cookie || "").match(/(?:^|;\s*)session_v2=([^;]*)/);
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

// Rôles :
// - operator  : consultation (tableau de bord, historique, alarmes, export), acquittement,
//               ajout et modification des automates et des variables
// - moderator : + suppression des automates et des variables
// - admin     : + gestion des utilisateurs
const ROLES = ["admin", "moderator", "operator"];
const EDITORS = ["admin", "moderator"];

// À placer après requireAuth
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      const who = roles.includes("moderator") ? "aux modérateurs et à l'administrateur" : "à l'administrateur";
      return res.status(403).json({ error: `Action réservée ${who}` });
    }
    next();
  };
}

module.exports = { COOKIE, ROLES, EDITORS, readSessionCookie, requireAuth, requireRole };
