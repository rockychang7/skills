# notedeck: released 0.6.2 (tag v0.6.2), then four commits up to the files in evals/files/notedeck.
set -e
F=$(mktemp -d); cp -r notedeck "$F/"
sed -i 's/"marked": "\^14.1.0"/"marked": "^12.0.2"/' notedeck/package.json
rm notedeck/src/export.js notedeck/test/export.test.js
cat > notedeck/src/cli.js <<'X'
#!/usr/bin/env node
import { preview } from "./preview.js";

const [cmd, file] = process.argv.slice(2);
if (cmd === "preview") preview(file);
else { console.error("usage: deck preview <file>"); process.exitCode = 2; }
X
cat > notedeck/src/preview.js <<'X'
import { readFileSync } from "node:fs";
import { marked } from "marked";

export function preview(file) {
  const html = marked.parse(readFileSync(file, "utf8"));
  console.log(`<div class="card">${html}</div>`);
}
X
git init -q; git add -A; git commit -q -m "chore: 发布 0.6.2"; git tag -a v0.6.2 -m "0.6.2"
cp "$F/notedeck/src/cli.js" "$F/notedeck/src/export.js" notedeck/src/
git add -A; git commit -q -m "feat: 新增 deck export --pdf，把整套卡片导出成 PDF"
cp "$F/notedeck/src/preview.js" notedeck/src/
git commit -q -am "fix: 卡片里有表格时预览不再错位"
cp "$F/notedeck/package.json" notedeck/
git commit -q -am "chore(deps): marked 12.0.2 -> 14.1.0"
mkdir -p notedeck/test; cp "$F/notedeck/test/export.test.js" notedeck/test/
git add -A; git commit -q -m "test: 补导出的单元测试"
rm -rf "$F"
git diff --quiet HEAD
