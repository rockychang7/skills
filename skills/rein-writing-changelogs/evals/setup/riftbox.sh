# riftbox: released 1.4.3 (tag v1.4.3), then four commits up to the files in evals/files/riftbox.
set -e
F=$(mktemp -d); cp -r riftbox "$F/"
sed -i 's/"electron": "\^33.2.0"/"electron": "^32.1.0"/' riftbox/package.json
rm riftbox/src/main/windows/main.js
cat > riftbox/src/main/index.js <<'X'
const { app, BrowserWindow } = require("electron");
const { watchChampSelect } = require("./automation/champ-select");

function createMainWindow() {
  return new BrowserWindow({ width: 1100, height: 720, show: true });
}

app.whenReady().then(() => {
  createMainWindow();
  watchChampSelect();
});
X
cat > riftbox/src/main/automation/champ-select.js <<'X'
let queueing = false;

function onChampSelectEnded() {
  // matchmaking goes on after champion select ends
}

function watchChampSelect() {
  queueing = true;
}

module.exports = { watchChampSelect, onChampSelectEnded, isQueueing: () => queueing };
X
cat > riftbox/.github/workflows/release.yml <<'X'
name: release
on:
  push:
    tags: ["v*"]
jobs:
  build:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npm run build
X
git init -q; git add -A; git commit -q -m "chore: 发布 1.4.3"; git tag -a v1.4.3 -m "v1.4.3"
cp "$F/riftbox/src/main/automation/champ-select.js" riftbox/src/main/automation/
git commit -q -am "fix: 英雄选择阶段秒退后不再继续自动匹配"
cp "$F/riftbox/package.json" riftbox/
git commit -q -am "chore(deps): electron 32.1.0 -> 33.2.0"
cp "$F/riftbox/src/main/index.js" riftbox/src/main/; cp -r "$F/riftbox/src/main/windows" riftbox/src/main/
git add -A; git commit -q -m "refactor: 拆分窗口管理模块"
cp "$F/riftbox/.github/workflows/release.yml" riftbox/.github/workflows/
git commit -q -am "ci: 发布流程改用 pnpm"
rm -rf "$F"
git diff --quiet HEAD
