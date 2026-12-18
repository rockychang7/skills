# relay: released 0.7.0 as an annotated tag whose body is that version's notes, then four commits up to the files
# in evals/files/relay.
set -e
F=$(mktemp -d); cp -r relay "$F/"
sed -i 's/"yaml": "\^2.6.0"/"yaml": "^2.4.1"/' relay/package.json
rm relay/src/doctor.js
cat > relay/src/cli.js <<'X'
#!/usr/bin/env node
import { init } from "./init.js";

const [cmd, ...rest] = process.argv.slice(2);
const i = rest.indexOf("--host");
const host = i >= 0 ? rest[i + 1] : null;
if (cmd === "init") process.exitCode = init(process.cwd(), host);
else { console.error("usage: relay init --host claude|codex"); process.exitCode = 2; }
X
cat > relay/src/init.js <<'X'
import { mkdirSync } from "node:fs";
import { join } from "node:path";

export function init(project, host) {
  if (!host) { console.error("relay init needs --host claude or --host codex"); return 2; }
  mkdirSync(join(project, ".relay", host), { recursive: true });
  console.log(`connected ${host}`);
  return 0;
}
X
git init -q; git add -A; git commit -q -m "chore: release 0.7.0"
git tag -a v0.7.0 --cleanup=verbatim -m "## Added" -m "- \`relay init --host codex\` connects Codex as well as Claude Code." -m "## Fixed" -m "- \`relay init\` no longer fails when the project path has spaces."
cat > relay/src/cli.js <<'X'
#!/usr/bin/env node
import { init } from "./init.js";

const [cmd, ...rest] = process.argv.slice(2);
if (rest.includes("--host")) {
  console.error("--host is gone: relay finds your AI tools by itself. Run `relay init` without it.");
  process.exit(2);
}
if (cmd === "init") process.exitCode = init(process.cwd());
else { console.error("usage: relay init"); process.exitCode = 2; }
X
cat > relay/src/init.js <<'X'
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const TOOLS = { claude: ".claude", codex: ".codex" };

export function init(project) {
  for (const [name, dir] of Object.entries(TOOLS)) {
    if (existsSync(join(homedir(), dir))) {
      mkdirSync(join(project, ".relay", name), { recursive: true });
      console.log(`connected ${name}`);
    }
  }
  return 0;
}
X
git commit -q -am "feat!: REQ-38 remove --host; relay finds the AI tools by itself"
cp "$F/relay/src/cli.js" "$F/relay/src/doctor.js" relay/src/
git add -A; git commit -q -m "feat: REQ-41 add \`relay doctor\` to report a broken install"
cp "$F/relay/src/init.js" relay/src/
git commit -q -am "fix: REQ-44 no crash on an empty project"
cp "$F/relay/package.json" relay/
git commit -q -am "chore(deps): bump yaml from 2.4.1 to 2.6.0"
rm -rf "$F"
git diff --quiet HEAD
