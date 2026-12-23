// A workspace is one user's missions, sessions, free hours and notes.
// `rev` goes up on every save. A save made from an old copy is refused, so
// two open devices cannot silently overwrite each other.
const express = require('express');
const { HttpError, wrap } = require('../middleware/errors');
const limits = require('../middleware/limits');
const cleanWorkspace = require('../validators/workspace');

module.exports = ({ store }) => {
  const router = express.Router();

  router.get('/', wrap(async (req, res) => {
    res.json({ success: true, ...(await store.getWorkspace(req.user.id)) });
  }));

  router.put('/', limits.save(), wrap(async (req, res) => {
    const rev = req.body?.rev;
    if (!Number.isInteger(rev)) throw new HttpError(400, 'Could not save: the version is missing.');
    const saved = await store.saveWorkspace(req.user.id, rev, cleanWorkspace(req.body.data));
    if (!saved) throw new HttpError(409, 'Your data changed on another device.');
    res.json({ success: true, rev: saved.rev });
  }));

  return router;
};
