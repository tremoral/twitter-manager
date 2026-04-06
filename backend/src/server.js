import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config/index.js';
import { router } from './routes/twitter.js';

// Cargar variables de entorno
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Middleware
app.use(cors({
  origin: config.CORSSITE,
  credentials: true
}));
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: false }));

// Serve static files for downloaded images
app.use('/media', express.static(path.join(__dirname, '../media')));

// API Endpoints
app.get('/', (req, res) => {
  res.json({ 
    message: 'Twitter Network Manager API',
    version: '1.0.0',
    status: 'running'
  });
});

app.get('/api/status', async (req, res) => {
  const status = {
    service: 'Twitter Network Manager',
    status: 'active',
    lastRun: null,
    activeUsers: 0,
    lastStatus: 'Listo para scraping',
    scrapers: {
      playwright: 'ready',
      pandas: 'ready',
      transformers: 'ready'
    },
    configuration: {
      maxTweetsPerAccount: config.MAX_TWEETS_PER_ACCOUNT,
      delayBetweenRequests: config.DELAY_BETWEEN_REQUESTS / 1000,
      userAgentRotation: true
    }
  };
  res.json(status);
});

// Rutas
app.use('/api', router);

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: err.message 
  });
});

// Iniciar servidor
const PORT = config.PORT || 3001;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔═══════════════════════════════════════════════════╗
║   Twitter Network Manager - Backend Server        ║
╠═══════════════════════════════════════════════════╣
║   API Base URL: http://localhost:${PORT}            ║
║   Frontend URL: http://localhost:5173            ║
╠═══════════════════════════════════════════════════╣
║   Endpoints:                                       ║
║   - GET  /                    Health check         ║
║   - GET  /api/status          Estado del scraper  ║
║   - POST /api/scrape          Descargar tweets    ║
║   - POST /api/profile         Obtener perfil      ║
║   - POST /api/analyze         Analizar tweets     ║
║   - POST /api/csv             Exportar CSV        ║
╚═══════════════════════════════════════════════════╝
  `);
});
