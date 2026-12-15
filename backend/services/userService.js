const pool = require("../config/database");
const { hashPassword } = require("./authService");

// Erreur métier : le contrôleur la renvoie avec son code HTTP
class UserError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function listUsers() {
  return pool.query("SELECT id, username, role, created_at FROM users ORDER BY username");
}

async function createUser({ username, password, role }) {
  const hash = await hashPassword(password);
  try {
    const result = await pool.query(
      "INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)",
      [username, hash, role],
    );
    return { id: Number(result.insertId), username, role };
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw new UserError(409, `L'identifiant « ${username} » existe déjà`);
    throw error;
  }
}

// Il doit toujours rester au moins un administrateur
async function ensureAnotherAdmin(conn) {
  const rows = await conn.query("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' FOR UPDATE");
  if (Number(rows[0].count) <= 1) {
    throw new UserError(409, "Impossible : il doit rester au moins un administrateur");
  }
}

// changes : { role?, password? } ; actor : l'administrateur connecté ; keepToken : sa session
async function updateUser(id, changes, actor, keepToken) {
  if (changes.role !== undefined && id === actor.id && changes.role !== actor.role) {
    throw new UserError(400, "Vous ne pouvez pas changer votre propre rôle");
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const rows = await conn.query("SELECT id, username, role FROM users WHERE id = ? FOR UPDATE", [id]);
    const user = rows[0];
    if (!user) throw new UserError(404, "Utilisateur introuvable");

    if (changes.role !== undefined && changes.role !== user.role) {
      if (user.role === "admin") await ensureAnotherAdmin(conn);
      await conn.query("UPDATE users SET role = ? WHERE id = ?", [changes.role, id]);
      user.role = changes.role;
    }

    if (changes.password !== undefined) {
      await conn.query("UPDATE users SET password_hash = ? WHERE id = ?", [
        await hashPassword(changes.password),
        id,
      ]);
      // Nouveau mot de passe : les autres sessions de ce compte sont fermées
      await conn.query("DELETE FROM sessions WHERE user_id = ? AND token <> ?", [id, keepToken || ""]);
    }

    await conn.commit();
    return { id: user.id, username: user.username, role: user.role };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function deleteUser(id, actor) {
  if (id === actor.id) throw new UserError(400, "Vous ne pouvez pas supprimer votre propre compte");

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const rows = await conn.query("SELECT id, role FROM users WHERE id = ? FOR UPDATE", [id]);
    if (!rows[0]) throw new UserError(404, "Utilisateur introuvable");
    if (rows[0].role === "admin") await ensureAnotherAdmin(conn);
    // Sessions supprimées en cascade ; auteur des modifications et des acquittements remis à NULL
    await conn.query("DELETE FROM users WHERE id = ?", [id]);
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

module.exports = { listUsers, createUser, updateUser, deleteUser, UserError };
