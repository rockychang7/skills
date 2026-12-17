#!/usr/bin/env node
// changelog.mjs: check the format of CHANGELOG.md, or of release notes kept in a tag body.
// Node.js 18+, standard library only. Run `node changelog.mjs --help`.

import { existsSync, readFileSync } from "node:fs";

const HELP = `Usage: node changelog.mjs check [file] [--all]
       node changelog.mjs check --notes <file>

  check [file]            Check the newest version's entry (every version with --all).
                          file defaults to CHANGELOG.md in the current folder.
  check --notes <file>    Check notes kept in a tag body: no "# Changelog", no version heading,
                          only the sections, as ## headings.

Format checked:
  # Changelog                       the first line
  ## 1.4.0 - 2026-11-24             version and release date, newest first
  ### Breaking Changes              then, in this order and only when they have items:
  ### Added                           Breaking Changes, Added, Changed, Fixed
  ### Changed                       or, for an entry in Chinese:
  ### Fixed                           不兼容改动, 新增, 调整, 修复
Also: no text before the first section, no empty section, no commit hashes or commit messages.
A breaking change without "upgrade" or "migrate" (升级, 迁移) gets a reminder: read it again and make sure
it says what the user does. So does a newest version dated other than today (this computer's clock).
Reminders do not change the exit code.

Exit codes: 0 no problems, 1 problems found, 2 wrong usage or no file.
Examples:
  node changelog.mjs check
  node changelog.mjs check docs/CHANGELOG.md --all
  node changelog.mjs check --notes /tmp/rein-0.8.0-notes.md`;

const SECTIONS = {
  en: ["Breaking Changes", "Added", "Changed", "Fixed"],
  zh: ["不兼容改动", "新增", "调整", "修复"],
};
const VERSION_HEADING = /^## (\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?) - (\d{4}-\d{2}-\d{2})$/;
const ANY_VERSION = /^#{1,2}\s+\[?v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\]?/;
const COMMIT_MSG = /^\s*[-*]\s+(?:feat|fix|chore|refactor|docs|test|perf|build|ci|style)(?:\([^)]*\))?!?:\s/i;
const UPGRADE = /to upgrade|upgrad|migrat|升级|迁移/i;
const HASH = /(?<![0-9A-Za-z#])(?=[0-9a-f]*[0-9])(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}(?![0-9A-Za-z])/;

function readLines(file) {
  if (!existsSync(file)) {
    console.error(`${file}: no such file. Pass the file's path, or run from the folder that has CHANGELOG.md.`);
    process.exit(2);
  }
  return readFileSync(file, "utf8").replace(/^﻿/, "").split(/\r?\n/);
}

// Headings outside fenced code blocks: { level, text, raw, line (0-based) }
function headings(lines) {
  const out = [];
  let fence = null;
  lines.forEach((l, i) => {
    const f = l.match(/^\s*(```|~~~)/);
    if (f) { fence = fence === f[1] ? null : fence ?? f[1]; return; }
    if (fence) return;
    const h = l.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (h) out.push({ level: h[1].length, text: h[2], raw: l, line: i });
  });
  return out;
}

// Version entries: a level-2 heading, or an old-style level-1 version heading; ends at the next one.
function entries(lines) {
  const hs = headings(lines);
  const starts = hs.filter((h) => h.level === 2 || (h.level === 1 && ANY_VERSION.test(h.raw)));
  return starts.map((h, k) => {
    const end = k + 1 < starts.length ? starts[k + 1].line : lines.length;
    const v = h.raw.match(ANY_VERSION);
    return { heading: h, start: h.line, end, version: v ? v[1] : null, inner: hs.filter((x) => x.line > h.line && x.line < end) };
  });
}

function cmpSemver(a, b) {
  const split = (v) => (v.includes("-") ? [v.slice(0, v.indexOf("-")), v.slice(v.indexOf("-") + 1)] : [v, null]);
  const [ma, pa] = split(a);
  const [mb, pb] = split(b);
  const na = ma.split(".").map(Number), nb = mb.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (na[i] !== nb[i]) return na[i] - nb[i];
  if (pa === pb) return 0;
  if (pa === null) return 1;
  if (pb === null) return -1;
  const xa = pa.split("."), xb = pb.split(".");
  for (let i = 0; i < Math.max(xa.length, xb.length); i++) {
    if (xa[i] === undefined) return -1;
    if (xb[i] === undefined) return 1;
    const da = /^\d+$/.test(xa[i]), db = /^\d+$/.test(xb[i]);
    if (da && db && Number(xa[i]) !== Number(xb[i])) return Number(xa[i]) - Number(xb[i]);
    if (da !== db) return da ? -1 : 1;
    if (xa[i] !== xb[i]) return xa[i] < xb[i] ? -1 : 1;
  }
  return 0;
}

function validDate(s) {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Today on this computer's clock, as YYYY-MM-DD.
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Top-level list items between two lines: { line (0-based), text }, with their continuation lines and
// their sub-items joined in, so a change written as an item with sub-items counts as one.
function items(lines, from, to) {
  const out = [];
  let base = null;
  for (let i = from; i < to; i++) {
    const m = lines[i].match(/^(\s*)[-*]\s+/);
    if (m && (base === null || m[1].length <= base)) {
      base = m[1].length;
      out.push({ line: i, text: lines[i] });
    } else if (out.length && lines[i].trim() && /^\s+/.test(lines[i])) {
      out[out.length - 1].text += " " + lines[i].trim();
    }
  }
  return out;
}

// The sections of one entry (### headings) or of tag-body notes (## headings), lines [from, to).
// hs: the headings in that range; at: the 1-based line problems about the whole range point to;
// above(h): the problem for a heading above the section level.
function checkSections(lines, { hs, from, to, level, at, what, above, add }) {
  const mark = "#".repeat(level);
  const secs = hs.filter((h) => h.level === level);
  for (const h of hs.filter((h) => h.level < level)) add(h.line + 1, above(h));
  if (secs.length === 0) {
    add(at, `${what} has no sections. Put each change under ${SECTIONS.en.map((s) => `${mark} ${s}`).join(", ")}.`);
  }

  const firstSec = secs.length ? secs[0].line : to;
  for (let i = from; i < firstSec; i++) {
    // a heading above the section level already has its own problem
    if (lines[i].trim() && !hs.some((h) => h.line === i && h.level < level)) {
      add(i + 1, `text before the first section. Move it under one of the ${mark} sections, or remove it.`);
      break;
    }
  }

  const lang = secs.length && SECTIONS.zh.includes(secs[0].text) ? "zh" : "en";
  const names = SECTIONS[lang];
  let last = -1;
  const seen = new Set();
  secs.forEach((h, k) => {
    const idx = names.indexOf(h.text);
    if (idx < 0) {
      const other = SECTIONS[lang === "en" ? "zh" : "en"].includes(h.text);
      add(h.line + 1, other
        ? `"${h.text}" mixes languages in ${what}. Use ${names.join(", ")}.`
        : ANY_VERSION.test(h.raw)
          ? `"${h.raw}" is a version heading. Notes for a tag body have only the sections; the tag carries the version.`
          : `"${mark} ${h.text}" is not a section name. Use one of: ${names.join(", ")}.`);
      return;
    }
    if (seen.has(h.text)) add(h.line + 1, `"${mark} ${h.text}" appears twice. Merge the two into one.`);
    else if (idx < last) add(h.line + 1, `"${mark} ${h.text}" is out of order. The order is: ${names.join(", ")}.`);
    seen.add(h.text);
    last = Math.max(last, idx);
    const end = k + 1 < secs.length ? secs[k + 1].line : to;
    if (!lines.slice(h.line + 1, end).some((l) => l.trim())) {
      add(h.line + 1, `"${mark} ${h.text}" is empty. Remove the section when it has nothing.`);
    }
    if (idx === 0) {
      for (const item of items(lines, h.line + 1, end)) {
        if (!UPGRADE.test(item.text)) {
          add(item.line + 1, lang === "zh"
            ? "a breaking change without 升级 or 迁移. If it already says what the user does, leave it; if not, end it with \"升级方法：<what the user does>\"."
            : "a breaking change without \"upgrade\" or \"migrate\". If it already says what the user does, leave it; if not, end it with \"To upgrade: <what the user does>\".",
            "reminder");
        }
      }
    }
  });

  let fence = false;
  for (let i = from; i < to; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) { fence = !fence; continue; }
    if (fence) continue;
    const text = lines[i].replace(/`[^`]*`/g, "").replace(/\]\([^)]*\)/g, "]");
    if (COMMIT_MSG.test(lines[i])) add(i + 1, "this item is a commit message. Say what a user notices instead.");
    const h = text.match(HASH);
    if (h) add(i + 1, `"${h[0]}" looks like a commit hash. Say what changed for the user instead.`);
  }
}

function checkEntry(lines, e, add) {
  const at = e.start + 1;
  const m = e.heading.raw.match(VERSION_HEADING);
  if (!m) {
    add(at, `the version heading "${e.heading.raw}" is not "## <version> - <YYYY-MM-DD>". Write it like "## 1.4.0 - 2026-11-24".`);
  } else if (!validDate(m[2])) {
    add(at, `${m[2]} is not a real date. Write the release date as YYYY-MM-DD.`);
  }
  checkSections(lines, {
    hs: e.inner, from: e.start + 1, to: e.end, level: 3, at, what: "the entry", add,
    above: (h) => `"${h.raw}" splits the entry. Use one of the ### sections, or move it out of the changelog.`,
  });
}

// Problems set the exit code; reminders only point at lines to read again.
function report(file, found, scope) {
  found.sort((x, y) => x.line - y.line);
  for (const p of found) console.log(`${file}:${p.line}: ${p.kind === "reminder" ? "reminder: " : ""}${p.msg}`);
  const n = found.filter((p) => p.kind !== "reminder").length;
  const r = found.length - n;
  const reminders = r ? ` ${r} reminder(s): read those items again.` : "";
  console.log((n ? `${n} problem(s) in ${scope}.` : `No problems in ${scope}.`) + reminders);
  return n ? 1 : 0;
}

function check(file, all) {
  const lines = readLines(file);
  const problems = [];
  const add = (line, msg, kind = "problem") => problems.push({ line, msg, kind });

  const first = lines.findIndex((l) => l.trim());
  if (first < 0 || lines[first].trim() !== "# Changelog") {
    add(first < 0 ? 1 : first + 1, 'the file does not start with "# Changelog". Put that heading on the first line.');
  }

  const es = entries(lines);
  if (es.length === 0) {
    add(1, 'no version entries. Add one like "## 1.0.0 - 2026-11-24" below "# Changelog".');
  } else {
    for (const e of all ? es : [es[0]]) checkEntry(lines, e, add);
    // Only the newest version: older ones were released on other days.
    const date = es[0].heading.raw.match(VERSION_HEADING)?.[2];
    if (date && validDate(date) && date !== today()) {
      add(es[0].start + 1, `${date} is not today (${today()}). If it is not the release date the user gave, write today's date.`, "reminder");
    }
    // Without --all: the newest entry against every other. With --all: each entry against the next, and duplicates.
    const pairs = [];
    if (all) {
      const seenAt = new Map();
      for (const e of es) {
        if (!e.version) continue;
        if (seenAt.has(e.version)) add(e.start + 1, `version ${e.version} appears twice (line ${seenAt.get(e.version)} too). Keep one entry per version.`);
        else seenAt.set(e.version, e.start + 1);
      }
      const vs = es.filter((e) => e.version);
      for (let k = 0; k + 1 < vs.length; k++) pairs.push([vs[k], vs[k + 1], false]);
    } else if (es[0].version) {
      // compare with the highest older version only, so one misplaced entry gives one problem
      const top = es.slice(1).filter((b) => b.version).sort((x, y) => cmpSemver(y.version, x.version))[0];
      if (top) pairs.push([es[0], top, true]);
    }
    for (const [a, b, dup] of pairs) {
      const c = cmpSemver(a.version, b.version);
      if (c === 0 && dup) add(a.start + 1, `version ${a.version} already has an entry at line ${b.start + 1}. Keep one entry per version.`);
      else if (c < 0) add(a.start + 1, `${a.version} is above ${b.version} (line ${b.start + 1}). Newest versions go first.`);
    }
  }

  const scope = all ? "all versions" : es.length ? `version ${es[0].version ?? "(unreadable)"}` : "the file";
  return report(file, problems, scope);
}

function checkNotes(file) {
  const lines = readLines(file);
  const problems = [];
  const add = (line, msg, kind = "problem") => problems.push({ line, msg, kind });
  checkSections(lines, {
    hs: headings(lines), from: 0, to: lines.length, level: 2, at: 1, what: "the notes", add,
    above: (h) => `"${h.raw}" is a title. Notes for a tag body have only the ## sections; the tag carries the version. Remove it.`,
  });
  return report(file, problems, "the notes");
}

function main(argv) {
  if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) {
    console.log(HELP);
    return argv.length === 0 ? 2 : 0;
  }
  const [cmd, ...rest] = argv;
  if (cmd !== "check") {
    console.error(`unknown command "${cmd}". The command is check; run with --help.`);
    return 2;
  }
  const flags = rest.filter((a) => a.startsWith("--"));
  const args = rest.filter((a) => !a.startsWith("--"));
  const bad = flags.filter((f) => f !== "--all" && f !== "--notes");
  if (bad.length) { console.error(`unknown option ${bad[0]}. Run with --help.`); return 2; }
  if (args.length > 1) { console.error("check takes one file. Run with --help."); return 2; }
  if (flags.includes("--notes")) {
    if (flags.includes("--all")) { console.error("--notes checks one set of notes; it does not take --all."); return 2; }
    if (args.length === 0) { console.error("check --notes needs the notes file, like: check --notes /tmp/notes.md"); return 2; }
    return checkNotes(args[0]);
  }
  return check(args[0] ?? "CHANGELOG.md", flags.includes("--all"));
}

process.exitCode = main(process.argv.slice(2));
