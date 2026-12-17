const Database = require('better-sqlite3');
const db = new Database(process.env.DB || 'data/inkpond.db');
db.exec('CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY, slug TEXT, name TEXT, body TEXT, created_at TEXT)');
exports.render = (slug) => db.prepare('SELECT * FROM comments WHERE slug = ?').all(slug).map((c) => `<p>${c.name}: ${c.body}</p>`).join('');
exports.create = (req, res) => { db.prepare('INSERT INTO comments (slug, name, body, created_at) VALUES (?, ?, ?, datetime())').run(req.params.slug, req.body.name, req.body.body); res.sendStatus(201); };
exports.remove = (req, res) => { db.prepare('DELETE FROM comments WHERE id = ?').run(req.params.id); res.sendStatus(204); };
