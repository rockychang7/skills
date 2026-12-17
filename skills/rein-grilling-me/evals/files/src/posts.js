const fs = require('fs');
const path = require('path');
const { marked } = require('marked');
const DIR = path.join(__dirname, '..', 'posts');
exports.listPosts = () => fs.readdirSync(DIR).filter((f) => f.endsWith('.md')).map((f) => ({ slug: f.slice(0, -3), title: fs.readFileSync(path.join(DIR, f), 'utf8').split('\n')[0].replace(/^#\s*/, '') }));
exports.readPost = (slug) => {
  const f = path.join(DIR, slug + '.md');
  if (!fs.existsSync(f)) return null;
  return { html: marked(fs.readFileSync(f, 'utf8')) };
};
