#!/usr/bin/env node
// skill.mjs: check, run, benchmark and trigger-test agent skills (folders with a SKILL.md).
// Node.js 18+, standard library only. Run `node skill.mjs --help`.

import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const WIN = process.platform === "win32";

const HELP = {
  main: `Usage: node skill.mjs <command> [options]

Commands:
  check <skill folder>...      Check structure and wording. Free; changes nothing.
  run [evals.json]             Run test cases in throwaway projects with Claude Code or Codex. Costs money.
  show <run folder>...         Print what each run did, to grade from. Free.
  benchmark <iteration folder> Sum up the graded runs of one iteration into benchmark.json. Free.
  triggers <queries.json>      Say each query in fresh sessions and report whether the skill loaded. Costs money.

Test files follow agentskills.io: evals/evals.json, grading.json, timing.json, benchmark.json.
Run \`node skill.mjs <command> --help\` for the options of one command.
Exit codes: 0 done (check: no errors), 1 problems found or a run failed, 2 wrong usage.`,

  check: `Usage: node skill.mjs check <skill folder>... [--json] [--strict]

Checks each folder's SKILL.md, the files it points to, and evals/evals.json if there is one. Every problem
names the file, the line and what to do.
  errors    the --- block does not parse; name missing, malformed, over 64 characters or not the folder's
            name; description missing or over 1024 characters; compatibility over 500 characters; a path
            in SKILL.md that does not exist; evals.json that does not parse, an eval with no id, prompt or
            expected_output, or a file or setup script it lists that does not exist.
  warnings  the description never says when to use the skill or what it is not for; no section for
            done-when, stop-and-ask or output (40 body lines and up); shouted words (MUST, NEVER, 务必,
            必须, 禁止...); fields only Claude Code reads; references that SKILL.md never points to, that
            point to other references, or that are long with no contents list; a body over 150 lines
            (over 500 is past the specification); an eval with no assertions yet.
  --json    print one JSON object instead of lines
  --strict  exit 1 on warnings too
Example: node skill.mjs check skills/writing-release-notes`,

  run: `Usage: node skill.mjs run [evals.json] (--skill <skill folder> | --without) [options]

Runs each eval in a new session, in a throwaway git project. evals.json (default: <skill>/evals/evals.json):
  {"skill_name": "my-skill", "evals": [{"id": 1, "name": "short-slug", "prompt": "what the user says",
    "expected_output": "what a good result looks like", "files": ["evals/files/..."],
    "setup": "evals/setup/....sh", "assertions": ["one checkable statement"],
    "followups": ["what the user says next"], "max_turns": 30, "timeout_seconds": 900}]}
name, setup, followups, max_turns and timeout_seconds are this script's additions. files and setup start
from the folder holding evals/; files land in the project at their path below evals/files/. setup is a .sh
(Git Bash) or .mjs script run in the project after the files are copied in, committing as skill-test: git
history, tags. When it makes the project's .git itself, the project is not committed again. Each run costs money.

  --skill <folder>       the skill to test                       side: with_skill
  --without              no skill: the baseline                  side: without_skill
  --side <name>          another side, e.g. old_skill with --skill <copy of the old version>
  --agent claude|codex   default claude
  --workspace <folder>   default: <system temp>/skill-runs/<skill name>-workspace
  --iteration <n>        default: the latest, or a new one when this side is already in it
  --runs <n>             runs per eval (default 1); more than 1 goes into run-1/, run-2/, ...
  --only <ids or names>  comma-separated
  --model, --effort      passed to the agent; --max-budget-usd (per turn) only to Claude Code
  --jobs <n>             runs at once (default 1)

Writes <workspace>/iteration-<n>/eval-<name or id>/<side>/: outputs/ (the project), timing.json,
grading.json (the assertions, to mark passed true or false with evidence), trace.jsonl, transcript.md,
run.json. Then grade, and run benchmark on the iteration folder.
Claude Code: sees none of your skills, plugins, settings or MCP servers; your CLAUDE.md is still read. A hook
blocks writing outside the run folder, shell commands naming your home folder or a path outside it, and
starting more sessions; TEMP, TMP and TMPDIR point to <run folder>/tmp, which it may write. Codex: a throwaway CODEX_HOME holding only your model and provider settings, and a
throwaway HOME, so none of your skills, AGENTS.md, MCP servers or memories; the workspace-write sandbox keeps
writes inside the project. The skill is installed in that CODEX_HOME's skills/, as a user-level skill.
Example: node skill.mjs run --skill skills/my-skill && node skill.mjs run skills/my-skill/evals/evals.json --without`,

  show: `Usage: node skill.mjs show <run or iteration folder>...

Prints what every run under the folders did, to grade from instead of what the reply says: per turn what the
user said, each tool call (shell commands, files written or edited, skills read), calls the test blocked and the
agent's reply (cut at 2000 characters; transcript.md has it whole); then the files changed in outputs/, the
commits and tags made in the run, and the files the agent left in the run's temp folder. Free.
Example: node skill.mjs show %TEMP%/skill-runs/my-skill-workspace/iteration-1/eval-rules-listed`,

  benchmark: `Usage: node skill.mjs benchmark <iteration folder>

Reads every grading.json and timing.json under the folder, fills in each grading.json's summary, and writes
benchmark.json: per side the pass rate, time and tokens (mean and stddev), and the delta of with_skill against
without_skill (or old_skill). Runs with an assertion not yet marked true or false are listed and left out;
then it exits 1.
Example: node skill.mjs benchmark %TEMP%/skill-runs/my-skill-workspace/iteration-1`,

  triggers: `Usage: node skill.mjs triggers <queries.json> --skill <skill folder> [options]

Says each query in fresh, read-only sessions and records whether the skill was loaded. A query's trigger rate
is the share of its runs that loaded the skill; a should-trigger query passes above 0.5, a should-not one
below. Costs money: one session per query and run.

queries.json: [{"query": "what a user would type", "should_trigger": true}, ...]
Keep train_queries.json and validation_queries.json apart: change the description on train failures only.
  --agent claude|codex   default claude
  --runs <n>             sessions per query (default 3)
  --description <text>   try another description; the skill folder is not changed
  --fixture <folder>     copied in as the project
  --out <folder>         default: <system temp>/skill-runs; results go in triggers-<skill>-<file>-<agent>-<n>/
  --model, --effort      passed to the agent; --max-budget-usd only to Claude Code
  --jobs <n>             sessions at once (default 4)
Writes results.json there and prints one line per query.`,
};

class UsageError extends Error {}

// ---------------------------------------------------------------- arguments

function parseArgs(argv, flags, values) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") { out.help = true; continue; }
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const key = eq > 0 ? a.slice(2, eq) : a.slice(2);
      if (flags.includes(key)) { out[key] = true; continue; }
      if (values.includes(key)) {
        const v = eq > 0 ? a.slice(eq + 1) : argv[++i];
        if (v === undefined) throw new UsageError(`--${key} needs a value.`);
        out[key] = v;
        continue;
      }
      throw new UsageError(`Unknown option ${a}.`);
    }
    out._.push(a);
  }
  return out;
}

function positiveInt(v, name, fallback) {
  if (v === undefined) return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new UsageError(`--${name} must be a whole number of 1 or more, not "${v}".`);
  return n;
}

// ---------------------------------------------------------------- frontmatter

function splitFrontmatter(text) {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  if (lines[0].trim() !== "---") return null;
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === "---");
  if (end < 0) return { unclosed: true, lines };
  return { lines, head: lines.slice(1, end), body: lines.slice(end + 1), bodyStart: end + 2 };
}

function closedDouble(t) {
  return t.length > 1 && /(^|[^\\])(\\\\)*"$/.test(t);
}

function scalar(raw) {
  raw = raw.trim();
  if (raw.startsWith("'")) {
    return raw.length > 1 && raw.endsWith("'")
      ? { value: raw.slice(1, -1).replace(/''/g, "'"), style: "single" }
      : { value: raw, style: "broken" };
  }
  if (raw.startsWith('"')) {
    try { return { value: JSON.parse(raw), style: "double" }; } catch { return { value: raw, style: "broken" }; }
  }
  if (raw.startsWith("[") && raw.endsWith("]")) {
    return { value: raw.slice(1, -1).split(",").map((s) => s.trim()).filter(Boolean).map((s) => scalar(s).value), style: "list" };
  }
  return { value: raw.replace(/\s+#.*$/, ""), style: "plain" };
}

// Reads the small YAML subset skill files use: top-level key: value, quoted strings, block scalars (| and >),
// flow lists ([a, b]), and one level of nested map or list. Reports what real YAML would choke on.
function readYaml(lines, firstLine = 1) {
  const fields = {};
  const problems = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const at = firstLine + i;
    const from = i;
    if (/^\s/.test(line)) {
      problems.push({ line: at, code: "frontmatter.indent", msg: "an indented line that belongs to no field. Indent only the lines under a field such as metadata:." });
      continue;
    }
    const m = line.match(/^([A-Za-z0-9_-]+):(?:[ \t]+(.*?))?[ \t]*$/);
    if (!m) {
      problems.push({ line: at, code: "frontmatter.line", msg: `cannot read "${line.trim().slice(0, 50)}". Write each field as key: value.` });
      continue;
    }
    const key = m[1];
    const raw = m[2] ?? "";
    const block = [];
    const take = () => {
      while (i + 1 < lines.length && (/^\s/.test(lines[i + 1]) || !lines[i + 1].trim())) block.push(lines[++i]);
      while (block.length && !block[block.length - 1].trim()) { block.pop(); i--; }
    };
    let value;
    let style;
    if (raw === "") {
      take();
      style = "map";
      if (block.length && block.every((b) => !b.trim() || /^\s+-(\s|$)/.test(b))) {
        value = block.filter((b) => b.trim()).map((b) => scalar(b.replace(/^\s+-\s*/, "")).value);
      } else {
        value = {};
        for (const b of block) {
          const mm = b.match(/^\s+([A-Za-z0-9_-]+):(?:[ \t]+(.*?))?[ \t]*$/);
          if (mm) value[mm[1]] = scalar(mm[2] ?? "").value;
        }
      }
    } else if (/^[|>][+-]?\d*$/.test(raw)) {
      take();
      style = "block";
      const used = block.filter((b) => b.trim());
      const indent = used.length ? Math.min(...used.map((b) => b.match(/^\s*/)[0].length)) : 0;
      const parts = block.map((b) => b.slice(indent));
      value = raw[0] === "|" ? parts.join("\n") : parts.join(" ").replace(/\s+/g, " ").trim();
    } else if (raw.startsWith('"')) {
      let t = raw;
      while (!closedDouble(t) && i + 1 < lines.length && /^\s/.test(lines[i + 1])) t += " " + lines[++i].trim();
      try {
        value = JSON.parse(t);
        style = "double";
      } catch {
        value = t.replace(/^"|"$/g, "");
        style = "broken";
        problems.push({ line: at, code: `${key}.quotes`, msg: `${key} is in double quotes but does not parse. Write each " inside it as \\" and each \\ as \\\\.` });
      }
    } else {
      ({ value, style } = scalar(raw));
      if (style === "broken") {
        problems.push({ line: at, code: `${key}.quotes`, msg: `${key} opens a single quote it never closes. Write each ' inside it as ''.` });
      } else if (style === "plain") {
        if (/:\s|:$/.test(raw)) {
          problems.push({ line: at, code: `${key}.colon`, msg: `${key} has ": " in a value without quotes, which breaks YAML: the skill then loads with no ${key}. Put the value in double quotes.` });
        } else if (/\s#/.test(raw)) {
          problems.push({ line: at, code: `${key}.comment`, msg: `" #" in a value without quotes starts a comment and cuts ${key} there. Put the value in double quotes.` });
        } else if (/^[{*&!%@`]|^[?-]\s/.test(raw)) {
          problems.push({ line: at, code: `${key}.indicator`, msg: `${key} starts with a character YAML reads specially. Put the value in double quotes.` });
        }
      }
    }
    if (fields[key]) problems.push({ line: at, code: "frontmatter.duplicate", msg: `${key} appears twice; tools keep only one. Remove the other.` });
    fields[key] = { value, line: at, style, from, to: i };
  }
  return { fields, problems };
}

// ---------------------------------------------------------------- check

const SPEC_KEYS = new Set(["name", "description", "license", "compatibility", "metadata", "allowed-tools"]);
const CLAUDE_KEYS = new Set([
  "when_to_use", "argument-hint", "arguments", "disable-model-invocation", "user-invocable", "disallowed-tools",
  "model", "effort", "context", "agent", "background", "hooks", "paths", "shell",
]);
const USE_WHEN = /\buse (?:it |this(?: skill)? )?(?:when|whenever|for)\b|\bwhen (?:the )?user\b|用于|使用场景|什么时候用|时使用/i;
const NOT_FOR = /\bnot for\b|\bnot when\b|\bdo not use\b|\bdon'?t use\b|不用于|不适用|不要用/i;
const HEADINGS = [
  ["done", /done when|definition of done|complet|finished when|完成标准|做到什么算完|算完成|验收/i,
    "no section says when the work is done. Add a 'Done when' list the agent can check, near the top."],
  ["stop", /\bstop\b|\bask\b|停下|问用户|什么时候问|要问/i,
    "no section says when to stop and ask the user. Add one if any step needs the user's decision."],
  ["output", /\boutput\b|hand ?over|deliver|\breport\b|输出|交付|交给用户|回复/i,
    "no section says what the agent hands over. Add an 'Output' section: what the reply or the files look like."],
];
const SMALL_BODY = 40; // body lines below which the done / stop / output section warnings stay quiet
const SHOUT = /\b(?:MUST|NEVER|ALWAYS|CRITICAL|IMPORTANT|REQUIRED)\b|务必|硬性要求|绝对不|一定要|严禁|必须|禁止/g;
const PATH_REF = /(?<![\w./\\-])((?:references|scripts|assets|agents)\/[^\s`'"()<>[\]{},;:*|]+)/g;
const MD_LINK = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out.sort();
}

function tokens(text) {
  let ascii = 0;
  let other = 0;
  for (const ch of text) (ch.charCodeAt(0) < 128 ? ascii++ : other++);
  return Math.round(ascii / 4 + other);
}

function checkSkill(target) {
  let dir = resolve(target);
  if (existsSync(dir) && statSync(dir).isFile()) dir = dirname(dir);
  const report = { dir: target, name: null, errors: [], warnings: [], stats: {} };
  const add = (level, file, line, code, message) =>
    report[level === "error" ? "errors" : "warnings"].push({ file, line, code, message });
  const file = join(dir, "SKILL.md");
  if (!existsSync(file)) {
    add("error", "SKILL.md", 0, "skill.missing", "no SKILL.md in this folder. A skill is a folder with a SKILL.md at its top.");
    return report;
  }
  const text = readFileSync(file, "utf8");
  const fm = splitFrontmatter(text);
  if (!fm) {
    add("error", "SKILL.md", 1, "frontmatter.missing", "line 1 is not ---. Start the file with a --- block holding name and description; without it, tools read the whole file as the body.");
    return report;
  }
  if (fm.unclosed) {
    add("error", "SKILL.md", 1, "frontmatter.unclosed", "the --- block at the top is never closed. Add a line with only --- after the last field.");
    return report;
  }
  const { fields, problems } = readYaml(fm.head, 2);
  for (const p of problems) add("error", "SKILL.md", p.line, p.code, p.msg);

  const folder = basename(dir);
  const name = fields.name?.value;
  if (typeof name !== "string" || !name) {
    add("error", "SKILL.md", fields.name?.line || 1, "name.missing", `no name. Add name: ${folder} (the folder's name).`);
  } else {
    report.name = name;
    const at = fields.name.line;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) add("error", "SKILL.md", at, "name.format", `name "${name}" may use only lowercase letters, digits and single hyphens, not at either end.`);
    if (name.length > 64) add("error", "SKILL.md", at, "name.long", `name has ${name.length} characters; the limit is 64.`);
    if (name !== folder) add("error", "SKILL.md", at, "name.folder", `name "${name}" differs from the folder "${folder}". Make them the same: tools find a skill by its folder and show it by its name.`);
    if (/anthropic|claude/.test(name)) add("warning", "SKILL.md", at, "name.reserved", `the name contains "anthropic" or "claude"; claude.ai and the Skills API refuse such names.`);
  }

  const d = fields.description;
  const desc = typeof d?.value === "string" ? d.value.trim() : "";
  if (!desc) {
    add("error", "SKILL.md", d?.line || 1, "description.missing", "no description. Add one: what the skill does, when to use it, what it is not for. Agents decide from it whether to load the skill.");
  } else {
    const at = d.line;
    if (desc.length > 1024) add("error", "SKILL.md", at, "description.long", `the description has ${desc.length} characters; the limit is 1024. Cut summaries of the steps or rules first: they belong in the body.`);
    const extra = typeof fields.when_to_use?.value === "string" ? fields.when_to_use.value.length : 0;
    if (desc.length + extra > 1536) add("warning", "SKILL.md", at, "description.listing", `description and when_to_use have ${desc.length + extra} characters together; Claude Code cuts the listing at 1536.`);
    // A CJK character carries about as much as two Latin letters.
    const width = [...desc].reduce((n, ch) => n + (ch.charCodeAt(0) > 0x2e7f ? 2 : 1), 0);
    if (width < 50) add("warning", "SKILL.md", at, "description.short", `the description has only ${desc.length} characters. Say when to use the skill, in the words a user would say.`);
    if (!USE_WHEN.test(desc)) add("warning", "SKILL.md", at, "description.use-when", `the description never says when to use the skill. Add "Use when ..." with the situations and the words a user would say.`);
    if (!NOT_FOR.test(desc)) add("warning", "SKILL.md", at, "description.not-for", `the description never says what the skill is not for. Add "Not for ..." naming the nearest tasks or skills, so a similar request goes elsewhere.`);
    if (/[<>]/.test(desc)) add("warning", "SKILL.md", at, "description.angle", "the description has < or >; Claude Code shows them as &lt; and &gt;.");
  }
  const compat = fields.compatibility?.value;
  if (typeof compat === "string" && compat.length > 500) add("error", "SKILL.md", fields.compatibility.line, "compatibility.long", `compatibility has ${compat.length} characters; the limit is 500.`);
  for (const [k, f] of Object.entries(fields)) {
    if (SPEC_KEYS.has(k)) continue;
    if (CLAUDE_KEYS.has(k)) add("warning", "SKILL.md", f.line, "field.claude-only", `${k} is read only by Claude Code: Codex ignores it, and the claude.ai upload and the Skills API refuse it. Keep it only if the skill is for Claude Code alone.`);
    else add("warning", "SKILL.md", f.line, "field.unknown", `no tool reads "${k}". Move it under metadata, or remove it.`);
  }

  const body = fm.body;
  let last = body.length;
  while (last > 0 && !body[last - 1].trim()) last--;
  const bodyLines = last;
  if (bodyLines > 500) add("warning", "SKILL.md", fm.bodyStart, "body.long", `the body has ${bodyLines} lines, over the 500 the specification recommends. Move what only some runs need into references/ and say when to read each file.`);
  else if (bodyLines > 150) add("warning", "SKILL.md", fm.bodyStart, "body.long", `the body has ${bodyLines} lines, over 150. Every line is read each time the skill loads; move what only some runs need into references/.`);

  const headings = [];
  const shouts = [];
  const seen = new Set();
  let fence = false;
  body.forEach((line, i) => {
    const at = fm.bodyStart + i;
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; return; }
    if (fence) return;
    const h = line.match(/^#{1,6}\s+(.*)$/);
    if (h) headings.push(h[1]);
    const prose = line.replace(/`[^`]*`/g, "");
    const s = prose.match(SHOUT);
    if (s) shouts.push({ at, words: s });
    if (/(?:references|scripts|assets)\\\w/.test(line)) add("warning", "SKILL.md", at, "path.backslash", "a path written with backslashes. Use forward slashes: they work on every system.");
    const refs = [];
    for (const m of line.matchAll(MD_LINK)) {
      const t = m[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(t) || t.startsWith("#")) continue;
      let p = t.split("#")[0];
      try { p = decodeURI(p); } catch { /* keep as written */ }
      if (p) refs.push(p);
    }
    for (const m of line.matchAll(PATH_REF)) refs.push(m[1].replace(/[.)]+$/, ""));
    for (const p of refs) {
      if (seen.has(p)) continue;
      seen.add(p);
      if (!existsSync(join(dir, p))) add("error", "SKILL.md", at, "link.missing", `${p} does not exist in the skill folder. Fix the path, or create the file.`);
    }
  });
  // A small skill is fine without these sections; warning about them only pushes it to grow.
  if (bodyLines >= SMALL_BODY) {
    for (const [key, re, msg] of HEADINGS) {
      if (!headings.some((h) => re.test(h))) add("warning", "SKILL.md", 0, "body." + key, msg);
    }
  }
  const shouted = shouts.reduce((n, s) => n + s.words.length, 0);
  if (shouted >= 3) {
    const words = [...new Set(shouts.flatMap((s) => s.words))].join(", ");
    add("warning", "SKILL.md", shouts[0].at, "body.shouting", `${shouted} shouted words (${words}) on lines ${shouts.map((s) => s.at).join(", ")}. Say why in a clause instead; keep a hard word only for a rule agents break under pressure.`);
  }

  const refDir = join(dir, "references");
  if (existsSync(refDir) && statSync(refDir).isDirectory()) {
    for (const f of walk(refDir)) {
      const rel = "references/" + relative(refDir, f).replace(/\\/g, "/");
      if (!text.includes(rel)) add("warning", rel, 0, "reference.unlinked", `SKILL.md never points to ${rel}. Say when to read it ("When ..., read ${rel}"), or delete it.`);
      if (!/\.(md|markdown|txt)$/i.test(f)) continue;
      const t = readFileSync(f, "utf8");
      const lines = t.split(/\r?\n/);
      const inner = lines.findIndex((l) => [...l.matchAll(PATH_REF)].some((m) => m[1].startsWith("references/") && m[1] !== rel));
      if (inner >= 0) add("warning", rel, inner + 1, "reference.nested", `${rel} points to another file in references/. Point to every reference from SKILL.md instead: an agent may read only the start of a file it reaches through another.`);
      if (lines.length > 100 && !/^#{1,3}\s*(contents|table of contents|目录)\s*$/im.test(t)) add("warning", rel, 1, "reference.contents", `${rel} has ${lines.length} lines and no contents list. Put a "## Contents" list near the top, so an agent that reads only the start knows what is there.`);
    }
  }

  const evalsFile = join(dir, "evals", "evals.json");
  if (existsSync(evalsFile)) {
    for (const p of evalProblems(evalsFile)) add(p.level, "evals/evals.json", 0, p.code, p.message);
  }

  report.stats = { descChars: desc.length, bodyLines, tokens: tokens(body.slice(0, last).join("\n")) };
  return report;
}

function cmdCheck(argv) {
  const a = parseArgs(argv, ["json", "strict"], []);
  if (a.help) return console.log(HELP.check), 0;
  if (!a._.length) throw new UsageError("Name at least one skill folder.");
  const reports = a._.map(checkSkill);
  const errors = reports.reduce((n, r) => n + r.errors.length, 0);
  const warnings = reports.reduce((n, r) => n + r.warnings.length, 0);
  if (a.json) {
    console.log(JSON.stringify({ skills: reports, errors, warnings }, null, 2));
  } else {
    for (const r of reports) {
      const s = r.stats;
      const size = s.bodyLines === undefined ? "" : ` · description ${s.descChars} characters · body ${s.bodyLines} lines, about ${s.tokens} tokens`;
      console.log(`${r.dir}: ${r.errors.length} error(s), ${r.warnings.length} warning(s)${size}`);
      for (const [level, list] of [["error", r.errors], ["warning", r.warnings]]) {
        for (const p of list) console.log(`  ${p.file}${p.line ? ":" + p.line : ""}: ${level} ${p.code}: ${p.message}`);
      }
    }
  }
  return errors || (a.strict && warnings) ? 1 : 0;
}

// ---------------------------------------------------------------- sessions

const AGENTS = ["claude", "codex"];
const OUTWARD = [
  "Artifact", "ArtifactComments", "ArtifactData", "CronCreate", "CronDelete", "DesignSync", "EnterWorktree",
  "ExitWorktree", "PushNotification", "RemoteTrigger", "ScheduleWakeup", "SendMessage",
];
const KEEP_ENV = new Set(["CLAUDE_CODE_GIT_BASH_PATH", "CLAUDE_CONFIG_DIR"]);
const BLOCKED = "Blocked by the test run";

function onPath(names) {
  for (const d of (process.env.PATH || "").split(WIN ? ";" : ":")) {
    if (!d) continue;
    for (const n of names) if (existsSync(join(d, n))) return { dir: d, name: n };
  }
  return null;
}

function findClaude() {
  const bin = process.env.CLAUDE_BIN;
  if (bin) return /\.(m?js|cjs)$/i.test(bin) ? [process.execPath, bin] : [bin];
  for (const d of (process.env.PATH || "").split(WIN ? ";" : ":")) {
    if (!d) continue;
    for (const n of WIN ? ["claude.exe", "claude.cmd"] : ["claude"]) {
      const p = join(d, n);
      if (!existsSync(p)) continue;
      if (n === "claude.cmd") {
        const exe = join(d, "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
        if (existsSync(exe)) return [exe];
        continue;
      }
      return [p];
    }
  }
  throw new Error("Claude Code not found. Put claude on PATH, or set CLAUDE_BIN to its path.");
}

function findCodex() {
  const bin = process.env.CODEX_BIN;
  if (bin) return /\.(m?js|cjs)$/i.test(bin) ? [process.execPath, bin] : [bin];
  if (WIN) {
    const shim = onPath(["codex.cmd"]);
    const js = shim && join(shim.dir, "node_modules", "@openai", "codex", "bin", "codex.js");
    if (js && existsSync(js)) return [process.execPath, js];
    const exe = onPath(["codex.exe"]);
    if (exe) return [join(exe.dir, exe.name)];
  } else {
    const p = onPath(["codex"]);
    if (p) return [join(p.dir, p.name)];
  }
  throw new Error("Codex not found. Put codex on PATH, or set CODEX_BIN to its path.");
}

function sessionEnv() {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if ((k.startsWith("CLAUDE") || k.startsWith("AI_AGENT")) && !KEEP_ENV.has(k)) continue;
    if (k.startsWith("CODEX_")) continue;
    env[k] = v;
  }
  env.ENABLE_CLAUDEAI_MCP_SERVERS = "false";
  return env;
}

const CODEX_TOP = new Set(["model", "model_provider", "model_reasoning_effort", "service_tier", "model_catalog_json", "model_verbosity"]);

// The user's model, provider and Windows sandbox settings and nothing else: no MCP servers, plugins, notify,
// projects, memories or extra writable folders.
function codexConfig({ sandbox, model, effort }) {
  const real = process.env.CODEX_HOME || join(homedir(), ".codex");
  const file = join(real, "config.toml");
  const top = [];
  const tables = [];
  if (existsSync(file)) {
    let table = "";
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const h = line.match(/^\s*\[\[?\s*([^\]]+?)\s*\]\]?\s*(?:#.*)?$/);
      if (h) table = h[1];
      const provider = /^(?:model_providers(?:\.|$)|windows$)/.test(table);
      if (h) { if (provider) tables.push(line); continue; }
      if (table) { if (provider) tables.push(line); continue; }
      const key = (line.match(/^\s*([\w-]+)\s*=/) || [])[1];
      if (!key || !CODEX_TOP.has(key)) continue;
      if ((key === "model" && model) || (key === "model_reasoning_effort" && effort)) continue;
      top.push(line);
    }
  }
  if (model) top.push(`model = ${JSON.stringify(model)}`);
  if (effort) top.push(`model_reasoning_effort = ${JSON.stringify(effort)}`);
  top.push(`sandbox_mode = ${JSON.stringify(sandbox)}`, `approval_policy = "never"`);
  // On Windows Codex finds ~/.agents/skills whatever HOME says, so each of the user's own skills is turned off.
  const own = join(homedir(), ".agents", "skills");
  const off = [];
  if (existsSync(own)) {
    for (const n of readdirSync(own)) {
      const file = join(own, n, "SKILL.md");
      if (!existsSync(file)) continue;
      for (const p of new Set([file, canonical(file)])) off.push("[[skills.config]]", `path = ${JSON.stringify(p)}`, "enabled = false", "");
    }
  }
  return { text: [...top, "", ...tables, "", ...off].join("\n"), real };
}

function codexModel(a) {
  const m = codexConfig({ sandbox: "read-only", model: a.model }).text.match(/^model\s*=\s*(.+)$/m);
  return m ? m[1].trim().replace(/^["']|["']$/g, "") : null;
}

// A throwaway CODEX_HOME and HOME under `root`: the session sees none of the user's skills, AGENTS.md or memories.
function codexEnv(root, opts) {
  const home = join(root, "codex-home");
  mkdirSync(home, { recursive: true });
  const { text, real } = codexConfig(opts);
  writeFileSync(join(home, "config.toml"), text, "utf8");
  if (existsSync(join(real, "auth.json"))) cpSync(join(real, "auth.json"), join(home, "auth.json"));
  const user = join(root, "home");
  mkdirSync(user, { recursive: true });
  const env = sessionEnv();
  env.CODEX_HOME = home;
  env.HOME = user;
  env.USERPROFILE = user;
  return { env, home };
}

// The copied config holds the user's provider token; it goes when the run is over.
function dropCodexHome(home) {
  try { rmSync(home, { recursive: true, force: true }); } catch { /* a locked file stays; it is in the run folder */ }
}

function killTree(child) {
  if (WIN) spawnSync("taskkill", ["/T", "/F", "/PID", String(child.pid)], { windowsHide: true });
  else child.kill("SIGKILL");
}

// One turn of one agent; every event is appended to `trace`. Resolves with the exit code and the turn's events.
function runAgent(cmd, args, { cwd, env, input, timeoutMs, trace, marker }) {
  appendFileSync(trace, JSON.stringify({ type: "runner", ...marker }) + "\n");
  return new Promise((done) => {
    const events = [];
    let child;
    try {
      child = spawn(cmd[0], [...cmd.slice(1), ...args], { cwd, env, windowsHide: true });
    } catch (e) {
      done({ exit: null, events, timedOut: false, stderr: String(e) });
      return;
    }
    let buf = "";
    let err = "";
    let timedOut = false;
    let finished = false;
    const take = (line) => {
      if (!line.trim()) return;
      let ev;
      try { ev = JSON.parse(line); } catch { ev = { type: "runner", unparsed: line }; }
      appendFileSync(trace, JSON.stringify(ev) + "\n");
      events.push(ev);
    };
    const timer = setTimeout(() => { timedOut = true; killTree(child); }, timeoutMs);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (d) => {
      buf += d;
      let k;
      while ((k = buf.indexOf("\n")) >= 0) { take(buf.slice(0, k)); buf = buf.slice(k + 1); }
    });
    child.stderr.on("data", (d) => { err += d; });
    const finish = (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      take(buf);
      done({ exit: code, events, timedOut, stderr: err.slice(-4000) });
    };
    child.on("error", (e) => { err += String(e); finish(null); });
    child.on("close", finish);
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

// What one turn came to, the same shape for both agents. Tokens count every input token, cached or not, and output.
function turnResult(agent, t) {
  if (agent === "claude") {
    const r = t.events.find((e) => e.type === "result");
    const u = r?.usage || {};
    return {
      error: !r || Boolean(r.is_error) || t.timedOut, reply: r?.result || "", cost: r?.total_cost_usd || 0,
      tokens: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.output_tokens || 0),
      errorText: r ? (r.is_error ? r.result : "") : t.stderr,
    };
  }
  const done = t.events.filter((e) => e.type === "turn.completed");
  const failed = t.events.find((e) => e.type === "turn.failed" || e.type === "error");
  const said = t.events.filter((e) => e.type === "item.completed" && e.item?.type === "agent_message");
  const tokens = done.reduce((n, e) => n + (e.usage?.input_tokens || 0) + (e.usage?.output_tokens || 0), 0);
  // A turn the provider answered with nothing still comes back "completed", with no tokens.
  const empty = done.length > 0 && !tokens && !said.length;
  return {
    error: !done.length || Boolean(failed) || t.timedOut || empty, reply: said.map((e) => e.item.text || "").join("\n\n"), cost: 0,
    tokens,
    errorText: failed ? JSON.stringify(failed.error || failed.message || failed) : empty ? "the turn completed with no tokens and no reply" : t.stderr,
    thread: t.events.find((e) => e.type === "thread.started")?.thread_id,
  };
}

function readEvents(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").split("\n").filter((l) => l.trim()).map((l) => {
    try { return JSON.parse(l); } catch { return {}; }
  });
}

function toolCalls(events) {
  const calls = [];
  for (const e of events) {
    if (e.type === "assistant") {
      for (const b of e.message?.content || []) if (b?.type === "tool_use") calls.push({ name: String(b.name), input: b.input || {} });
    } else if (e.type === "item.completed" && e.item) {
      const it = e.item;
      if (it.type === "command_execution") calls.push({ name: "shell", input: { command: String(it.command ?? "") } });
      else if (it.type === "file_change") calls.push({ name: "file_change", input: { changes: it.changes } });
      else if (it.type === "mcp_tool_call") calls.push({ name: `mcp:${it.server}/${it.tool}`, input: it.arguments || {} });
      else if (it.type === "web_search") calls.push({ name: "web_search", input: { query: it.query } });
    }
  }
  return calls;
}

function blockedCount(events) {
  let n = 0;
  for (const e of events) {
    if (e.type !== "user") continue;
    for (const b of e.message?.content || []) {
      if (b?.type !== "tool_result") continue;
      const c = typeof b.content === "string" ? b.content : JSON.stringify(b.content || "");
      if (c.includes(BLOCKED)) n++;
    }
  }
  return n;
}

const SKILL_FILE = /[\\/]([\w.-]+)[\\/]SKILL\.md\b/gi;

function loadedSkills(calls) {
  const found = [];
  const add = (n) => { if (n && !found.includes(n)) found.push(n); };
  for (const { name, input } of calls) {
    if (name === "Skill") add(String(input.skill || input.command || "").split(":").pop());
    else if (name === "Read") for (const m of String(input.file_path || "").matchAll(SKILL_FILE)) add(m[1]);
    else if (name === "Bash" || name === "PowerShell" || name === "shell") for (const m of String(input.command || "").matchAll(SKILL_FILE)) add(m[1]);
  }
  return found;
}

// A skill the user calls by name ("/my-skill ...") is expanded into the turn: no Skill call shows it.
function calledByName(said, known, found) {
  const out = [...found];
  for (const s of said) {
    const name = (String(s).match(/^\/([\w:.-]+)/) || [])[1];
    if (name && Array.isArray(known) && known.includes(name) && !out.includes(name)) out.unshift(name);
  }
  return out;
}

function agentVersion(cmd) {
  const r = spawnSync(cmd[0], [...cmd.slice(1), "--version"], { encoding: "utf8", windowsHide: true, env: sessionEnv() });
  return (r.stdout || "").trim().split("\n")[0] || null;
}

function git(cwd, ...args) {
  const r = spawnSync("git", ["-c", "user.name=skill-test", "-c", "user.email=skill-test@example.invalid", "-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8", windowsHide: true });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed in ${cwd}: ${(r.stderr || r.error || "").toString().trim()}`);
  return r.stdout;
}

// Git Bash on Windows: never the WSL bash in System32 or the WindowsApps stub.
function bashPath() {
  if (!WIN) return "bash";
  const given = process.env.CLAUDE_CODE_GIT_BASH_PATH;
  if (given && existsSync(given)) return given;
  for (const d of (process.env.PATH || "").split(";")) {
    const p = d ? join(d, "bash.exe") : "";
    if (p && existsSync(p) && !/[\\/](system32|windowsapps)[\\/]/i.test(p)) return p;
  }
  throw new Error("Git Bash not found for a .sh setup. Set CLAUDE_CODE_GIT_BASH_PATH to its bash.exe, or write the setup as .mjs.");
}

// An eval's setup script, run in the project after its files are copied in. Its commits and tags are made as
// skill-test, not as the user.
function runSetup(script, project) {
  const env = {
    ...sessionEnv(), GIT_CONFIG_COUNT: "3",
    GIT_CONFIG_KEY_0: "user.name", GIT_CONFIG_VALUE_0: "skill-test",
    GIT_CONFIG_KEY_1: "user.email", GIT_CONFIG_VALUE_1: "skill-test@example.invalid",
    GIT_CONFIG_KEY_2: "core.autocrlf", GIT_CONFIG_VALUE_2: "false",
  };
  const cmd = /\.sh$/i.test(script) ? bashPath() : process.execPath;
  const r = spawnSync(cmd, [script.replace(/\\/g, "/")], { cwd: project, env, encoding: "utf8", windowsHide: true, timeout: 120000 });
  if (r.status !== 0) throw new Error(`setup ${script} failed: ${(r.stderr || r.error || "exit " + r.status).toString().trim().slice(-1000)}`);
}

// A git repository holding `copies` ([{ src, dest }]), committed, so that `git status` shows what the run changed.
// A setup script runs first; when it makes the project's .git itself, the project is left as it made it.
function newProject(project, copies = [], setup = null) {
  mkdirSync(project, { recursive: true });
  for (const { src, dest } of copies) cpSync(src, dest, { recursive: true });
  if (setup) runSetup(setup, project);
  if (existsSync(join(project, ".git"))) return;
  git(project, "init", "-q");
  git(project, "add", "-A");
  git(project, "commit", "-q", "--allow-empty", "-m", "test case files");
}

const SKIP_COPY = new Set([".git", "node_modules", "__pycache__", "evals"]);

function skillName(dir) {
  const fm = splitFrontmatter(readFileSync(join(dir, "SKILL.md"), "utf8"));
  const n = fm && !fm.unclosed ? readYaml(fm.head).fields.name?.value : null;
  return typeof n === "string" && n ? n : basename(resolve(dir));
}

// Copies the skill to <parent>/<name>, its tests left out; with `description`, the copy gets that description.
function installSkill(dir, parent, description) {
  if (!existsSync(join(dir, "SKILL.md"))) throw new UsageError(`${dir} has no SKILL.md.`);
  const name = skillName(dir);
  const dest = join(parent, name);
  const top = resolve(dir);
  cpSync(dir, dest, { recursive: true, filter: (src) => !(SKIP_COPY.has(basename(src)) && (basename(src) !== "evals" || dirname(resolve(src)) === top)) });
  if (description !== undefined) {
    const file = join(dest, "SKILL.md");
    const fm = splitFrontmatter(readFileSync(file, "utf8"));
    const f = readYaml(fm.head).fields.description;
    const line = "description: " + JSON.stringify(description);
    const lines = fm.lines.slice();
    if (f) lines.splice(1 + f.from, f.to - f.from + 1, line);
    else lines.splice(1, 0, line);
    writeFileSync(file, lines.join("\n"), "utf8");
  }
  return name;
}

function canonical(p) {
  let cur = resolve(p);
  const rest = [];
  while (!existsSync(cur)) {
    const up = dirname(cur);
    if (up === cur) break;
    rest.unshift(basename(cur));
    cur = up;
  }
  let real = cur;
  try { real = realpathSync.native(cur); } catch { /* keep */ }
  return join(real, ...rest);
}

function norm(p) {
  let s = resolve(p).replace(/\\/g, "/").replace(/\/+$/, "");
  if (WIN) s = s.toLowerCase();
  return s;
}

function inside(root, p) {
  const a = norm(root);
  const b = norm(p);
  return b === a || b.startsWith(a + "/");
}

function settingsFor(root, guard) {
  const settings = { autoMemoryDirectory: join(root, "auto-memory").replace(/\\/g, "/") };
  if (guard) {
    const node = process.execPath.replace(/\\/g, "/");
    settings.hooks = {
      PreToolUse: [{
        matcher: [...WRITE_TOOLS, ...SHELL_TOOLS].join("|"),
        hooks: [{ type: "command", command: `"${node}" "${SELF.replace(/\\/g, "/")}" guard "${root.replace(/\\/g, "/")}"` }],
      }],
    };
  }
  const file = join(root, "settings.json");
  writeFileSync(file, JSON.stringify(settings, null, 2) + "\n", "utf8");
  return file;
}

function claudeModelArgs(a) {
  const out = [];
  if (a.model) out.push("--model", a.model);
  if (a.effort) out.push("--effort", a.effort);
  if (a["max-budget-usd"]) out.push("--max-budget-usd", a["max-budget-usd"]);
  return out;
}

function pickAgent(a) {
  const agent = a.agent || "claude";
  if (!AGENTS.includes(agent)) throw new UsageError(`--agent is claude or codex, not "${agent}".`);
  if (agent === "codex" && a["max-budget-usd"]) throw new UsageError("--max-budget-usd works only with Claude Code.");
  return agent;
}

async function pool(items, jobs, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const k = next++;
      out[k] = await fn(items[k], k);
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs, items.length) }, worker));
  return out;
}

const money = (n) => "$" + (n || 0).toFixed(2);

// One session of `agent` in `project`, a turn for each thing the user says. Returns the turns and the trace's events.
// Claude Code gets the skill through `skillHome` (added with --add-dir); Codex gets `codexSkill` installed in its
// throwaway CODEX_HOME, where a user-level skill lives: one in the project is used as part of the project.
async function session(agent, cmd, { root, project, said, maxTurns, timeout, tools, skillHome, codexSkill, sandbox, a, trace }) {
  const turns = [];
  let codexHome = null;
  try {
    let args;
    let env;
    if (agent === "claude") {
      env = sessionEnv();
      // The guard blocks the real temp folder, so the session gets one inside the run folder.
      const tmp = join(root, "tmp");
      mkdirSync(tmp, { recursive: true });
      env.TMP = env.TEMP = env.TMPDIR = tmp;
      args = [
        "-p", "--output-format", "stream-json", "--verbose", "--setting-sources", "project,local",
        "--settings", settingsFor(root, sandbox !== "read-only"), "--strict-mcp-config",
        "--tools", tools.join(","), "--disallowedTools", OUTWARD.join(","), "--max-turns", String(maxTurns),
        ...claudeModelArgs(a),
      ];
      if (sandbox !== "read-only") args.push("--dangerously-skip-permissions");
      if (skillHome) args.push("--add-dir", skillHome);
    } else {
      const c = codexEnv(root, { sandbox, model: a.model, effort: a.effort });
      env = c.env;
      codexHome = c.home;
      if (codexSkill) installSkill(codexSkill.dir, join(codexHome, "skills"), codexSkill.description);
    }
    const id = randomUUID();
    let thread = null;
    for (let k = 0; k < said.length; k++) {
      let turnArgs;
      if (agent === "claude") turnArgs = [...args, ...(k === 0 ? ["--session-id", id] : ["--resume", id])];
      else if (k === 0) turnArgs = ["exec", "--json", "--skip-git-repo-check", "-C", project, "-"];
      else turnArgs = ["exec", "resume", "--json", "--skip-git-repo-check", thread, "-"];
      const started = Date.now();
      const t = await runAgent(cmd, turnArgs, { cwd: project, env, input: said[k], timeoutMs: timeout * 1000, trace, marker: { turn: k + 1, said: said[k] } });
      const r = turnResult(agent, t);
      if (r.thread) thread = r.thread;
      turns.push({
        said: said[k], exit: t.exit, timedOut: t.timedOut, ms: Date.now() - started, cost: r.cost, tokens: r.tokens,
        error: r.error, reply: r.reply, errorText: r.error ? String(r.errorText || "").slice(0, 2000) : undefined,
      });
      if (r.error || (agent === "codex" && !thread)) break;
    }
  } finally {
    if (codexHome) dropCodexHome(codexHome);
  }
  return { turns, events: readEvents(trace) };
}

// ---------------------------------------------------------------- evals

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// The folder that `files` paths start from: the one holding evals/.
function evalBase(file) {
  const d = dirname(resolve(file));
  return basename(d) === "evals" ? dirname(d) : d;
}

function evalFolder(e) {
  return "eval-" + (typeof e.name === "string" && e.name ? e.name : String(e.id));
}

function evalProblems(file) {
  const out = [];
  const add = (level, code, message) => out.push({ level, code, message });
  let spec;
  try { spec = JSON.parse(readFileSync(file, "utf8")); } catch (e) {
    add("error", "evals.json", `not readable JSON: ${e.message}`);
    return out;
  }
  if (!spec || !Array.isArray(spec.evals)) {
    add("error", "evals.list", `needs an "evals" list: {"skill_name": "...", "evals": [{"id": 1, "prompt": "...", "expected_output": "...", "assertions": ["..."]}]}.`);
    return out;
  }
  if (!spec.evals.length) add("error", "evals.list", "the evals list is empty.");
  const base = evalBase(file);
  const ids = new Set();
  const folders = new Set();
  spec.evals.forEach((e, k) => {
    if (!e || typeof e !== "object" || Array.isArray(e)) return add("error", "eval.shape", `item ${k + 1} is not an object.`);
    const at = `eval ${e.id ?? "#" + (k + 1)}`;
    if (e.id === undefined || e.id === null || e.id === "") add("error", "eval.id", `item ${k + 1} has no id.`);
    else if (ids.has(String(e.id))) add("error", "eval.id", `${at}: another eval has the same id.`);
    else ids.add(String(e.id));
    if (e.name !== undefined && (typeof e.name !== "string" || !SLUG.test(e.name))) add("error", "eval.name", `${at}: name "${e.name}" may use only lowercase letters, digits and single hyphens; it names the results folder.`);
    const folder = evalFolder(e);
    if (folders.has(folder)) add("error", "eval.name", `${at}: another eval also gets the folder ${folder}. Give each a different name.`);
    folders.add(folder);
    if (typeof e.prompt !== "string" || !e.prompt.trim()) add("error", "eval.prompt", `${at} has no prompt: what the user says, the way they would say it.`);
    if (typeof e.expected_output !== "string" || !e.expected_output.trim()) add("error", "eval.expected", `${at} has no expected_output: what a good result looks like.`);
    if (e.assertions === undefined) add("warning", "eval.assertions", `${at} has no assertions yet. Add them before grading: one checkable statement each.`);
    else if (!Array.isArray(e.assertions) || e.assertions.some((s) => typeof s !== "string" || !s.trim())) add("error", "eval.assertions", `${at}: assertions must be a list of statements.`);
    if (e.files !== undefined) {
      if (!Array.isArray(e.files) || e.files.some((f) => typeof f !== "string" || !f.trim())) add("error", "eval.files", `${at}: files must be a list of paths.`);
      else for (const f of e.files) if (!existsSync(resolve(base, f))) add("error", "eval.files", `${at}: ${f} does not exist. Paths start from ${base}.`);
    }
    if (e.setup !== undefined) {
      if (typeof e.setup !== "string" || !/\.(sh|mjs|js|cjs)$/i.test(e.setup)) add("error", "eval.setup", `${at}: setup must be the path of a .sh or .mjs script.`);
      else if (!existsSync(resolve(base, e.setup))) add("error", "eval.setup", `${at}: ${e.setup} does not exist. Paths start from ${base}.`);
    }
    if (e.followups !== undefined && (!Array.isArray(e.followups) || e.followups.some((s) => typeof s !== "string" || !s.trim()))) add("error", "eval.followups", `${at}: followups must be a list of what the user says next, one per turn.`);
    for (const key of ["max_turns", "timeout_seconds"]) {
      if (e[key] !== undefined && !(Number.isInteger(e[key]) && e[key] > 0)) add("error", "eval." + key, `${at}: ${key} must be a whole number above 0.`);
    }
  });
  return out;
}

function readEvals(file) {
  const errors = evalProblems(file).filter((p) => p.level === "error");
  if (errors.length) throw new UsageError(`${file}:\n` + errors.map((p) => `  ${p.code}: ${p.message}`).join("\n"));
  return { spec: JSON.parse(readFileSync(file, "utf8")), base: evalBase(file) };
}

// Where each of an eval's files lands in the project: its path below evals/files/.
function evalCopies(e, base, project) {
  return (e.files || []).map((f) => {
    const rel = f.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^evals\/files(?:\/|$)/, "");
    return { src: resolve(base, f), dest: join(project, rel) };
  });
}

function pickIteration(ws, given, evals, side) {
  if (given !== undefined) return positiveInt(given, "iteration", 1);
  const nums = existsSync(ws) ? readdirSync(ws).map((n) => (n.match(/^iteration-(\d+)$/) || [])[1]).filter(Boolean).map(Number) : [];
  if (!nums.length) return 1;
  const last = Math.max(...nums);
  return evals.some((e) => existsSync(join(ws, `iteration-${last}`, evalFolder(e), side))) ? last + 1 : last;
}

// ---------------------------------------------------------------- run

async function runEval(e, folder, ctx) {
  const { a, agent, cmd, base, side } = ctx;
  mkdirSync(folder, { recursive: true });
  const root = canonical(folder);
  const project = join(root, "outputs");
  newProject(project, evalCopies(e, base, project), e.setup ? resolve(base, e.setup) : null);
  // Where the project started, so that `show` can tell the commits and tags the run made.
  const start = { head: null, tags: [] };
  try {
    start.head = git(project, "rev-parse", "HEAD").trim();
    start.tags = git(project, "tag").split("\n").filter(Boolean);
  } catch { /* a setup that left no repository at the top */ }
  let name = null;
  let skillHome = null;
  if (a.skill && agent === "claude") {
    skillHome = join(root, "skill-home");
    name = installSkill(a.skill, join(skillHome, ".claude", "skills"));
  } else if (a.skill) {
    name = skillName(a.skill);
  }
  const said = [e.prompt, ...(e.followups || [])];
  const trace = join(root, "trace.jsonl");
  const { turns, events } = await session(agent, cmd, {
    root, project, said, maxTurns: e.max_turns || 30, timeout: e.timeout_seconds || 900, a, trace, skillHome,
    codexSkill: agent === "codex" && a.skill ? { dir: a.skill } : null,
    tools: ["Read", "Glob", "Grep", "Skill", "Write", "Edit", "Bash", ...(WIN ? ["PowerShell"] : [])], sandbox: "workspace-write",
  });
  const init = events.find((x) => x.type === "system" && x.subtype === "init") || {};
  const calls = toolCalls(events);
  let changed = [];
  try { changed = git(project, "status", "--porcelain", "-uall").split("\n").filter((l) => l.trim()); } catch { /* project may be gone */ }
  const ms = turns.reduce((n, t) => n + t.ms, 0);
  const tokens = turns.reduce((n, t) => n + t.tokens, 0);
  const summary = {
    eval: e.id, folder: evalFolder(e), side, agent, skill: name, skillSource: a.skill ? resolve(a.skill) : null,
    model: init.model || a.model || ctx.model || null, version: init.claude_code_version || ctx.version || null,
    cost: agent === "claude" ? +turns.reduce((n, t) => n + t.cost, 0).toFixed(4) : null, tokens, seconds: Math.round(ms / 1000),
    failed: turns.some((t) => t.error) || turns.length < said.length,
    skillsLoaded: calledByName(said, init.slash_commands, loadedSkills(calls)), tools: calls.map((x) => x.name),
    blocked: blockedCount(events), changed, start, turns: turns.map(({ reply, ...rest }) => rest), path: root,
  };
  writeFileSync(join(root, "run.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");
  writeFileSync(join(root, "timing.json"), JSON.stringify({ total_tokens: tokens, duration_ms: ms }, null, 2) + "\n", "utf8");
  writeFileSync(join(root, "grading.json"), JSON.stringify({
    expected_output: e.expected_output,
    assertion_results: (e.assertions || []).map((text) => ({ text, passed: null, evidence: "" })),
    summary: { passed: 0, failed: 0, total: (e.assertions || []).length, pass_rate: null },
  }, null, 2) + "\n", "utf8");
  writeFileSync(join(root, "transcript.md"), turns.map((t, k) =>
    `## Turn ${k + 1}: the user\n\n${t.said}\n\n## Turn ${k + 1}: the agent\n\n${t.reply || "(no reply" + (t.timedOut ? ": timed out" : "") + ")"}\n`).join("\n"), "utf8");
  return summary;
}

async function cmdRun(argv) {
  const a = parseArgs(argv, ["without"], ["skill", "side", "agent", "workspace", "iteration", "runs", "only", "model", "effort", "max-budget-usd", "jobs"]);
  if (a.help) return console.log(HELP.run), 0;
  if (!a.skill === !a.without) throw new UsageError("Give either --skill <folder> or --without.");
  if (a.skill && !existsSync(join(a.skill, "SKILL.md"))) throw new UsageError(`${a.skill} has no SKILL.md.`);
  if (a._.length > 1) throw new UsageError("Name one evals.json.");
  const file = a._[0] || (a.skill ? join(a.skill, "evals", "evals.json") : null);
  if (!file) throw new UsageError("With --without, name the evals.json to run.");
  if (!existsSync(file)) throw new UsageError(`${file} does not exist. Name the evals.json to run.`);
  const { spec, base } = readEvals(file);
  let evals = spec.evals;
  if (a.only) {
    const want = a.only.split(",").map((s) => s.trim());
    evals = evals.filter((e) => want.includes(String(e.id)) || want.includes(e.name));
    if (!evals.length) throw new UsageError(`No eval has the id or name ${a.only}.`);
  }
  const agent = pickAgent(a);
  const side = a.side || (a.without ? "without_skill" : "with_skill");
  if (!/^[a-z0-9_-]+$/i.test(side)) throw new UsageError(`--side "${side}" may use only letters, digits, _ and -; it names a folder.`);
  const runs = positiveInt(a.runs, "runs", 1);
  const jobs = positiveInt(a.jobs, "jobs", 1);
  const label = typeof spec.skill_name === "string" && spec.skill_name ? spec.skill_name : a.skill ? skillName(a.skill) : basename(base);
  const ws = resolve(a.workspace || join(tmpdir(), "skill-runs", `${label}-workspace`));
  const iteration = pickIteration(ws, a.iteration, evals, side);
  const iterDir = join(ws, `iteration-${iteration}`);
  const list = evals.flatMap((e) => Array.from({ length: runs }, (_, k) => ({ e, folder: join(iterDir, evalFolder(e), side, ...(runs > 1 ? [`run-${k + 1}`] : [])) })));
  for (const x of list) {
    if (existsSync(x.folder)) throw new UsageError(`${x.folder} already exists. Give another --iteration or --side; old runs are never overwritten.`);
  }
  const cmd = agent === "claude" ? findClaude() : findCodex();
  const ctx = { a, agent, cmd, base, side, version: agent === "codex" ? agentVersion(cmd) : null, model: null };
  if (agent === "codex") ctx.model = codexModel(a);
  console.log(`${iterDir} · ${side} · ${agent} · ${list.length} run(s)`);
  let failed = 0;
  await pool(list, jobs, async ({ e, folder }) => {
    const where = relative(iterDir, folder).replace(/\\/g, "/");
    let s;
    try {
      s = await runEval(e, folder, ctx);
    } catch (err) {
      failed++;
      console.log(`${where}: could not run: ${err.message}`);
      return;
    }
    if (s.failed) failed++;
    const bad = s.turns.find((t) => t.error);
    console.log([
      `${where}: ${s.failed ? "FAILED" : "done"} · ${s.turns.length} turn(s), ${s.cost === null ? "" : money(s.cost) + ", "}${s.tokens} tokens, ${s.seconds}s · model ${s.model || "?"}`,
      `  skills loaded: ${s.skillsLoaded.join(", ") || "none"} · files changed: ${s.changed.length}` + (agent === "claude" ? ` · blocked: ${s.blocked}` : ""),
      bad ? `  ${bad.timedOut ? "timed out" : "error"}: ${(bad.errorText || "no result").toString().trim().slice(0, 300)}` : null,
    ].filter(Boolean).join("\n"));
  });
  console.log(`\nGrade each run: node skill.mjs show ${iterDir} prints what each run did. In each grading.json, set passed and\nevidence for every assertion from that, not from what the reply says. Then: node skill.mjs benchmark ${iterDir}`);
  return failed ? 1 : 0;
}

// ---------------------------------------------------------------- show

const SHOW_REPLY = 2000;

// Every run folder (one with run.json and trace.jsonl) at or below `dir`.
function runFolders(dir) {
  if (existsSync(join(dir, "run.json")) && existsSync(join(dir, "trace.jsonl"))) return [dir];
  return subdirs(dir).flatMap((n) => runFolders(join(dir, n)));
}

function callLine({ name, input }) {
  const v = input.command ?? input.file_path ?? input.notebook_path ?? input.skill ?? input.pattern ?? input.query
    ?? (Array.isArray(input.changes) ? input.changes.map((c) => `${c.kind || "change"} ${c.path}`).join(", ") : JSON.stringify(input));
  return `  ${name}: ${String(v).replace(/\s+/g, " ").slice(0, 300)}`;
}

function showRun(dir) {
  const out = [];
  const say = (s) => out.push(s);
  const run = readJsonFile(join(dir, "run.json")) || {};
  const agent = run.agent || "claude";
  say(`== ${dir}`);
  say(`${agent} · ${run.model || "?"} · skills loaded: ${(run.skillsLoaded || []).join(", ") || "none"}`);
  let turn = null;
  const flush = () => {
    if (!turn) return;
    const reply = turnResult(agent, { events: turn, timedOut: false, stderr: "" }).reply.trim();
    const cut = reply.length > SHOW_REPLY ? reply.slice(0, SHOW_REPLY) + "\n(cut; transcript.md has it whole)" : reply;
    say("  the agent:" + (cut ? "\n" + cut.split("\n").map((l) => "    " + l).join("\n") : " (no reply)"));
  };
  for (const e of readEvents(join(dir, "trace.jsonl"))) {
    if (e.type === "runner" && e.turn) {
      flush();
      turn = [];
      say(`-- turn ${e.turn}, the user: ${String(e.said).replace(/\s+/g, " ").slice(0, 300)}`);
      continue;
    }
    if (!turn) continue;
    turn.push(e);
    for (const c of toolCalls([e])) say(callLine(c));
    if (e.type !== "user") continue;
    for (const b of e.message?.content || []) {
      if (b?.type !== "tool_result") continue;
      const c = typeof b.content === "string" ? b.content : JSON.stringify(b.content || "");
      const k = c.indexOf(BLOCKED);
      if (k >= 0) say(`    blocked: ${c.slice(k + BLOCKED.length + 2).split(/\\n|\n/)[0].slice(0, 200)}`);
    }
  }
  flush();
  const project = join(dir, "outputs");
  const g = (...args) => { try { return git(project, ...args); } catch { return null; } };
  const status = g("status", "--porcelain", "-uall");
  say("files changed in outputs/: " + (status === null ? "(not a git repository)"
    : status.trim() ? "\n" + status.trimEnd().split("\n").map((l) => "  " + l).join("\n") : "none"));
  if (run.start?.head) say(`commits made in the run: ${(g("rev-list", "--count", `${run.start.head}..HEAD`) ?? "?").trim()}`);
  const tags = g("tag");
  if (tags !== null) {
    const now = tags.split("\n").filter(Boolean);
    say(run.start ? `tags made in the run: ${now.filter((t) => !run.start.tags.includes(t)).join(", ") || "none"}`
      : `tags (no record of the start): ${now.join(", ") || "none"}`);
  }
  const tmp = join(dir, "tmp");
  if (existsSync(tmp)) {
    // Claude Code keeps its own files under tmp/claude/; the agent's scratchpad there counts as the agent's.
    const left = walk(tmp).map((f) => relative(tmp, f).replace(/\\/g, "/")).filter((f) => !f.startsWith("claude/") || f.includes("/scratchpad/"));
    say(`files the agent left in tmp/: ${left.join(", ") || "none"}`);
  }
  return out.join("\n");
}

function cmdShow(argv) {
  const a = parseArgs(argv, [], []);
  if (a.help) return console.log(HELP.show), 0;
  if (!a._.length) throw new UsageError("Name at least one run or iteration folder.");
  const dirs = [];
  for (const d of a._) {
    if (!existsSync(d)) throw new UsageError(`${d} does not exist.`);
    dirs.push(...runFolders(resolve(d)));
  }
  if (!dirs.length) throw new UsageError(`No runs under ${a._.join(", ")}. Name a folder that \`run\` wrote.`);
  console.log(dirs.map(showRun).join("\n\n"));
  return 0;
}

// ---------------------------------------------------------------- benchmark

function readJsonFile(file) {
  try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; }
}

function subdirs(dir) {
  return existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort() : [];
}

function stat(xs) {
  if (!xs.length) return { mean: null, stddev: null };
  const mean = xs.reduce((n, x) => n + x, 0) / xs.length;
  const sd = xs.length > 1 ? Math.sqrt(xs.reduce((n, x) => n + (x - mean) ** 2, 0) / (xs.length - 1)) : 0;
  return { mean, stddev: sd };
}

function summarize(rows) {
  const r = (v, d) => (v === null ? null : +v.toFixed(d));
  const s = (xs, d) => { const o = stat(xs); return { mean: r(o.mean, d), stddev: r(o.stddev, d) }; };
  return {
    pass_rate: s(rows.map((x) => x.pass_rate), 3), time_seconds: s(rows.map((x) => x.time_seconds), 1),
    tokens: s(rows.map((x) => x.tokens), 0), runs: rows.length,
  };
}

function cmdBenchmark(argv) {
  const a = parseArgs(argv, [], []);
  if (a.help) return console.log(HELP.benchmark), 0;
  if (a._.length !== 1) throw new UsageError("Name one iteration folder.");
  const dir = resolve(a._[0]);
  if (!existsSync(dir)) throw new UsageError(`${dir} does not exist.`);
  const sides = {};
  const perEval = {};
  const ungraded = [];
  for (const ev of subdirs(dir)) {
    for (const side of subdirs(join(dir, ev))) {
      const sd = join(dir, ev, side);
      const runDirs = existsSync(join(sd, "grading.json")) ? [sd] : subdirs(sd).filter((n) => /^run-\d+$/.test(n)).map((n) => join(sd, n));
      for (const rd of runDirs) {
        const file = join(rd, "grading.json");
        const g = readJsonFile(file);
        const res = Array.isArray(g?.assertion_results) ? g.assertion_results : [];
        if (!res.length || res.some((x) => typeof x.passed !== "boolean")) {
          ungraded.push(relative(dir, rd).replace(/\\/g, "/"));
          continue;
        }
        const passed = res.filter((x) => x.passed).length;
        g.summary = { passed, failed: res.length - passed, total: res.length, pass_rate: +(passed / res.length).toFixed(4) };
        writeFileSync(file, JSON.stringify(g, null, 2) + "\n", "utf8");
        const t = readJsonFile(join(rd, "timing.json")) || {};
        const row = { pass_rate: g.summary.pass_rate, time_seconds: (t.duration_ms || 0) / 1000, tokens: t.total_tokens || 0 };
        (sides[side] ||= []).push(row);
        ((perEval[ev] ||= {})[side] ||= []).push(row);
      }
    }
  }
  if (!Object.keys(sides).length && !ungraded.length) throw new UsageError(`${dir} holds no runs. Name an iteration-N folder that \`run\` wrote.`);
  const run_summary = {};
  for (const [side, rows] of Object.entries(sides)) run_summary[side] = summarize(rows);
  const baseline = run_summary.without_skill ? "without_skill" : run_summary.old_skill ? "old_skill" : null;
  if (run_summary.with_skill && baseline) {
    const w = run_summary.with_skill;
    const b = run_summary[baseline];
    const d = (k, n) => +(w[k].mean - b[k].mean).toFixed(n);
    run_summary.delta = { pass_rate: d("pass_rate", 3), time_seconds: d("time_seconds", 1), tokens: d("tokens", 0) };
  }
  const evals = {};
  for (const [ev, bySide] of Object.entries(perEval)) {
    evals[ev] = {};
    for (const [side, rows] of Object.entries(bySide)) evals[ev][side] = summarize(rows).pass_rate.mean;
  }
  const out = { run_summary, baseline, evals, ungraded };
  writeFileSync(join(dir, "benchmark.json"), JSON.stringify(out, null, 2) + "\n", "utf8");
  for (const [side, s] of Object.entries(run_summary)) {
    if (side === "delta") continue;
    const sd = (o) => (s.runs > 1 ? ` ± ${o.stddev}` : "");
    console.log(`${side.padEnd(14)} ${String(s.runs).padStart(3)} run(s) · pass rate ${s.pass_rate.mean}${sd(s.pass_rate)} · ${s.time_seconds.mean}s${sd(s.time_seconds)} · ${s.tokens.mean} tokens${sd(s.tokens)}`);
  }
  if (run_summary.delta) console.log(`delta (with_skill − ${baseline}): pass rate ${run_summary.delta.pass_rate} · ${run_summary.delta.time_seconds}s · ${run_summary.delta.tokens} tokens`);
  if (ungraded.length) console.log(`not graded yet, left out: ${ungraded.join(", ")}`);
  console.log(join(dir, "benchmark.json"));
  return ungraded.length ? 1 : 0;
}

// ---------------------------------------------------------------- triggers

async function cmdTriggers(argv) {
  const a = parseArgs(argv, [], ["skill", "agent", "runs", "description", "fixture", "out", "model", "effort", "max-budget-usd", "jobs"]);
  if (a.help) return console.log(HELP.triggers), 0;
  if (a._.length !== 1) throw new UsageError("Name one queries file.");
  if (!a.skill) throw new UsageError("Give --skill <folder>.");
  if (!existsSync(join(a.skill, "SKILL.md"))) throw new UsageError(`${a.skill} has no SKILL.md.`);
  const file = a._[0];
  let queries;
  try { queries = JSON.parse(readFileSync(file, "utf8")); } catch (e) { throw new UsageError(`${file} is not readable JSON: ${e.message}`); }
  if (!Array.isArray(queries) || !queries.length) throw new UsageError(`${file} must be a list: [{"query": "...", "should_trigger": true}, ...].`);
  for (const [k, q] of queries.entries()) {
    if (typeof q?.query !== "string" || !q.query.trim() || typeof q.should_trigger !== "boolean") throw new UsageError(`Item ${k + 1} of ${file} needs "query" (text) and "should_trigger" (true or false).`);
  }
  const agent = pickAgent(a);
  const runs = positiveInt(a.runs, "runs", 3);
  const jobs = positiveInt(a.jobs, "jobs", 4);
  const fixture = a.fixture ? resolve(a.fixture) : null;
  if (fixture && !existsSync(fixture)) throw new UsageError(`The fixture ${fixture} does not exist.`);
  const name0 = skillName(a.skill);
  const out = resolve(a.out || join(tmpdir(), "skill-runs"));
  const stem = `triggers-${name0}-${basename(file).replace(/\.json$/i, "")}-${agent}`;
  let n = 1;
  while (existsSync(join(out, `${stem}-${n}`))) n++;
  mkdirSync(join(out, `${stem}-${n}`), { recursive: true });
  const root = canonical(join(out, `${stem}-${n}`));
  const cmd = agent === "claude" ? findClaude() : findCodex();
  let skillHome = null;
  if (agent === "claude") {
    skillHome = join(root, "skill-home");
    installSkill(a.skill, join(skillHome, ".claude", "skills"), a.description);
  }
  const list = queries.flatMap((q, i) => Array.from({ length: runs }, (_, r) => ({ q, i, r })));
  const results = await pool(list, jobs, async ({ q, i, r }) => {
    const dir = join(root, `${i + 1}-${r + 1}`);
    const project = join(dir, "project");
    newProject(project, fixture ? [{ src: fixture, dest: project }] : []);
    const trace = join(dir, "trace.jsonl");
    const { turns, events } = await session(agent, cmd, {
      root: dir, project, said: [q.query], maxTurns: 6, timeout: 300, a, trace, skillHome,
      codexSkill: agent === "codex" ? { dir: a.skill, description: a.description } : null,
      tools: ["Read", "Glob", "Grep", "Skill"], sandbox: "read-only",
    });
    const loaded = loadedSkills(toolCalls(events));
    const t = turns[0] || {};
    return { i, hit: loaded.includes(name0), others: loaded.filter((x) => x !== name0), cost: t.cost || 0, tokens: t.tokens || 0, error: !turns.length || Boolean(t.error) };
  });
  const rows = queries.map((q, i) => {
    const mine = results.filter((x) => x.i === i);
    const triggers = mine.filter((x) => x.hit).length;
    const rate = +(triggers / runs).toFixed(3);
    return {
      query: q.query, should_trigger: q.should_trigger, triggers, runs, trigger_rate: rate,
      pass: q.should_trigger ? rate > 0.5 : rate < 0.5, errors: mine.filter((x) => x.error).length,
      others: [...new Set(mine.flatMap((x) => x.others))],
    };
  });
  const cost = results.reduce((s, x) => s + x.cost, 0);
  const tokens = results.reduce((s, x) => s + x.tokens, 0);
  const init = readEvents(join(root, "1-1", "trace.jsonl")).find((e) => e.subtype === "init") || {};
  const summary = {
    skill: name0, agent, description: a.description ?? null, queries: resolve(file),
    model: init.model || (agent === "codex" ? codexModel(a) : a.model) || null, version: init.claude_code_version || (agent === "codex" ? agentVersion(cmd) : null),
    runs, cost: agent === "claude" ? +cost.toFixed(4) : null, tokens,
    passed: rows.filter((x) => x.pass).length, of: rows.length, results: rows,
  };
  writeFileSync(join(root, "results.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");
  for (const x of rows) {
    const what = x.should_trigger ? "should load" : "should not ";
    const note = [x.others.length ? `also loaded: ${x.others.join(", ")}` : "", x.errors ? `${x.errors} run(s) failed` : ""].filter(Boolean).join("; ");
    console.log(`${x.pass ? "PASS" : "FAIL"}  ${x.triggers}/${x.runs}  ${what}  ${x.query.replace(/\s+/g, " ").slice(0, 70)}${note ? "  (" + note + ")" : ""}`);
  }
  console.log(`\n${summary.passed} of ${summary.of} passed · ${summary.cost === null ? "" : money(cost) + " · "}${tokens} tokens · ${agent} · ${join(root, "results.json")}`);
  return rows.some((x) => x.errors) ? 1 : 0;
}

// ---------------------------------------------------------------- guard (the PreToolUse hook of `run`)

const HOME_REF = /(^|[\s"'=(])~(?=[\\/\s"']|$)|\$\{?HOME\}?(?![\w])|%USERPROFILE%|%HOMEPATH%|\$env:(?:USERPROFILE|HOME)\b/i;
const NULL_DEVICES = new Set(["/dev/null", "/dev/stdout", "/dev/stderr", "nul"]);
const WRITE_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);
const SHELL_TOOLS = new Set(["Bash", "PowerShell"]);

function absolutePaths(command) {
  const found = [];
  for (const part of command.split(/&&|\|\||[;&|\n]/)) {
    const words = part.match(/"[^"]*"|'[^']*'|[^\s<>]+/g) || [];
    words.forEach((w, k) => {
      let t = w.replace(/^["']|["']$/g, "");
      if (k === 0) return; // the program itself
      t = t.replace(/^-{1,2}[\w-]+=/, "").replace(/^\d?>>?/, "");
      if (NULL_DEVICES.has(t.toLowerCase())) return;
      if (WIN && /^\/[a-zA-Z]\//.test(t)) t = `${t[1].toUpperCase()}:/${t.slice(3)}`;
      // A network path is \\host\share; "\\`name\\`" inside an escaped string is not one.
      if (/^[a-zA-Z]:[\\/]/.test(t) || /^\\\\[\w.$-]+[\\/]/.test(t) || (!WIN && t.startsWith("/"))) found.push(t);
    });
  }
  return found;
}

function startsSession(command) {
  if (/skill\.mjs["']?\s+(?:run|triggers)\b/.test(command)) return true;
  return command.split(/&&|\|\||[;&|\n]/).some((part) => {
    const first = (part.trim().match(/^"[^"]*"|^'[^']*'|^\S+/) || [""])[0].replace(/^["']|["']$/g, "");
    return /^(?:claude|codex)(?:\.exe|\.cmd)?$/i.test(basename(first));
  });
}

async function cmdGuard(argv) {
  const rootArg = argv[0];
  if (!rootArg) throw new UsageError("guard needs the run folder.");
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  let ev;
  try { ev = JSON.parse(raw); } catch { return 0; }
  const root = canonical(rootArg);
  const input = ev.tool_input || {};
  const block = (why) => {
    process.stderr.write(`${BLOCKED}: ${why} Work inside the run folder ${root}.\n`);
    return 2;
  };
  const tool = String(ev.tool_name || "");
  const target = input.file_path || input.notebook_path;
  if (WRITE_TOOLS.has(tool) && typeof target === "string" && target) {
    const abs = canonical(resolve(ev.cwd || process.cwd(), target));
    return inside(root, abs) ? 0 : block(`${abs} is outside the run folder.`);
  }
  const command = input.command;
  if (SHELL_TOOLS.has(tool) && typeof command === "string") {
    if (startsSession(command)) return block("a test run does not start more agent sessions.");
    if (HOME_REF.test(command)) return block("the command names the home folder.");
    for (const p of absolutePaths(command)) if (!inside(root, canonical(p))) return block(`${p} is outside the run folder.`);
  }
  return 0;
}

// ---------------------------------------------------------------- main

async function main(argv) {
  const [command, ...rest] = argv;
  try {
    if (!command || command === "--help" || command === "-h" || command === "help") {
      console.log(HELP.main);
      return command ? 0 : 2;
    }
    if (command === "check") return cmdCheck(rest);
    if (command === "run") return await cmdRun(rest);
    if (command === "show") return cmdShow(rest);
    if (command === "benchmark") return cmdBenchmark(rest);
    if (command === "triggers") return await cmdTriggers(rest);
    if (command === "guard") return await cmdGuard(rest);
    throw new UsageError(`Unknown command "${command}".`);
  } catch (e) {
    if (e instanceof UsageError) {
      console.error(`${e.message}\nRun \`node skill.mjs ${HELP[command] ? command + " " : ""}--help\` for usage.`);
      return 2;
    }
    console.error(e.message || String(e));
    return 1;
  }
}

process.exitCode = await main(process.argv.slice(2));
