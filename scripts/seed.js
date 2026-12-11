// Creates (or resets) the judges' test account with sample lists.
//
//   Local:  npm run seed                (stop the server first)
//   Live:   DATABASE_URL="..." SEED_PASSWORD="..." npm run seed
const bcrypt = require('bcryptjs');
const { createDb } = require('../server/db');

const EMAIL = 'judge@example.com';
const PASSWORD = process.env.SEED_PASSWORD || 'JudgeDemo123!';

const LISTS = {
  'Groceries': [['Milk', false], ['Bread', false], ['Eggs', true], ['Coffee', true]],
  'Launch checklist': [['Deploy the app', true], ['Write the README', false], ['Share the repo', false]],
};

async function main() {
  const db = await createDb();
  // Deleting the old account also removes its lists and items.
  await db.query('DELETE FROM users WHERE email = $1', [EMAIL]);
  const { rows: [user] } = await db.query(
    'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
    [EMAIL, await bcrypt.hash(PASSWORD, 12)]);

  for (const [name, items] of Object.entries(LISTS)) {
    const { rows: [list] } = await db.query(
      'INSERT INTO lists (user_id, name) VALUES ($1, $2) RETURNING id', [user.id, name]);
    for (const [text, done] of items) {
      await db.query('INSERT INTO items (list_id, text, done) VALUES ($1, $2, $3)',
        [list.id, text, done]);
    }
  }
  await db.close();
  console.log(`Test account ready: ${EMAIL} / ${PASSWORD}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
