// Database connection.
//
// - If DATABASE_URL is set we use a real PostgreSQL server (production).
// - If it is not set we use PGlite, a small Postgres that runs inside Node,
//   so teammates can run the app without installing a database.
//
// Both give us the same `db.query(sql, params)` function.
const fs = require('node:fs');
const path = require('node:path');

const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

async function createDb({ inMemory = false } = {}) {
  const url = process.env.DATABASE_URL;

  if (url && !inMemory) {
    const { Pool } = require('pg');
    // Hosted databases need TLS: keep "?sslmode=require" on the URL.
    const pool = new Pool({ connectionString: url });
    // Without this handler, a dropped idle connection would crash the server.
    pool.on('error', (err) => console.error('Database connection error:', err.message));
    await pool.query(schema); // safe to run on every start (IF NOT EXISTS)
    return { query: (sql, params) => pool.query(sql, params), close: () => pool.end() };
  }

  // Never silently use the local database in production: data would be lost.
  if (process.env.NODE_ENV === 'production') {
    throw new Error('DATABASE_URL must be set in production');
  }

  const { PGlite } = require('@electric-sql/pglite');
  const lite = new PGlite(inMemory ? undefined : path.join(__dirname, '..', '.data'));
  await lite.exec(schema);
  return { query: (sql, params) => lite.query(sql, params), close: () => lite.close() };
}

module.exports = { createDb };
