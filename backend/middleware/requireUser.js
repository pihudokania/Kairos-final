const { HttpError, wrap } = require('./errors');
const { hashToken } = require('../services/credentials');

module.exports = (store) =>
  wrap(async (req, res, next) => {
    const [type, token] = (req.get('authorization') || '').split(' ');
    const user = type === 'Bearer' && token ? await store.findUserByToken(hashToken(token)) : null;
    if (!user) throw new HttpError(401, 'Please sign in again.');
    req.user = user;
    req.tokenHash = hashToken(token);
    next();
  });
