const express = require('express');
const { HttpError, wrap } = require('../middleware/errors');
const limits = require('../middleware/limits');

module.exports = ({ ai }) => {
  const router = express.Router();

  router.post('/breakdown', limits.ai(), wrap(async (req, res) => {
    if (!ai) throw new HttpError(503, 'AI is not set up on this server.');
    const { name, details = '', hours } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.length > 200) throw new HttpError(400, 'Name the mission first.');
    if (typeof details !== 'string' || details.length > 3000) throw new HttpError(400, 'Keep the details under 3,000 characters.');
    if (typeof hours !== 'number' || !(hours >= 0.5 && hours <= 100)) throw new HttpError(400, 'Guess between 0.5 and 100 hours.');
    res.json({ success: true, steps: await ai.breakdown({ name: name.trim(), details: details.trim(), hours }) });
  }));

  return router;
};
