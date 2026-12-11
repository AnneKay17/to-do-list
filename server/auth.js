// Sessions: how we remember who is logged in.
//
// On login we create a long random token and put it in a cookie.
// The database stores only a hash of it, so a leaked database
// cannot be used to hijack anyone's session.
const crypto = require('node:crypto');

const COOKIE = 'session';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const hash = (token) => crypto.createHash('sha256').update(token).digest('hex');

const cookieOptions = () => ({
  httpOnly: true,                                 // JavaScript cannot read it
  sameSite: 'lax',                                // not sent by other sites' forms
  secure: process.env.NODE_ENV === 'production',  // HTTPS only when live
  path: '/',
});

async function startSession(db, res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + MAX_AGE_MS);
  await db.query('DELETE FROM sessions WHERE expires_at < now()'); // tidy up
  await db.query(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
    [hash(token), userId, expires]
  );
  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: MAX_AGE_MS });
}

async function endSession(db, req, res) {
  const token = req.cookies[COOKIE];
  if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [hash(token)]);
  res.clearCookie(COOKIE, cookieOptions());
}

// Middleware: sets req.user when the request has a valid session cookie.
const loadUser = (db) => async (req, res, next) => {
  const token = req.cookies[COOKIE];
  if (token) {
    const { rows } = await db.query(
      `SELECT users.id, users.email FROM sessions
         JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = $1 AND sessions.expires_at > now()`,
      [hash(token)]
    );
    req.user = rows[0];
  }
  next();
};

// Middleware: blocks API requests from anyone who is not logged in.
function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please log in.' });
  next();
}

module.exports = { startSession, endSession, loadUser, requireUser };
