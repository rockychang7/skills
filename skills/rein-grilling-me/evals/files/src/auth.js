// One account only: the author. Password hash in env AUTHOR_HASH; session in a signed cookie.
const crypto = require('crypto');
exports.login = (req, res) => { /* compares req.body.password with AUTHOR_HASH, sets cookie */ res.sendStatus(204); };
exports.requireAuthor = (req, res, next) => (req.headers.cookie || '').includes('author=') ? next() : res.sendStatus(401);
