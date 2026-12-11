// Load environment variables from .env
require('dotenv').config();

// Entry point: connect to the database, then start the web server.
const { createDb } = require('./db');
const { createApp } = require('./app');

async function main() {
  const db = await createDb();
  const app = createApp(db);
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`To-do app running on http://localhost:${port}`));
}

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
