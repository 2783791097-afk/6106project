const express = require('express');
const router = express.Router();
// Starter-only in-memory store. Replace with Supabase/PostgreSQL before final submission.
const records = [];
router.get('/', (_req, res) => res.json({ data: records }));
router.get('/:id', (req, res) => {
  const item = records.find(x => x.id === req.params.id);
  return item ? res.json({ data: item }) : res.status(404).json({ error: 'Order metadata not found' });
});
router.post('/', (req, res) => {
  const { id, client, freelancer, description } = req.body || {};
  if (!id || !client || !freelancer || !description) return res.status(400).json({ error: 'id, client, freelancer and description are required' });
  if (records.some(x => x.id === String(id))) return res.status(409).json({ error: 'Order metadata already exists' });
  const item = { id: String(id), client, freelancer, description, createdAt: new Date().toISOString() };
  records.push(item);
  return res.status(201).json({ data: item });
});
router.post('/:id/work', (req, res) => {
  const item = records.find(x => x.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Order metadata not found' });
  if (!req.body?.workURI) return res.status(400).json({ error: 'workURI is required' });
  item.workURI = req.body.workURI; item.updatedAt = new Date().toISOString();
  return res.json({ data: item });
});
module.exports = router;
