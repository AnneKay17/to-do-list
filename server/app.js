// Builds the Express app. Kept separate from index.js so tests can use it.
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const { loadUser, requireUser } = require('./auth');
const authRoutes = require('./routes/auth');
const listRoutes = require('./routes/lists');
const itemRoutes = require('./routes/items');

const publicDir = path.join(__dirname, '..', 'public');
const viewsDir = path.join(__dirname, 'views');

function createApp(db) {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  // The hosting platform sits in front of us as a proxy and handles HTTPS.
  app.set('trust proxy', 1);

  // Send plain-HTTP visitors to HTTPS.
  app.use((req, res, next) => {
    if (isProd && req.get('x-forwarded-proto') === 'http') {
      return res.redirect(308, `https://${req.get('host')}${req.originalUrl}`);
    }
    next();
  });

  // Security headers. The HTTPS-only rules are switched off for local development.
  app.use(helmet({
    hsts: isProd,
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: isProd ? [] : null } },
  }));

  app.use(express.static(publicDir, { index: false }));
  app.get('/healthz', (req, res) => res.send('ok'));

  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());

  // Pages and API responses contain private data, so never cache them.
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(loadUser(db));

  // CSRF protection: other websites cannot add a custom header to a request
  // they send to us, so every request that changes data must carry this one.
  app.use('/api', (req, res, next) => {
    if (req.method !== 'GET' && req.get('x-requested-with') !== 'todo-app') {
      return res.status(403).json({ error: 'Request blocked.' });
    }
    next();
  });

  app.use('/api/auth', authRoutes(db));
  app.use('/api/lists', requireUser, listRoutes(db));
  app.use('/api/items', requireUser, itemRoutes(db));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

  // Pages. The main app page is only sent to signed-in users.
  app.get('/', (req, res) => {
    if (!req.user) return res.redirect('/login');
    res.sendFile(path.join(viewsDir, 'app.html'));
  });
  for (const page of ['login', 'signup']) {
    app.get(`/${page}`, (req, res) => {
      if (req.user) return res.redirect('/');
      res.sendFile(path.join(viewsDir, `${page}.html`));
    });
  }
  app.use((req, res) => res.redirect('/'));

  // Last-resort error handler: log the details, show the user a safe message.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({
      error: status >= 500 ? 'Something went wrong. Please try again.' : 'Invalid request.',
    });
  });

  return app;
}

module.exports = { createApp };
