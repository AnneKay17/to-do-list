// Sign up, log in, log out.  Mounted at /api/auth
const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { startSession, endSession } = require('../auth');

// Used when an email does not exist, so both failures take the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

// Reads email and password from the request and checks they are filled in.
function readCredentials(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!email || !password) return { error: 'Enter both your email and password.' };
  return { email, password };
}

module.exports = (db) => {
  const router = express.Router();

  // Slow down password guessing: 20 failed attempts per 15 minutes per IP.
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    skipSuccessfulRequests: true,
    message: { error: 'Too many attempts. Please wait 15 minutes and try again.' },
  });

  router.post('/signup', limiter, async (req, res) => {
    const { email, password, error } = readCredentials(req.body);
    if (error) return res.status(400).json({ error });
    if (email.length > 254 || email.includes('\0') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    // bcrypt only reads the first 72 bytes of a password.
    if (password.length < 8 || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ error: 'Password must be 8 to 72 characters.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    // ON CONFLICT handles duplicates safely, even two sign-ups at the same moment.
    const { rows } = await db.query(
      `INSERT INTO users (email, password_hash) VALUES ($1, $2)
       ON CONFLICT (email) DO NOTHING RETURNING id`,
      [email, passwordHash]
    );
    if (!rows[0]) {
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }
    await startSession(db, res, rows[0].id);
    res.status(201).json({ email });
  });

  router.post('/login', limiter, async (req, res) => {
    const { email, password, error } = readCredentials(req.body);
    if (error) return res.status(400).json({ error });

    const { rows } = email.includes('\0')
      ? { rows: [] }
      : await db.query('SELECT id, password_hash FROM users WHERE email = $1', [email]);
    const ok = await bcrypt.compare(password, rows[0]?.password_hash ?? DUMMY_HASH);
    // Same message for both cases, so nobody can discover which emails exist.
    if (!rows[0] || !ok) return res.status(401).json({ error: 'Wrong email or password.' });

    await startSession(db, res, rows[0].id);
    res.json({ email });
  });

  router.post('/logout', async (req, res) => {
    await endSession(db, req, res);
    res.status(204).end();
  });

  router.get('/me', (req, res) => {
    if (!req.user) return res.status(401).json({ error: 'Please log in.' });
    res.json({ email: req.user.email });
  });

  return router;
};
