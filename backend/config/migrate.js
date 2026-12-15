const pool = require("./database");

// schema.sql ne s'exécute qu'à la création de la base : ces requêtes mettent à jour
// une base existante. Chacune peut être rejouée sans effet (IF NOT EXISTS).
const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
     id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
     username VARCHAR(50) NOT NULL UNIQUE,
     password_hash VARCHAR(255) NOT NULL,
     role ENUM('admin','operator') NOT NULL DEFAULT 'operator',
     created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS sessions (
     token CHAR(64) NOT NULL PRIMARY KEY,
     user_id INT UNSIGNED NOT NULL,
     expires_at DATETIME NOT NULL,
     CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
   ) ENGINE=InnoDB`,

  `ALTER TABLE variables
     ADD COLUMN IF NOT EXISTS keep_history BOOLEAN NOT NULL DEFAULT FALSE AFTER enabled,
     ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
     ADD COLUMN IF NOT EXISTS formula VARCHAR(100) NULL AFTER unit,
     ADD COLUMN IF NOT EXISTS min_value DOUBLE NULL AFTER formula,
     ADD COLUMN IF NOT EXISTS max_value DOUBLE NULL AFTER min_value`,

  // Auteur de la création et de la dernière modification ; NULL = inconnu (données d'avant les comptes)
  ...["plcs", "variables"].map(
    (table) => `ALTER TABLE ${table}
       ADD COLUMN IF NOT EXISTS created_by INT UNSIGNED NULL,
       ADD COLUMN IF NOT EXISTS updated_by INT UNSIGNED NULL,
       ADD CONSTRAINT fk_${table}_created_by FOREIGN KEY IF NOT EXISTS (created_by) REFERENCES users(id) ON DELETE SET NULL,
       ADD CONSTRAINT fk_${table}_updated_by FOREIGN KEY IF NOT EXISTS (updated_by) REFERENCES users(id) ON DELETE SET NULL`
  ),
];

async function migrate() {
  for (const sql of STATEMENTS) await pool.query(sql);
}

module.exports = migrate;
