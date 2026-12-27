const express = require('express');
const cors = require('cors');
const { ready } = require('../shared/database/connection');
const { AppError, errorHandler } = require('../shared/errors');
const requestContext = require('../shared/middleware/request');
const stats = require('./stats');

function createApp({
  origin = process.env.FRONTEND_URL || 'http://localhost:5173',
  checkReady = ready
} = {}) {
  const app = express();
  app.use(requestContext);
  app.use(cors({ origin, credentials: true, exposedHeaders: ['X-Request-Id'] }));
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  app.use('/api/dashboard', require('../modules/dashboard/routes'));
  app.use('/api/operations', require('../modules/operations/routes'));
  app.use('/api/auth', require('../modules/auth/auth.routes'));
  app.use('/api/recovery', require('../modules/recovery/recovery.routes'));
  app.use('/api/beneficiaries', require('../modules/households/beneficiaries.routes'));
  app.use('/api/aid', require('../modules/distribution/aid.routes'));
  app.use('/api/sync', require('../modules/sync/sync.routes'));
  app.use('/api/logistics', require('../modules/logistics/logistics.routes'));
  app.use('/api/ledger', require('../modules/audit/ledger.routes'));
  app.use('/api/donor', require('../modules/donations/donor.routes'));
  app.use('/api/donations', require('../modules/donations/donations.routes'));
  app.use('/api/priority', require('../modules/allocation/priority.routes'));
  app.use('/api/tracking', require('../modules/logistics/tracking.routes'));

  app.get('/api/stats', stats);
  app.get('/api/health', (_req, res) =>
    res.json({
      success: true,
      message: 'ResilienceHub API is running',
      timestamp: new Date().toISOString()
    })
  );
  app.get('/api/ready', async (_req, res, next) => {
    try {
      if (await checkReady()) return res.json({ success: true, ready: true });
    } catch {
      // Respond identically for disconnected, failed and timed out checks.
    }
    next(new AppError(503, { ready: false, message: 'Database unavailable' }));
  });

  app.use((_req, _res, next) => next(new AppError(404, 'Route not found')));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
