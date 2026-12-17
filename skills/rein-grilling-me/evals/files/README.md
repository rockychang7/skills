# inkpond

自己搭的小博客。文章是 `posts/` 下的 Markdown，评论存在 SQLite（`data/inkpond.db`）。
有登录（只有作者一个账号，用来写文章、删评论），读者不用登录。

- 部署：一台 2 核 4G 的云服务器，pm2 跑着
- 每月访问大概 3 万 UV，订阅 RSS 的约 800 人
