require('dotenv').config();

const express = require('express');
const pool = require('./config/database');
const migrate = require('./config/migrate');

const plcRoutes = require('./routes/plcRoutes');
const modbusRoutes = require('./routes/modbusRoutes');
const variableRoutes = require('./routes/variableRoutes');
const measurementRoutes = require('./routes/measurementRoutes');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const alarmRoutes = require('./routes/alarmRoutes');
const { requireAuth, requireRole, EDITORS } = require('./middleware/auth');
const { startMonitoring } = require('./services/monitoringService');
const { startRetention } = require('./services/retentionService');
const { loadOpenAlarms } = require('./services/alarmService');

const app = express();

app.use(express.json({ limit: '20kb' }));


// Vérification de l'état du backend et de la base de données
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1 AS ok');

    res.json({
      status: 'ok',
      database: 'connected'
    });

  } catch (err) {
    console.error(
      'Database health check failed:',
      err.message
    );

    res.status(503).json({
      status: 'error',
      database: 'unavailable'
    });
  }
});


// Routes API : seules la connexion et /api/health sont publiques
app.use('/api/auth', authRoutes);
app.use('/api', requireAuth);
app.use('/api/plcs', plcRoutes);
app.use('/api/variables', variableRoutes);
// Lectures Modbus de test : le serveur se connecte à l'adresse donnée, réservé aux modérateurs
app.use('/api/modbus', requireRole(...EDITORS), modbusRoutes);
app.use('/api/measurements', measurementRoutes);
app.use('/api/alarms', alarmRoutes);
app.use('/api/users', requireRole('admin'), userRoutes);


// Route inconnue
app.use((_req, res) => {
  res.status(404).json({
    error: 'Route introuvable'
  });
});


// Gestion des erreurs
app.use((err, _req, res, _next) => {
  console.error(err);

  res.status(500).json({
    error: 'Erreur interne du serveur'
  });
});


const port = Number(
  process.env.PORT || 3000
);

app.listen(
  port,
  '0.0.0.0',
  () => {
    console.log(`Backend listening on ${port}`);
    migrate()
      .then(loadOpenAlarms)
      .then(() => {
        startMonitoring();
        startRetention();
      })
      .catch((err) => {
        // Sans base à jour, rien ne fonctionne : Docker redémarre le conteneur (restart: unless-stopped)
        console.error('Database migration failed:', err.message);
        process.exit(1);
      });
  }
);