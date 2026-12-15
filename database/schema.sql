-- Schema initial - suivi en lecture seule des automates
-- (backend/config/migrate.js applique les mêmes ajouts aux bases déjà créées)
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin','moderator','operator') NOT NULL DEFAULT 'operator',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
  token CHAR(64) NOT NULL PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS plcs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  ip_address VARCHAR(45) NOT NULL,
  port SMALLINT UNSIGNED NOT NULL DEFAULT 502,
  unit_id TINYINT UNSIGNED NOT NULL DEFAULT 1,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED NULL,
  updated_by INT UNSIGNED NULL,
  CONSTRAINT fk_plcs_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_plcs_updated_by FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_plc_port CHECK (port BETWEEN 1 AND 65535)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS variables (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  plc_id INT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  register_address INT UNSIGNED NOT NULL,
  register_type ENUM('holding','input') NOT NULL DEFAULT 'holding',
  data_type ENUM('int16','uint16','int32','uint32','float32') NOT NULL DEFAULT 'uint16',
  word_order ENUM('ABCD','CDAB','BADC','DCBA') NOT NULL DEFAULT 'ABCD',
  unit VARCHAR(24) NULL,
  -- Équation de conversion (x = valeur brute), ex. « x / 100 » ; NULL = valeur brute
  formula VARCHAR(100) NULL,
  -- Seuils d'alarme sur la valeur convertie ; NULL = pas de seuil
  min_value DOUBLE NULL,
  max_value DOUBLE NULL,
  interval_ms INT UNSIGNED NOT NULL DEFAULT 1000,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  keep_history BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by INT UNSIGNED NULL,
  updated_by INT UNSIGNED NULL,
  CONSTRAINT fk_variables_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_variables_updated_by FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_variable_plc FOREIGN KEY (plc_id) REFERENCES plcs(id) ON DELETE RESTRICT,
  CONSTRAINT chk_register_address CHECK (register_address <= 65535),
  CONSTRAINT chk_polling_interval CHECK (interval_ms >= 200)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS measurements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  variable_id INT UNSIGNED NOT NULL,
  value DOUBLE NOT NULL,
  recorded_at DATETIME(3) NOT NULL,
  CONSTRAINT fk_measurement_variable FOREIGN KEY (variable_id) REFERENCES variables(id) ON DELETE RESTRICT,
  INDEX idx_measurement_variable_time (variable_id, recorded_at)
) ENGINE=InnoDB;

-- Journal des alarmes : valeur convertie hors des seuils min / max d'une variable
CREATE TABLE IF NOT EXISTS alarms (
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
) ENGINE=InnoDB;
