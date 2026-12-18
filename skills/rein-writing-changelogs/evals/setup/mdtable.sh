# mdtable: released 1.3.0 (tag v1.3.0), then five commits up to the files in evals/files/mdtable.
set -e
F=$(mktemp -d); cp -r mdtable "$F/"
cat > mdtable/package.json <<'X'
{
  "name": "mdtable",
  "version": "1.3.0",
  "description": "Turn CSV into a Markdown table",
  "bin": { "mdtable": "src/cli.js" },
  "engines": { "node": ">=14" },
  "dependencies": { "csv-parse": "^5.5.6" },
  "license": "MIT"
}
X
rm mdtable/src/table.js
cat > mdtable/src/cli.js <<'X'
#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";

const cell = (s) => String(s).replace(/\|/g, "\\|");

function render(rows, { header = false } = {}) {
  if (rows.length === 0) return "";
  const width = Math.max(...rows.map((r) => r.length));
  const line = (r) => "| " + Array.from({ length: width }, (_, k) => cell(r[k] ?? "")).join(" | ") + " |";
  const head = header ? rows[0] : Array.from({ length: width }, () => "");
  const body = header ? rows.slice(1) : rows;
  const sep = "| " + Array.from({ length: width }, () => "---").join(" | ") + " |";
  return [line(head), sep, ...body.map(line)].join("\n");
}

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const header = args.includes("--header");
const text = readFileSync(file ?? 0, "utf8");
const rows = parse(text);
console.log(render(rows, { header }));
X
git init -q; git add -A; git commit -q -m "chore: release 1.3.0"; git tag -a v1.3.0 -m "1.3.0"
cat > mdtable/src/cli.js <<'X'
#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";

const MARK = { left: ":---", center: ":---:", right: "---:" };
const cell = (s) => String(s).replace(/\|/g, "\\|");

function render(rows, { header = false, align = "left" } = {}) {
  if (rows.length === 0) return "";
  const width = Math.max(...rows.map((r) => r.length));
  const line = (r) => "| " + Array.from({ length: width }, (_, k) => cell(r[k] ?? "")).join(" | ") + " |";
  const head = header ? rows[0] : Array.from({ length: width }, () => "");
  const body = header ? rows.slice(1) : rows;
  const sep = "| " + Array.from({ length: width }, () => MARK[align]).join(" | ") + " |";
  return [line(head), sep, ...body.map(line)].join("\n");
}

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const header = args.includes("--header");
const i = args.indexOf("--align");
const align = i >= 0 ? args[i + 1] : "left";
if (!["left", "center", "right"].includes(align)) {
  console.error(`--align takes left, center or right, not ${align}`);
  process.exit(2);
}
const text = readFileSync(file ?? 0, "utf8");
const rows = parse(text);
console.log(render(rows, { header, align }));
X
git commit -q -am "feat: add --align option (left, center, right)"
sed -i 's/const rows = parse(text);/const rows = parse(text, { skip_empty_lines: true });/' mdtable/src/cli.js
git commit -q -am "fix: skip empty lines instead of printing empty rows"
sed -i 's/"node": ">=14"/"node": ">=18"/' mdtable/package.json
git commit -q -am "chore: require Node 18"
cp "$F/mdtable/src/cli.js" "$F/mdtable/src/table.js" mdtable/src/
git add -A; git commit -q -m "refactor: split table rendering into its own module"
cp "$F/mdtable/package.json" mdtable/
git commit -q -am "build(deps): bump csv-parse from 5.5.6 to 6.0.0"
rm -rf "$F"
git diff --quiet HEAD
