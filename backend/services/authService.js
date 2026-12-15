const crypto = require("node:crypto");
const { promisify } = require("node:util");
const pool = require("../config/database");

const scrypt = promisify(crypto.scrypt);
const KEY_LENGTH = 64;
const SESSION_HOURS = 12;

// Format stocké : "scrypt$<sel hex>$<hash hex>"
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, KEY_LENGTH);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

async function verifyPassword(password, stored) {
  const [scheme, saltHex, hashHex] = String(stored).split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// Hash factice : un nom inconnu prend le même temps qu'un mauvais mot de passe
const DUMMY_HASH = hashPassword("dummy-password");

async function login(username, password) {
  const rows = await pool.query(
    "SELECT id, username, password_hash, role FROM users WHERE username = ?",
    [username],
  );
  const user = rows[0];
  const ok = await verifyPassword(password, user ? user.password_hash : await DUMMY_HASH);
  if (!user || !ok) return null;

  const token = crypto.randomBytes(32).toString("hex");
  await pool.query(
    "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, NOW() + INTERVAL ? HOUR)",
    [token, user.id, SESSION_HOURS],
  );
  // Les sessions expirées ne servent plus : on les retire au passage
  await pool.query("DELETE FROM sessions WHERE expires_at < NOW()");

  return { token, user: { id: user.id, username: user.username, role: user.role } };
}

async function getSessionUser(token) {
  if (!/^[0-9a-f]{64}$/.test(token || "")) return null;
  const rows = await pool.query(
    `SELECT u.id, u.username, u.role
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > NOW()`,
    [token],
  );
  return rows[0] || null;
}

async function logout(token) {
  await pool.query("DELETE FROM sessions WHERE token = ?", [token || ""]);
}

module.exports = { hashPassword, verifyPassword, login, getSessionUser, logout, SESSION_HOURS };
