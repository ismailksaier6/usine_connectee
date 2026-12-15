const pool = require("./database");

// schema.sql ne s'exécute qu'à la création de la base : ces requêtes mettent à jour
// une base existante. Chacune peut être rejouée sans effet (IF NOT EXISTS).
const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
     id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
     username VARCHAR(50) NOT NULL UNIQUE,
     password_hash VARCHAR(255) NOT NULL,
     role ENUM('admin','moderator','operator') NOT NULL DEFAULT 'operator',
     created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) ENGINE=InnoDB`,

  // Rôle « moderator » ajouté après la création de la table : rejouable sans effet
  `ALTER TABLE users
     MODIFY COLUMN role ENUM('admin','moderator','operator') NOT NULL DEFAULT 'operator'`,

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

  // Journal des alarmes (valeur hors des seuils min / max d'une variable)
  `CREATE TABLE IF NOT EXISTS alarms (
     id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
     variable_id INT UNSIGNED NOT NULL,
     kind ENUM('min','max') NOT NULL,
     limit_value DOUBLE NOT NULL,
     started_at DATETIME(3) NOT NULL,
     ended_at DATETIME(3) NULL,
     worst_value DOUBLE NOT NULL,
     acknowledged_at DATETIME(3) NULL,
     acknowledged_by INT UNSIGNED NULL,
     CONSTRAINT fk_alarm_variable FOREIGN KEY (variable_id) REFERENCES variables(id) ON DELETE CASCADE,
     CONSTRAINT fk_alarm_ack_user FOREIGN KEY (acknowledged_by) REFERENCES users(id) ON DELETE SET NULL,
     INDEX idx_alarm_open (ended_at, acknowledged_at),
     INDEX idx_alarm_variable_time (variable_id, started_at)
   ) ENGINE=InnoDB`,
];

async function migrate() {
  for (const sql of STATEMENTS) await pool.query(sql);
}

module.exports = migrate;
