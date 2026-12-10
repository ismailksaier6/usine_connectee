require('dotenv').config();

const express = require('express');
const pool = require('./config/database');

const plcRoutes = require('./routes/plcRoutes');
const modbusRoutes = require('./routes/modbusRoutes');
const variableRoutes = require('./routes/variableRoutes');
const measurementRoutes = require('./routes/measurementRoutes');
const { startMonitoring } = require('./services/monitoringService');
const { startRetention } = require('./services/retentionService');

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


// Routes API
app.use('/api/plcs', plcRoutes);
app.use('/api/variables', variableRoutes);
app.use('/api/modbus', modbusRoutes);
app.use('/api/measurements', measurementRoutes);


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
    startMonitoring();
    startRetention();
  }
);