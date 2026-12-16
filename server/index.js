/**
 * HotelPro API entry point.
 * In production this Express app also serves the built React site (client/dist).
 */
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const apiRoutes = require('./routes');
const { errorHandler, notFoundHandler } = require('./middleware/error');

dotenv.config();

const app = express();
app.disable('x-powered-by');
// Render and other proxies sit in front of the app in production.
app.set('trust proxy', 1);

// ── CORS ──────────────────────────────────────────────────────────────────────
const defaultOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];
const envOrigins = (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
const allowedOrigins = envOrigins.length > 0 ? envOrigins : defaultOrigins;

app.use(
  cors({
    origin(origin, callback) {
      // Requests without an Origin header (curl, same-origin navigation) are allowed.
      if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  })
);

app.use(express.json({ limit: '100kb' }));

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    time: new Date().toISOString(),
  });
});

// ── API ───────────────────────────────────────────────────────────────────────
app.use('/api', apiRoutes);
app.use('/api', notFoundHandler);

// ── Built React site (production) ─────────────────────────────────────────────
const clientDist = path.join(__dirname, '..', 'client', 'dist');
const indexHtml = path.join(clientDist, 'index.html');
if (fs.existsSync(indexHtml)) {
  app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
  app.get(/^\/(?!api(?:\/|$)).*/, (req, res) => {
    res.sendFile(indexHtml);
  });
} else {
  app.get('/', (req, res) => {
    res.json({
      name: 'HotelPro API',
      message: 'API is running. Build the client (npm run build) to serve the website here.',
    });
  });
}

app.use((req, res) => {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
});
app.use(errorHandler);

// ── Start ─────────────────────────────────────────────────────────────────────
async function startServer() {
  const port = Number(process.env.PORT) || 8001;
  try {
    await connectDB();
  } catch (err) {
    console.error('[Server] Could not connect to MongoDB. Exiting.', err.message);
    process.exit(1);
  }
  app.listen(port, '0.0.0.0', () => {
    console.log(`[Server] HotelPro API running on port ${port}`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = app;
