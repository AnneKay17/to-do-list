// Lists, and adding or viewing the items in a list.  Mounted at /api/lists
//
// SECURITY RULE: every query filters by req.user.id. Someone else's list
// behaves exactly like a list that does not exist (404).
const express = require('express');
const { cleanText, toId } = require('../validate');

const NOT_FOUND = { error: 'List not found.' };
const BAD_NAME = { error: 'Enter a list name (up to 100 characters).' };
const BAD_ITEM = { error: 'Enter the item text (up to 500 characters).' };

module.exports = (db) => {
  const router = express.Router();

  const ownsList = async (listId, userId) => {
    const { rows } = await db.query(
      'SELECT 1 FROM lists WHERE id = $1 AND user_id = $2', [listId, userId]);
    return rows.length > 0;
  };

  // All of my lists, each with its number of open items.
  router.get('/', async (req, res) => {
    const { rows } = await db.query(
      `SELECT lists.id, lists.name,
              COUNT(items.id) FILTER (WHERE NOT items.done)::int AS "openCount"
         FROM lists LEFT JOIN items ON items.list_id = lists.id
        WHERE lists.user_id = $1
        GROUP BY lists.id
        ORDER BY lists.id`,
      [req.user.id]);
    res.json(rows);
  });

  router.post('/', async (req, res) => {
    const name = cleanText(req.body?.name, 100);
    if (!name) return res.status(400).json(BAD_NAME);
    const { rows } = await db.query(
      'INSERT INTO lists (user_id, name) VALUES ($1, $2) RETURNING id, name',
      [req.user.id, name]);
    res.status(201).json({ ...rows[0], openCount: 0 });
  });

  router.patch('/:id', async (req, res) => {
    const name = cleanText(req.body?.name, 100);
    if (!name) return res.status(400).json(BAD_NAME);
    const { rows } = await db.query(
      'UPDATE lists SET name = $1 WHERE id = $2 AND user_id = $3 RETURNING id, name',
      [name, toId(req.params.id), req.user.id]);
    if (!rows[0]) return res.status(404).json(NOT_FOUND);
    res.json(rows[0]);
  });

  router.delete('/:id', async (req, res) => {
    const { rows } = await db.query(
      'DELETE FROM lists WHERE id = $1 AND user_id = $2 RETURNING id',
      [toId(req.params.id), req.user.id]);
    if (!rows[0]) return res.status(404).json(NOT_FOUND);
    res.status(204).end();
  });

  router.get('/:id/items', async (req, res) => {
    const listId = toId(req.params.id);
    if (!(await ownsList(listId, req.user.id))) return res.status(404).json(NOT_FOUND);
    // Open items first, done items at the bottom.
    const { rows } = await db.query(
      'SELECT id, text, done FROM items WHERE list_id = $1 ORDER BY done, id', [listId]);
    res.json(rows);
  });

  router.post('/:id/items', async (req, res) => {
    const text = cleanText(req.body?.text, 500);
    if (!text) return res.status(400).json(BAD_ITEM);
    const listId = toId(req.params.id);
    if (!(await ownsList(listId, req.user.id))) return res.status(404).json(NOT_FOUND);
    const { rows } = await db.query(
      'INSERT INTO items (list_id, text) VALUES ($1, $2) RETURNING id, text, done',
      [listId, text]);
    res.status(201).json(rows[0]);
  });

  // Stretch goal: "Clear completed" removes all done items in one go.
  router.delete('/:id/completed', async (req, res) => {
    const listId = toId(req.params.id);
    if (!(await ownsList(listId, req.user.id))) return res.status(404).json(NOT_FOUND);
    await db.query('DELETE FROM items WHERE list_id = $1 AND done', [listId]);
    res.status(204).end();
  });

  return router;
};
