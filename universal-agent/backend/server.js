require('dotenv').config();
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const chatRoutes = require('./routes/chat');
const learningRoutes = require('./routes/learning');
const errorHandler = require('./middleware/errorHandler');
const { extractSessionId } = require('./middleware/authSession');
const { startOAuthServer } = require('./oauth-server');
const { initDatabase, closeDatabase } = require('./services/db');
const openaiService = require('./services/openaiService');

const app = express();
const PORT = process.env.PORT || 3001;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const ALLOWED_ORIGINS = new Set([
  FRONTEND_URL,
  'http://localhost:5173',
  'http://localhost:5174',
]);

app.use(
  cors({
    origin(origin, callback) {
      if (
        !origin ||
        ALLOWED_ORIGINS.has(origin) ||
        origin.startsWith('chrome-extension://')
      ) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(extractSessionId);

// Health-check endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'universal-agent-backend',
    timestamp: new Date().toISOString(),
  });
});

// OAuth callback on main server for production HTTPS deployments
app.get('/auth/callback', async (req, res) => {
  try {
    await openaiService.handleOAuthCallback(req.query);
    res.status(200).send('Sign in with ChatGPT complete. You can close this tab.');
  } catch (error) {
    res.status(error.statusCode || 400).send(error.message || 'Authorization failed.');
  }
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/learning', learningRoutes);

// 404 handler for unknown API routes
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: 'Endpoint not found.',
  });
});

app.use(errorHandler);

let server;
let oauthServer = null;

async function start() {
  try {
    await initDatabase();
  } catch (err) {
    console.error('Database initialization failed:', err.message);
    if (process.env.NODE_ENV === 'production') {
      process.exit(1);
    }
  }
  server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Universal Agent backend listening on port ${PORT}`);
  });

  if (process.env.NODE_ENV !== 'production') {
    oauthServer = startOAuthServer();
  }
}

async function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  if (oauthServer) {
    oauthServer.close();
  }
  if (server) {
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  } else {
    await closeDatabase();
    process.exit(0);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start();
