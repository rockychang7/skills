const express = require('express');
const { listPosts, readPost } = require('./posts');
const comments = require('./comments');
const auth = require('./auth');
const app = express();
app.use(express.json());
app.get('/', (req, res) => res.send(listPosts().map((p) => `<a href="/p/${p.slug}">${p.title}</a>`).join('<br>')));
app.get('/p/:slug', (req, res) => {
  const post = readPost(req.params.slug);
  if (!post) return res.status(404).send('not found');
  res.send(post.html + comments.render(req.params.slug));
});
app.post('/p/:slug/comments', comments.create);
app.post('/admin/login', auth.login);
app.delete('/admin/comments/:id', auth.requireAuthor, comments.remove);
app.get('/rss.xml', (req, res) => res.type('xml').send(require('./rss')(listPosts())));
app.listen(process.env.PORT || 3000);
