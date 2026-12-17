module.exports = (posts) => `<?xml version="1.0"?><rss><channel>${posts.map((p) => `<item><title>${p.title}</title></item>`).join('')}</channel></rss>`;
