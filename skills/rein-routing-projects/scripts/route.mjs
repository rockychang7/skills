#!/usr/bin/env node
// route.mjs: the script of the rein-routing-projects skill (setup, scan, evidence, who-uses).
// Node.js 18+, no dependencies. It ships inside the skill and is replaced whenever the skill is upgraded, so nothing
// of any one person lives here: their project folders, tools and custom checks are in their router repository's
// router.json, and their project descriptions in registry/notes.json.
// The router repository is --router <dir>, or else the nearest folder upward from the current one with a router.json.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = fs.realpathSync(path.dirname(fileURLToPath(import.meta.url)));
const SKILL_DIR = path.dirname(HERE);
const BLOCK = /<!-- rein-routing-projects:begin -->[\s\S]*?<!-- rein-routing-projects:end -->/;
const TOOLS = ['claude-code', 'codex', 'opencode', 'antigravity'];
const BUILT_IN = ['skill', 'maven', 'npm', 'text'];
const SKILL_DIRS = ['.agents/skills', '.claude/skills', '.opencode/skills'];
const NPM_DEPS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
const POM_SKIP = new Set(['target', 'node_modules', 'src', 'build', 'dist', 'out']);

const show = (p) => p.split(path.sep).join('/');
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const readJson = (f, fallback) => { const t = read(f); if (t === null) return fallback; try { return JSON.parse(t); } catch { return undefined; } };
const has = (dir, ...p) => fs.existsSync(path.join(dir, ...p));
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const entries = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; } };
const git = (dir, ...args) => { try { return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
const option = (args, name) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] !== undefined && !args[i + 1].startsWith('--') ? args[i + 1] : null; };
const positional = (args, valued) => args.filter((a, i) => !a.startsWith('--') && !valued.includes(args[i - 1]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fail = (msg, code = 2) => { console.error(msg); process.exit(code); };

// The same folder can be spelled several ways on Windows (short names, letter case); compare real paths
function canon(p) {
  let base = path.resolve(p);
  const rest = [];
  while (!fs.existsSync(base) && path.dirname(base) !== base) { rest.unshift(path.basename(base)); base = path.dirname(base); }
  try { base = fs.realpathSync.native(base); } catch { /* keep as is */ }
  const full = path.join(base, ...rest);
  return process.platform === 'win32' ? full.toLowerCase() : full;
}
const samePath = (a, b) => canon(a) === canon(b);
const realPath = (p) => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };

// A Claude Code permission rule for everything under a folder: //c/Users/x/** on Windows, //home/x/** elsewhere
function rulePath(dir) {
  const p = show(realPath(dir)).replace(/\/+$/, '');
  const m = p.match(/^([A-Za-z]):(\/.*)?$/);
  return m ? `//${m[1].toLowerCase()}${m[2] || ''}/**` : `/${p}/**`;
}

// Rules alone did not stop Claude Code from editing a "work inside" project from the router session, so its settings
// here make such edits ask first (a headless run refuses them). Scan keeps the list in step with the index and leaves
// every other entry in the settings alone.
function guardClaude(router, conf, rows, previous) {
  if (!toolsOf(conf).includes('claude-code')) return { rules: [], note: null };
  const file = path.join(router, '.claude', 'settings.json');
  const cur = readJson(file, {});
  if (cur === undefined) return { rules: previous, note: 'skipped: .claude/settings.json is not valid JSON, so the ask-first rules for work-inside projects were not updated' };
  const rules = rows.filter((r) => r.enter === 'inside').flatMap((r) => [`Edit(${rulePath(r.path)})`, `Write(${rulePath(r.path)})`]);
  const kept = (cur.permissions?.ask || []).filter((x) => !previous.includes(x));
  const ask = [...kept, ...rules.filter((x) => !kept.includes(x))];
  if (JSON.stringify(ask) !== JSON.stringify(cur.permissions?.ask || [])) {
    const next = { ...cur, permissions: { ...(cur.permissions || {}), ask } };
    if (!ask.length) delete next.permissions.ask;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(next, null, 2) + '\n');
  }
  return { rules, note: null };
}

/* ---------- the router repository and its router.json ---------- */

function checkConf(c) {
  if (!c || typeof c !== 'object') return 'The answers must be a JSON object.';
  if (!Array.isArray(c.roots) || !c.roots.length) return 'roots: list at least one folder that holds projects, e.g. [{"path": "D:/code"}].';
  for (const r of c.roots) {
    if (!r || typeof r.path !== 'string' || !path.isAbsolute(r.path)) return 'Every entry in roots needs an absolute "path".';
    if (r.groups && (!Array.isArray(r.groups) || r.groups.some((g) => typeof g !== 'string' || !g))) return 'groups: a list of sub-folder names.';
  }
  if (c.tools && (!Array.isArray(c.tools) || c.tools.some((t) => !TOOLS.includes(t)))) return `tools: pick from ${TOOLS.join(', ')}.`;
  if (c.language && !['en', 'zh'].includes(c.language)) return 'language: "en" or "zh".';
  if (c.checks && (!Array.isArray(c.checks) || c.checks.some((k) => !k || typeof k.name !== 'string' || typeof k.how !== 'string' || !k.name || !k.how || BUILT_IN.includes(k.name)))) {
    return `checks: each needs a "name" (not ${BUILT_IN.join(', ')}) and a "how".`;
  }
  return null;
}
const langOf = (conf) => (conf.language === 'zh' ? 'zh' : 'en');
const toolsOf = (conf) => (conf.tools?.length ? conf.tools : TOOLS);

function findRouter(args) {
  const given = option(args, '--router');
  if (given) return path.resolve(given);
  for (let d = process.cwd(); ; d = path.dirname(d)) {
    if (has(d, 'router.json')) return d;
    if (path.dirname(d) === d) return null;
  }
}

function loadRouter(args) {
  const router = findRouter(args);
  if (!router || !has(router, 'router.json')) fail('No router repository here (no router.json in this folder or above). Run inside one, or pass --router <dir>. To build one, the user invokes the rein-routing-projects skill.');
  const conf = readJson(path.join(router, 'router.json'), null);
  const problem = checkConf(conf);
  if (problem) fail(`router.json: ${problem}`);
  return { router, conf };
}

/* ---------- projects: every folder directly under a root (or under one of its groups) ---------- */

function listProjects(conf, router) {
  const found = [];
  for (const r of conf.roots) for (const g of r.groups?.length ? r.groups : ['']) {
    const base = path.resolve(r.path, g);
    const section = g ? `${r.path.replace(/[\\/]+$/, '')}/${g}` : r.path;
    for (const e of entries(base)) {
      const dir = path.join(base, e.name);
      if (e.name.startsWith('.') || !isDir(dir)) continue;
      if (router && samePath(dir, router)) continue;
      found.push({ name: e.name, section, dir });
    }
  }
  const count = {};
  for (const p of found) count[p.name] = (count[p.name] || 0) + 1;
  for (const p of found) p.id = count[p.name] > 1 ? `${path.basename(path.dirname(p.dir))}/${p.name}` : p.name;
  return found;
}

// What a project carries that a session started elsewhere does not pick up (measured on all four tools):
// with any of these, the work has to happen inside the project.
function carriesOf(dir) {
  const c = [];
  if (SKILL_DIRS.some((s) => entries(path.join(dir, s)).length)) c.push('skills');
  if (has(dir, '.claude', 'settings.json') || has(dir, '.claude', 'settings.local.json')) c.push('claude-settings');
  if (entries(path.join(dir, '.claude', 'agents')).length || entries(path.join(dir, '.claude', 'commands')).length) c.push('claude-agents');
  if (has(dir, '.mcp.json') || has(dir, '.agents', 'mcp_config.json')) c.push('mcp');
  if (has(dir, '.agents', 'hooks.json')) c.push('hooks');
  if (has(dir, '.codex', 'config.toml') || has(dir, '.codex', 'hooks.json')) c.push('codex-config');
  if (has(dir, 'opencode.json') || has(dir, 'opencode.jsonc') || isDir(path.join(dir, '.opencode'))) c.push('opencode-config');
  return c;
}

function describe(dir) {
  const rules = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'].filter((f) => has(dir, f));
  const carries = carriesOf(dir);
  const stack = [['pom.xml', 'maven'], ['build.gradle', 'gradle'], ['build.gradle.kts', 'gradle'], ['package.json', 'node'], ['go.mod', 'go'],
    ['pyproject.toml', 'python'], ['requirements.txt', 'python'], ['Cargo.toml', 'rust']].filter(([f]) => has(dir, f)).map(([, s]) => s);
  const isGit = has(dir, '.git');
  return {
    git: isGit,
    remote: isGit ? git(dir, 'remote', 'get-url', 'origin').replace(/^(https?:\/\/)[^@/]+@/, '$1') : '',
    last_commit: isGit ? git(dir, 'log', '-1', '--format=%cs') : '',
    rules, carries, enter: carries.length ? 'inside' : 'here', stack: [...new Set(stack)],
  };
}

/* ---------- who offers what to whom: Maven artifacts, npm packages, skills ---------- */

function pomFiles(dir, depth = 0) {
  const out = [];
  for (const e of entries(dir)) {
    if (e.isFile() && e.name === 'pom.xml') out.push(path.join(dir, e.name));
    else if (e.isDirectory() && depth < 3 && !POM_SKIP.has(e.name) && !e.name.startsWith('.')) out.push(...pomFiles(path.join(dir, e.name), depth + 1));
  }
  return out;
}
const tag = (text, t) => text.match(new RegExp(`<${t}>\\s*([^<]+?)\\s*</${t}>`))?.[1];
function readPom(file) {
  const raw = (read(file) || '').replace(/<!--[\s\S]*?-->/g, '');
  const parent = raw.match(/<parent>[\s\S]*?<\/parent>/)?.[0] || '';
  const outer = /<(dependencyManagement|dependencies|build|profiles|reporting|repositories|pluginRepositories|distributionManagement)>[\s\S]*?<\/\1>/g;
  const own = raw.replace(/<parent>[\s\S]*?<\/parent>/, '').replace(outer, '');
  const uses = raw.replace(/<(dependencyManagement|build)>[\s\S]*?<\/\1>/g, '');
  const deps = [...uses.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)]
    .map((m) => ({ groupId: tag(m[1], 'groupId'), artifactId: tag(m[1], 'artifactId'), version: tag(m[1], 'version') }))
    .filter((d) => d.artifactId);
  return {
    artifactId: tag(own, 'artifactId'), groupId: tag(own, 'groupId') || tag(parent, 'groupId'),
    version: tag(own, 'version') || tag(parent, 'version'), name: tag(own, 'name'), description: tag(own, 'description'), deps,
  };
}

// Skills a project offers (it publishes skills/<name>/SKILL.md, or keeps its own in an agent folder)
// and skills it uses (installed copies or links, and entries in skills-lock.json)
function skillsOf(dir) {
  const offers = new Set();
  const uses = new Set();
  for (const e of entries(path.join(dir, 'skills'))) {
    const d = path.join(dir, 'skills', e.name);
    if (!isDir(d)) continue;
    if (has(d, 'SKILL.md')) offers.add(e.name);
    else for (const f of entries(d)) if (has(d, f.name, 'SKILL.md')) offers.add(f.name);
  }
  const lock = readJson(path.join(dir, 'skills-lock.json'), {})?.skills || {};
  for (const n of Object.keys(lock)) uses.add(n);
  for (const s of SKILL_DIRS) {
    const base = path.join(dir, s);
    let realBase;
    try { realBase = fs.realpathSync(base); } catch { continue; }
    for (const e of entries(base)) {
      const p = path.join(base, e.name);
      if (!isDir(p) || !has(p, 'SKILL.md')) continue;
      let linked;
      try { linked = fs.lstatSync(p).isSymbolicLink() || !samePath(fs.realpathSync(p), path.join(realBase, e.name)); } catch { linked = false; }
      if (lock[e.name] || linked) uses.add(e.name); else offers.add(e.name);
    }
  }
  return { offers, uses };
}

function exchange(p) {
  const offers = [];
  const takes = [];
  for (const f of pomFiles(p.dir)) {
    const pom = readPom(f);
    if (pom.artifactId) offers.push({ kind: 'maven', name: pom.artifactId, group: pom.groupId });
    for (const d of pom.deps) takes.push({ kind: 'maven', name: d.artifactId, group: d.groupId });
  }
  const pkg = readJson(path.join(p.dir, 'package.json'), null);
  if (pkg?.name) offers.push({ kind: 'npm', name: pkg.name });
  for (const k of NPM_DEPS) for (const n of Object.keys(pkg?.[k] || {})) takes.push({ kind: 'npm', name: n });
  const s = skillsOf(p.dir);
  for (const n of s.offers) offers.push({ kind: 'skill', name: n });
  for (const n of s.uses) takes.push({ kind: 'skill', name: n });
  return { offers, takes };
}

// Maven coordinates match on artifactId, and on groupId too when both sides state a real one
const unknownGroup = (g) => !g || g.includes('${');
const matches = (o, t) => o.kind === t.kind && o.name === t.name && (o.kind !== 'maven' || unknownGroup(o.group) || unknownGroup(t.group) || o.group === t.group);
const label = (x) => (x.kind === 'maven' && !unknownGroup(x.group) ? `maven ${x.group}:${x.name}` : `${x.kind} ${x.name}`);

function addUsage(projects) {
  const byName = new Map();
  for (const p of projects) {
    Object.assign(p, exchange(p));
    for (const o of p.offers) {
      const k = `${o.kind} ${o.name}`;
      if (!byName.has(k)) byName.set(k, []);
      byName.get(k).push({ p, o });
    }
    p.used_by = [];
  }
  for (const q of projects) {
    const seen = new Set();
    for (const t of q.takes) for (const { p, o } of byName.get(`${t.kind} ${t.name}`) || []) {
      const k = `${p.id}|${label(o)}`;
      if (p === q || !matches(o, t) || seen.has(k)) continue;
      seen.add(k);
      p.used_by.push({ project: q.id, via: label(o) });
    }
  }
}

/* ---------- scan: the project index ---------- */

const TEXT = {
  en: {
    title: '# Project index',
    head: (date, n, missing) => `Scanned ${date}: ${n} projects, ${missing} without a description. Generated by \`route.mjs scan\`; do not edit by hand (descriptions and aliases live in \`notes.json\`).`,
    aka: (a) => ` (also: ${a.join(', ')})`, none: '(no description yet)', draft: ' [AI draft, not confirmed]',
    here: 'edit here', inside: (c) => `work inside (carries ${c.join(', ')}; do not edit from the router session)`, rules: (r) => `rules: ${r}`, noRules: 'no rules file',
    proxy: (r) => `proxy rules: ${r}`, usedBy: (n) => `used by ${n} project${n === 1 ? '' : 's'}`, notGit: 'not a git repository',
  },
  zh: {
    title: '# 项目索引',
    head: (date, n, missing) => `${date} 扫描：共 ${n} 个项目，${missing} 个还没写说明。由 \`route.mjs scan\` 生成，不要手改（说明和别名写在 \`notes.json\`）。`,
    aka: (a) => `（又叫 ${a.join('、')}）`, none: '（还没写说明）', draft: '〔AI 起草，待确认〕',
    here: '可直接改', inside: (c) => `进项目里做（带着 ${c.join('、')}；别在路由仓库的会话里改）`, rules: (r) => `规则：${r}`, noRules: '没有规则文件',
    proxy: (r) => `代管规则：${r}`, usedBy: (n) => `被 ${n} 个项目用`, notGit: '不是 git 仓库',
  },
};

function cmdScan(args) {
  const { router, conf } = loadRouter(args);
  const reg = path.join(router, 'registry');
  const notes = readJson(path.join(reg, 'notes.json'), {});
  if (notes === undefined) fail('registry/notes.json is not valid JSON; fix it first.');
  const projects = listProjects(conf, router);
  addUsage(projects);
  const date = today();
  const rows = projects.map((p) => {
    const n = notes[p.id] || {};
    const proxy = path.join(router, 'rules', `${p.id.replace(/\//g, '--')}.md`);
    const users = [...new Set(p.used_by.map((u) => u.project))];
    return {
      id: p.id, section: p.section, path: show(p.dir), ...describe(p.dir),
      proxy_rules: fs.existsSync(proxy) ? show(path.relative(router, proxy)) : '',
      about: n.about || '', aliases: n.aliases || [], draft: !!n.draft,
      used_by: p.used_by, used_by_count: users.length, offers: [...new Set(p.offers.map(label))],
    };
  }).sort((a, b) => a.section.localeCompare(b.section) || a.id.localeCompare(b.id));
  const missing = rows.filter((r) => !r.about);
  const T = TEXT[langOf(conf)];
  const line = (r) => [
    `- ${r.id}${r.aliases.length ? T.aka(r.aliases) : ''}${langOf(conf) === 'zh' ? '：' : ': '}${r.about || T.none}${r.about && r.draft ? T.draft : ''}`,
    r.path, r.enter === 'inside' ? T.inside(r.carries) : T.here, r.rules.length ? T.rules(r.rules.join(', ')) : T.noRules,
    ...(r.proxy_rules ? [T.proxy(r.proxy_rules)] : []), ...(r.used_by_count ? [T.usedBy(r.used_by_count)] : []),
    ...(r.stack.length ? [r.stack.join('+')] : []), ...(r.git ? [] : [T.notGit]),
  ].join(' | ');
  const sections = [...new Set(rows.map((r) => r.section))];
  const index = [T.title, '', T.head(date, rows.length, missing.length), '',
    ...sections.flatMap((s) => [`## ${s}`, '', ...rows.filter((r) => r.section === s).map(line), ''])].join('\n');
  fs.mkdirSync(reg, { recursive: true });
  const previous = readJson(path.join(reg, 'projects.json'), {})?.claude_ask_rules || [];
  const guard = guardClaude(router, conf, rows, previous);
  fs.writeFileSync(path.join(reg, 'projects.json'), JSON.stringify({ scanned_at: date, count: rows.length, claude_ask_rules: guard.rules, projects: rows }, null, 2) + '\n');
  if (guard.note) console.log(guard.note);
  fs.writeFileSync(path.join(reg, 'index.md'), index);
  if (!has(reg, 'notes.json')) fs.writeFileSync(path.join(reg, 'notes.json'), '{}\n');
  console.log(`Scanned ${rows.length} projects into registry/index.md and registry/projects.json.`);
  console.log(`Work inside: ${rows.filter((r) => r.enter === 'inside').map((r) => r.id).join(', ') || 'none'}.`);
  console.log(`Used by other projects: ${rows.filter((r) => r.used_by_count).map((r) => `${r.id} (${r.used_by_count})`).join(', ') || 'none'}.`);
  const stale = Object.keys(notes).filter((k) => !rows.some((r) => r.id === k));
  if (stale.length) console.log(`notes.json has entries for projects not found any more: ${stale.join(', ')}. Ask the user whether they were renamed or removed.`);
  if (missing.length) {
    console.log(`Without a description (${missing.length}): ${missing.map((r) => r.id).join(', ')}.`);
    console.log(`Draft them: run \`route.mjs evidence\` and follow ${show(path.join(SKILL_DIR, 'references', 'describing-projects.md'))}.`);
  }
  return 0;
}

/* ---------- evidence: what an agent needs to draft a project's description ---------- */

function headOf(text, lines, chars) {
  if (!text) return '';
  const keep = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^(!\[|\[!\[|<img|<p|<\/p|<a |<!--)/i.test(l)).slice(0, lines).join('\n');
  return keep.length > chars ? `${keep.slice(0, chars)}…` : keep;
}
const firstFile = (dir, test) => { const e = entries(dir).find((x) => x.isFile() && test(x.name)); return e ? read(path.join(dir, e.name)) : null; };
// The start of the file a project runs from: without a README, its opening comment is often the only line saying
// what the project is for.
const ENTRY_NAMES = ['index.js', 'cli.js', 'main.js', 'server.js', 'app.js', 'src/index.js', 'src/index.ts', 'src/cli.js',
  'src/main.ts', 'main.py', '__main__.py', 'app.py', 'main.go', 'src/main.rs', 'src/lib.rs'];
function entryOf(dir, pkg) {
  const named = [];
  if (pkg && typeof pkg.bin === 'string') named.push(pkg.bin);
  else if (pkg && pkg.bin && typeof pkg.bin === 'object') named.push(...Object.values(pkg.bin));
  if (pkg && typeof pkg.main === 'string') named.push(pkg.main);
  for (const rel of [...named, ...ENTRY_NAMES]) {
    const f = path.join(dir, String(rel));
    try { if (fs.statSync(f).isFile()) return { file: String(rel).replace(/\\/g, '/').replace(/^\.\//, ''), head: headOf(read(f), 12, 600) }; } catch { /* next */ }
  }
  return undefined;
}

function cmdEvidence(args) {
  const { router, conf } = loadRouter(args);
  const notes = readJson(path.join(router, 'registry', 'notes.json'), {}) || {};
  const wanted = positional(args, ['--router', '--limit']);
  const limit = Number(option(args, '--limit')) || 20;
  const all = listProjects(conf, router).filter((p) => (wanted.length ? wanted.includes(p.id) || wanted.includes(p.name) : !notes[p.id]?.about));
  const list = all.slice(0, limit).map((p) => {
    const pkg = readJson(path.join(p.dir, 'package.json'), null);
    const pom = has(p.dir, 'pom.xml') ? readPom(path.join(p.dir, 'pom.xml')) : null;
    const isGit = has(p.dir, '.git');
    return {
      id: p.id, path: show(p.dir),
      readme: headOf(firstFile(p.dir, (n) => /^readme(\.|$)/i.test(n)), 25, 1200),
      rules: headOf(read(path.join(p.dir, 'AGENTS.md')) || read(path.join(p.dir, 'CLAUDE.md')), 10, 500),
      package: pkg ? { name: pkg.name, description: pkg.description, bin: pkg.bin } : undefined,
      entry: entryOf(p.dir, pkg),
      maven: pom ? { artifactId: pom.artifactId, name: pom.name, description: pom.description } : undefined,
      top: entries(p.dir).filter((e) => !e.name.startsWith('.')).map((e) => (e.isDirectory() ? `${e.name}/` : e.name)).slice(0, 30),
      remote: isGit ? git(p.dir, 'remote', 'get-url', 'origin').replace(/^(https?:\/\/)[^@/]+@/, '$1') : '',
      last_commit: isGit ? git(p.dir, 'log', '-1', '--format=%cs') : '',
    };
  });
  console.log(JSON.stringify({ shown: list.length, more: all.length - list.length, projects: list }, null, 2));
  return 0;
}

/* ---------- who-uses: find, right now, who uses a shared thing (read-only; no dependency table is kept) ---------- */

function hashDir(dir) {
  const h = crypto.createHash('sha256');
  const walk = (d) => {
    for (const e of entries(d).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
      if (isDir(p)) walk(p); else h.update(e.name).update(fs.readFileSync(p));
    }
  };
  try { walk(fs.realpathSync(dir)); return h.digest('hex').slice(0, 8); } catch { return null; }
}

function cmdWhoUses(args) {
  const { router, conf } = loadRouter(args);
  const [kind, name] = positional(args, ['--router']);
  if (!kind || !name) { console.error('usage: route.mjs who-uses <skill|maven|npm|text|a check from router.json> <name>'); return 2; }
  const projects = listProjects(conf, router);
  const hits = [];
  if (kind === 'skill') {
    const home = os.homedir();
    const spots = [
      ...projects.flatMap((p) => [...SKILL_DIRS, 'skills'].map((s) => ({ where: p.id, dir: path.join(p.dir, s, name), lock: path.join(p.dir, 'skills-lock.json') }))),
      ...['.agents/skills', '.claude/skills', '.codex/skills', '.config/opencode/skills', '.gemini/config/skills']
        .map((s) => ({ where: `global ~/${s}`, dir: path.join(home, s, name) })),
    ];
    const seen = new Map();
    for (const s of spots) {
      if (!isDir(s.dir) || !has(s.dir, 'SKILL.md')) continue;
      const real = canon(fs.realpathSync(s.dir));
      const lock = s.lock ? readJson(s.lock, {})?.skills?.[name] : null;
      hits.push({
        where: s.where, folder: show(s.dir), fingerprint: hashDir(s.dir),
        same_as: seen.get(real) || '', source: lock ? (lock.source || lock.sourceUrl || '') : '',
      });
      if (!seen.has(real)) seen.set(real, s.where);
    }
  } else if (kind === 'maven') {
    const [group, artifact] = name.includes(':') ? name.split(':') : [null, name];
    for (const p of projects) for (const file of pomFiles(p.dir)) {
      const pom = readPom(file);
      const rel = show(path.relative(p.dir, file));
      const groupOk = (g) => !group || unknownGroup(g) || g === group;
      if (pom.artifactId === artifact && groupOk(pom.groupId)) hits.push({ where: p.id, file: rel, role: 'the artifact itself', version: pom.version || '' });
      for (const d of pom.deps) if (d.artifactId === artifact && groupOk(d.groupId)) hits.push({ where: p.id, file: rel, role: 'uses it', version: d.version || '(managed elsewhere)' });
    }
  } else if (kind === 'npm') {
    for (const p of projects) {
      const pkg = readJson(path.join(p.dir, 'package.json'), null);
      if (!pkg) continue;
      if (pkg.name === name) hits.push({ where: p.id, file: 'package.json', role: 'the package itself', version: pkg.version || '' });
      for (const k of NPM_DEPS) if (pkg[k]?.[name]) hits.push({ where: p.id, file: 'package.json', role: `uses it (${k})`, version: pkg[k][name] });
    }
  } else if (kind === 'text') {
    // Command-line tools, script names and the like have no install record: look for the word in rule files,
    // skill bodies and package.json
    const files = (p) => [path.join(p.dir, 'AGENTS.md'), path.join(p.dir, 'CLAUDE.md'), path.join(p.dir, 'package.json'),
      ...[...SKILL_DIRS, 'skills'].flatMap((s) => entries(path.join(p.dir, s)).map((e) => path.join(p.dir, s, e.name, 'SKILL.md')))];
    for (const p of projects) for (const f of files(p)) {
      const t = read(f);
      if (t && t.includes(name)) hits.push({ where: p.id, file: show(path.relative(p.dir, f)), times: t.split(name).length - 1 });
    }
  } else {
    const check = (conf.checks || []).find((c) => c.name === kind);
    if (!check) { console.error(`Unknown check: ${kind}. Built in: ${BUILT_IN.join(', ')}; custom ones are the "checks" in router.json.`); return 2; }
    console.log(JSON.stringify({ looking_for: `${kind} ${name}`, how_to_check: check.how, note: 'A custom check: follow how_to_check yourself.' }, null, 2));
    return 0;
  }
  console.log(JSON.stringify({
    looking_for: `${kind} ${name}`, found: hits.length, hits,
    note: 'Only this computer is searched. Users elsewhere (other computers, released versions) go in the change list as users out of reach.',
  }, null, 2));
  return 0;
}

/* ---------- setup: build a router repository from the answers; --adopt an existing one; --refresh the generated block ---------- */

const OWN = {
  en: '<!-- Your own rules go below this line. Refreshing the generated block above never touches them. -->',
  zh: '<!-- 你自己的规矩写在这行下面；刷新上面生成的段落时，这里不会被动。 -->',
};

const ENTER = {
  en: {
    'claude-code': '- Claude Code: ask the user to type `/cd <project path>`. The session goes on, and that project\'s rules, settings, hooks, MCP and skills all apply; only the user can type it. Background: `cd <project path> && claude -p "<brief>"`.',
    codex: '- Codex: ask the user to start a Codex session in the project folder. Background: `codex exec -C <project path> "<brief>"` (the project\'s own MCP and hooks load only once Codex trusts that project).',
    opencode: '- OpenCode: ask the user to start an OpenCode session in the project folder. Background: `cd <project path> && opencode run "<brief>"`.',
    antigravity: '- Antigravity: ask the user to start a session in the project folder. Background: `cd <project path> && agy -p "<brief>"`.',
  },
  zh: {
    'claude-code': '- Claude Code：请用户输入 `/cd <项目路径>`。会话接着往下聊，那个项目的规则、设置、钩子、MCP、Skill 全部生效；只能用户来输。后台跑：`cd <项目路径> && claude -p "<任务单>"`。',
    codex: '- Codex：请用户在项目文件夹里另开一个 Codex 会话。后台跑：`codex exec -C <项目路径> "<任务单>"`（项目自己的 MCP 和钩子，要 Codex 信任了那个项目才加载）。',
    opencode: '- OpenCode：请用户在项目文件夹里另开一个 OpenCode 会话。后台跑：`cd <项目路径> && opencode run "<任务单>"`。',
    antigravity: '- Antigravity：请用户在项目文件夹里另开一个会话。后台跑：`cd <项目路径> && agy -p "<任务单>"`。',
  },
};

// How to start each tool in the router repository so that it can write in the project folders
function readme(conf, name) {
  const L = langOf(conf);
  const dirs = (flag) => conf.roots.map((r) => `${flag} "${r.path}"`).join(' ');
  const start = {
    en: {
      'claude-code': '- Claude Code: `claude`. The first time, it asks whether to trust this folder: say yes, or `.claude/settings.json` here (which lets it reach the project folders) is ignored.',
      codex: `- Codex: \`codex ${dirs('--add-dir')}\` (without the folders it cannot write in the projects).`,
      opencode: '- OpenCode: `opencode`.',
      antigravity: `- Antigravity: \`agy ${dirs('--add-dir')}\`.`,
    },
    zh: {
      'claude-code': '- Claude Code：`claude`。第一次启动会问要不要信任这个文件夹，选信任；不然这里的 `.claude/settings.json`（让它能进各项目文件夹）不生效。',
      codex: `- Codex：\`codex ${dirs('--add-dir')}\`（不带这几个文件夹，它改不了项目里的文件）。`,
      opencode: '- OpenCode：`opencode`。',
      antigravity: `- Antigravity：\`agy ${dirs('--add-dir')}\`。`,
    },
  }[L];
  const lines = L === 'zh'
    ? [`# ${name}`, '', '路由仓库：所有项目都从这里进。启动编码工具，直接说要做什么；它照 `AGENTS.md` 判断改哪个项目、是不是牵涉好几个项目、去哪改。', '', '## 在这里怎么启动', '']
    : [`# ${name}`, '', 'Router repository: start here for any of the projects. Start a coding tool and say what you want; it follows `AGENTS.md` to decide which project, one or several, and where to change it.', '', '## Starting a tool here', ''];
  return [...lines, ...toolsOf(conf).map((t) => start[t]), ''].join('\n');
}

function render(conf, router) {
  const L = langOf(conf);
  const template = read(path.join(SKILL_DIR, 'assets', 'templates', `AGENTS.${L}.md`));
  const block = template?.match(BLOCK)?.[0];
  if (!block) fail(`The template assets/templates/AGENTS.${L}.md is missing or has no generated block; reinstall the skill.`);
  const roots = conf.roots.map((r) => `\`${r.path}\`${r.groups?.length ? (L === 'zh' ? `（分组：${r.groups.join('、')}）` : ` (groups: ${r.groups.join(', ')})`) : ''}`).join(L === 'zh' ? '、' : ', ');
  const checks = conf.checks?.length
    ? (L === 'zh'
      ? `- 用户自己的依赖清单（${conf.checks.map((c) => c.name).join('、')}）：\`route.mjs who-uses <清单名> <这一件>\` 会告诉你怎么查。`
      : `- The user's own dependency lists (${conf.checks.map((c) => c.name).join(', ')}): \`route.mjs who-uses <list> <item>\` tells you how to check.`)
    : null;
  const values = {
    __TOOL__: `node "${show(path.join(HERE, 'route.mjs'))}" --router "${show(router)}"`,
    __MANY__: show(path.join(SKILL_DIR, 'references', 'many-projects.md')),
    __DESCRIBE__: show(path.join(SKILL_DIR, 'references', 'describing-projects.md')),
    __ROOTS__: roots,
    __ENTER__: toolsOf(conf).map((t) => ENTER[L][t]).join('\n'),
  };
  let out = block.replace(/^__CHECKS__\r?\n/m, () => (checks ? `${checks}\n` : ''));
  for (const [k, v] of Object.entries(values)) out = out.split(k).join(v);
  return out;
}

function withBlock(existing, block, L) {
  if (existing && BLOCK.test(existing)) return existing.replace(BLOCK, () => block);
  if (existing) return `${block}\n\n${existing}`;
  return `${block}\n\n${OWN[L]}\n`;
}

function cmdSetup(args) {
  const apply = args.includes('--apply');
  const refresh = args.includes('--refresh');
  const adopt = args.includes('--adopt');
  const steps = [];
  const act = (text, fn) => { steps.push(text); if (apply) fn(); };
  let router;
  let conf;
  if (refresh) {
    ({ router, conf } = loadRouter(args));
  } else {
    const where = option(args, '--router');
    const answers = option(args, '--answers');
    if (!where || !answers) { console.error('usage: route.mjs setup --router <folder> --answers <answers.json> [--adopt] [--apply]; for an existing router repository: setup --refresh [--apply]'); return 2; }
    router = path.resolve(where);
    const given = readJson(path.resolve(answers), null);
    const problem = checkConf(given);
    if (problem) { console.error(`answers: ${problem}`); return 2; }
    let probe = router;
    while (!fs.existsSync(probe) && path.dirname(probe) !== probe) probe = path.dirname(probe);
    const top = git(probe, 'rev-parse', '--show-toplevel');
    if (top && !samePath(top, router)) { console.error(`Refused: ${show(router)} is inside the git repository ${top}. A router repository has to be a repository of its own; pick another place.`); return 1; }
    if (has(router, 'router.json')) { console.error(`Refused: ${show(router)} is already a router repository. To regenerate its rules use setup --refresh.`); return 1; }
    if (entries(router).some((e) => e.name !== '.git') && !adopt) {
      console.error(`Refused: ${show(router)} exists and is not empty. Ask the user what it is. To turn an existing hub into a router repository, pass --adopt (nothing is deleted).`);
      return 1;
    }
    for (const r of given.roots) if (!isDir(r.path)) console.log(`note: ${r.path} does not exist; scan will skip it.`);
    conf = { version: 1, language: langOf(given), roots: given.roots, tools: toolsOf(given), ...(given.checks?.length ? { checks: given.checks } : {}) };
    const made = [top ? null : 'git init', 'router.json', has(router, 'registry', 'notes.json') ? null : 'registry/notes.json',
      has(router, '.gitignore') ? null : '.gitignore', has(router, 'README.md') ? null : 'README.md (how to start each tool here)'].filter(Boolean);
    act(`${show(router)}: ${made.join(', ')}`, () => {
      fs.mkdirSync(path.join(router, 'registry'), { recursive: true });
      if (!top) git(router, 'init', '-q');
      fs.writeFileSync(path.join(router, 'router.json'), JSON.stringify(conf, null, 2) + '\n');
      if (!has(router, 'registry', 'notes.json')) fs.writeFileSync(path.join(router, 'registry', 'notes.json'), '{}\n');
      if (!has(router, '.gitignore')) fs.copyFileSync(path.join(SKILL_DIR, 'assets', 'templates', 'gitignore.txt'), path.join(router, '.gitignore'));
      if (!has(router, 'README.md')) fs.writeFileSync(path.join(router, 'README.md'), readme(conf, path.basename(router)));
    });
  }
  const L = langOf(conf);
  const agents = path.join(router, 'AGENTS.md');
  const existing = read(agents);
  const block = render(conf, router);
  const what = existing && BLOCK.test(existing) ? 'replace the generated block; everything outside it stays'
    : existing ? 'put the generated block at the top; the text already there stays below it' : 'write it';
  const upToDate = existing && BLOCK.test(existing) && existing.replace(BLOCK, () => block) === existing;
  if (upToDate) steps.push('AGENTS.md: the generated block is already up to date');
  else act(`AGENTS.md: ${what}`, () => fs.writeFileSync(agents, withBlock(read(agents), block, L)));
  if (has(router, 'CLAUDE.md') && !/^@AGENTS\.md\s*$/m.test(read(path.join(router, 'CLAUDE.md')) || '')) {
    steps.push('note: there is a CLAUDE.md here without the line @AGENTS.md. Claude Code reads CLAUDE.md instead of AGENTS.md when both exist; ask the user to add that line or remove CLAUDE.md.');
  }
  if (toolsOf(conf).includes('claude-code')) {
    // Let a Claude Code session started here read and edit the projects and read this skill's reference files
    const file = path.join(router, '.claude', 'settings.json');
    const cur = readJson(file, {});
    if (cur === undefined) steps.push('skipped: .claude/settings.json is not valid JSON; fix it by hand');
    else {
      const want = [...conf.roots.map((r) => r.path.replace(/\\/g, '/')), show(SKILL_DIR)];
      const have = cur.permissions?.additionalDirectories || [];
      const missing = want.filter((w) => !have.some((h) => samePath(h, w)));
      if (missing.length) {
        act(`.claude/settings.json: let Claude Code sessions here reach ${missing.join(', ')}`, () => {
          const next = { ...cur, permissions: { ...(cur.permissions || {}), additionalDirectories: [...have, ...missing] } };
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, JSON.stringify(next, null, 2) + '\n');
        });
      }
    }
  }
  console.log(apply ? 'Done:' : 'Preview only, nothing written. Show this to the user; with their yes, run the same command with --apply:');
  for (const s of steps) console.log(`- ${s}`);
  if (apply && !refresh) {
    console.log('');
    cmdScan(['--router', router]);
    console.log('\nNext: draft the missing descriptions, commit in the router repository (pushing is the user\'s call), then have the user start each tool here and ask "where is <project> and how would you change it?".');
  }
  return 0;
}

/* ---------- entry point ---------- */

const commands = { setup: cmdSetup, scan: cmdScan, evidence: cmdEvidence, 'who-uses': cmdWhoUses };
// Options may come before the command: the rules write the script as `node route.mjs --router <dir>`, then the command
const argv = process.argv.slice(2);
const at = argv.findIndex((a, i) => commands[a] && argv[i - 1] !== '--router');
if (at < 0) {
  console.log([
    'usage: node route.mjs <command>',
    '  setup --router <folder> --answers <answers.json> [--adopt] [--apply]   build a router repository (preview unless --apply)',
    '  setup --refresh [--apply]                                         after an upgrade: regenerate the block between the markers',
    '  scan                                                              write registry/index.md and registry/projects.json',
    '  evidence [<project>...] [--limit N]                               material for drafting descriptions (default: projects without one)',
    '  who-uses <skill|maven|npm|text|check> <name>                      who uses a shared thing, with evidence',
    'Outside a router repository add --router <folder>.',
  ].join('\n'));
  process.exit(argv.length ? 2 : 0);
}
process.exit(commands[argv[at]]([...argv.slice(0, at), ...argv.slice(at + 1)]) ?? 0);
