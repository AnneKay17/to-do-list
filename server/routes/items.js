// Edit, tick off and delete single items.  Mounted at /api/items
//
// SECURITY RULE: items have no owner column, so each query checks that the
// item's list belongs to the logged-in user.
const express = require('express');
const { cleanText, toId } = require('../validate');

const NOT_FOUND = { error: 'Item not found.' };

module.exports = (db) => {
  const router = express.Router();

  // Accepts { text }, { done }, or both.
  router.patch('/:id', async (req, res) => {
    const { text, done } = req.body ?? {};
    const newText = text === undefined ? null : cleanText(text, 500);
    if (text !== undefined && !newText) {
      return res.status(400).json({ error: 'Enter the item text (up to 500 characters).' });
    }
    if (done !== undefined && typeof done !== 'boolean') {
      return res.status(400).json({ error: '"done" must be true or false.' });
    }
    // COALESCE keeps the old value when a field was not sent.
    const { rows } = await db.query(
      `UPDATE items SET text = COALESCE($1, text), done = COALESCE($2, done)
        WHERE id = $3 AND list_id IN (SELECT id FROM lists WHERE user_id = $4)
        RETURNING id, text, done`,
      [newText, done ?? null, toId(req.params.id), req.user.id]);
    if (!rows[0]) return res.status(404).json(NOT_FOUND);
    res.json(rows[0]);
  });

  router.delete('/:id', async (req, res) => {
    const { rows } = await db.query(
      `DELETE FROM items
        WHERE id = $1 AND list_id IN (SELECT id FROM lists WHERE user_id = $2)
        RETURNING id`,
      [toId(req.params.id), req.user.id]);
    if (!rows[0]) return res.status(404).json(NOT_FOUND);
    res.status(204).end();
  });

  return router;
};
