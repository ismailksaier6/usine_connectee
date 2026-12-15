const pool = require("../config/database");

// Mesures conservées 7 jours, sauf pour les variables marquées « conserver l'historique »
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const PURGE_INTERVAL_MS = 60 * 60 * 1000;

async function purgeOldMeasurements() {
  try {
    // Même horloge que saveMeasurement (Date JS) : pas d'écart de fuseau horaire avec NOW()
    const cutoff = new Date(Date.now() - RETENTION_MS);
    const result = await pool.query(
      `DELETE FROM measurements
       WHERE recorded_at < ?
         AND variable_id IN (SELECT id FROM variables WHERE keep_history = FALSE)`,
      [cutoff]
    );
    if (result.affectedRows > 0) {
      console.log(`Purge : ${result.affectedRows} mesure(s) de plus de 7 jours supprimée(s)`);
    }
  } catch (err) {
    console.error("Purge des mesures échouée :", err.message);
  }
}

async function startRetention() {
  await purgeOldMeasurements();
  setInterval(purgeOldMeasurements, PURGE_INTERVAL_MS);
}

module.exports = { startRetention, purgeOldMeasurements };
