// Crée un compte, ou change le mot de passe et le rôle d'un compte existant.
// Usage (conteneur démarré) : docker compose exec backend node scripts/create-user.js <nom> <admin|moderator|operator>
require("dotenv").config();
const readline = require("node:readline/promises");
const pool = require("../config/database");
const { hashPassword } = require("../services/authService");

const MIN_PASSWORD_LENGTH = 8;

async function main() {
  const [username, role] = process.argv.slice(2);
  if (!username || username.length > 50 || !["admin", "moderator", "operator"].includes(role)) {
    console.error("Usage : node scripts/create-user.js <nom> <admin|moderator|operator>");
    process.exit(1);
  }

  // shortcut: le mot de passe s'affiche pendant la saisie ; à masquer si l'écran est partagé
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const password = await rl.question("Mot de passe : ");
  rl.close();
  if (password.length < MIN_PASSWORD_LENGTH) {
    console.error(`Mot de passe trop court (${MIN_PASSWORD_LENGTH} caractères minimum)`);
    process.exit(1);
  }

  await pool.query(
    `INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role)`,
    [username, await hashPassword(password), role],
  );
  console.log(`Compte « ${username} » (${role}) enregistré`);
}

main()
  .catch((err) => {
    console.error("Échec :", err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
