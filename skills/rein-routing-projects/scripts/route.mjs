#!/usr/bin/env node
// route.mjs: the script of the rein-routing-projects skill. `setup` builds or refreshes a router repository and copies
// this file into it as .router/route.mjs, so the repository works without the skill; `scan`, `evidence` and
// `who-uses` run from that copy. Node.js 18+, no dependencies.
// Nothing of any one person lives here: their project folders and custom checks are in router.json, their project
// descriptions in registry/notes.json.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fs.realpathSync(fileURLToPath(import.meta.url)));
const PARENT = path.dirname(HERE);
// From the skill, the templates sit next to scripts/; in a router repository this file is <router>/.router/route.mjs
const SKILL_DIR = fs.existsSync(path.join(PARENT, 'assets', 'templates', 'AGENTS.en.md')) ? PARENT : null;
const OWN_ROUTER = path.basename(HERE) === '.router' && fs.existsSync(path.join(PARENT, 'router.json')) ? PARENT : null;

const BLOCK = /<!-- rein-routing-projects:begin -->[\s\S]*?<!-- rein-routing-projects:end -->/;
const OWN = {
  en: '<!-- Your own rules go below this line. Refreshing the generated block above never touches them. -->',
  zh: '<!-- 你自己的规矩写在这行下面；刷新上面生成的段落时，这里不会被动。 -->',
};
// What setup copies into .router/, and from where in the skill
const COPIES = { 'route.mjs': ['scripts', 'route.mjs'], 'many-projects.md': ['references', 'many-projects.md'], 'describing-projects.md': ['references', 'describing-projects.md'] };
const BUILT_IN = ['skill', 'maven', 'npm', 'text'];
const RULE_FILES = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'];
const SKILL_DIRS = ['.agents/skills', '.claude/skills', '.opencode/skills'];
const GLOBAL_SKILL_DIRS = ['.agents/skills', '.claude/skills', '.codex/skills', '.config/opencode/skills'];
const NPM_DEPS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
const POM_SKIP = new Set(['target', 'node_modules', 'src', 'build', 'dist', 'out']);
const STACKS = [['pom.xml', 'maven'], ['build.gradle', 'gradle'], ['build.gradle.kts', 'gradle'], ['package.json', 'node'], ['go.mod', 'go'],
  ['pyproject.toml', 'python'], ['requirements.txt', 'python'], ['Cargo.toml', 'rust']];

const show = (p) => p.split(path.sep).join('/');
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
// fallback when the file is missing; undefined when it is there but not JSON
const readJson = (f, fallback) => { const t = read(f); if (t === null) return fallback; try { return JSON.parse(t); } catch { return undefined; } };
const has = (dir, ...p) => fs.existsSync(path.join(dir, ...p));
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const entries = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; } };
const nonEmpty = (...p) => entries(path.join(...p)).length > 0;
const mentions = (file, word) => (read(file) || '').includes(word);
const git = (dir, ...args) => { try { return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
const remoteOf = (dir) => git(dir, 'remote', 'get-url', 'origin').replace(/^(https?:\/\/)[^@/]+@/, '$1');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fail = (msg, code = 2) => { console.error(msg); process.exit(code); };
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };

// The same folder can be spelled several ways on Windows (short names, letter case): compare real paths
function canon(p) {
  let base = path.resolve(p);
  const rest = [];
  while (!fs.existsSync(base) && path.dirname(base) !== base) { rest.unshift(path.basename(base)); base = path.dirname(base); }
  try { base = fs.realpathSync.native(base); } catch { /* keep as is */ }
  const full = path.join(base, ...rest);
  return process.platform === 'win32' ? full.toLowerCase() : full;
}
const samePath = (a, b) => canon(a) === canon(b);

/* ---------- arguments ---------- */

const COMMANDS = ['setup', 'scan', 'evidence', 'who-uses'];
const VALUED = ['--router', '--answers', '--limit'];
const FLAGS = { setup: ['--apply', '--refresh'], scan: [], evidence: [], 'who-uses': [] };

function parse(argv) {
  const opts = {};
  const flags = new Set();
  const words = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (VALUED.includes(a)) {
      if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) fail(`${a} needs a value.`);
      opts[a.slice(2)] = argv[++i];
    } else if (a.startsWith('--')) flags.add(a);
    else words.push(a);
  }
  return { command: words[0], words: words.slice(1), opts, flags };
}

/* ---------- the router repository and its router.json ---------- */

function checkConf(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return 'it must be a JSON object.';
  if (!Array.isArray(c.roots) || !c.roots.length) return 'roots: list at least one folder that holds projects, e.g. [{"path": "D:/code"}].';
  for (const r of c.roots) {
    if (!r || typeof r.path !== 'string' || !path.isAbsolute(r.path)) return 'every entry in roots needs an absolute "path".';
    if (r.groups !== undefined && (!Array.isArray(r.groups) || r.groups.some((g) => typeof g !== 'string' || !g))) return 'groups: a list of sub-folder names.';
  }
  if (c.language !== undefined && !['en', 'zh'].includes(c.language)) return 'language: "en" or "zh".';
  if (c.checks !== undefined && (!Array.isArray(c.checks)
    || c.checks.some((k) => !k || typeof k.name !== 'string' || typeof k.how !== 'string' || !k.name || !k.how || BUILT_IN.includes(k.name)))) {
    return `checks: each needs a "name" (not ${BUILT_IN.join(', ')}) and a "how".`;
  }
  return null;
}
const langOf = (conf) => (conf.language === 'zh' ? 'zh' : 'en');

function findRouter(opts) {
  if (opts.router) return path.resolve(opts.router);
  if (OWN_ROUTER) return OWN_ROUTER;
  for (let d = process.cwd(); ; d = path.dirname(d)) {
    if (has(d, 'router.json')) return d;
    if (path.dirname(d) === d) return null;
  }
}

function loadRouter(opts) {
  const router = findRouter(opts);
  if (!router || !has(router, 'router.json')) {
    fail('No router repository found (no router.json here or above). Run inside one, or pass --router <folder>. To build one, the user invokes the rein-routing-projects skill.');
  }
  const conf = readJson(path.join(router, 'router.json'), null);
  const problem = checkConf(conf);
  if (problem) fail(`router.json: ${problem}`);
  return { router, conf };
}

/* ---------- projects: every folder directly under a root, or under one of its groups ---------- */

function listProjects(conf, router) {
  const found = [];
  for (const root of conf.roots) {
    for (const group of root.groups?.length ? root.groups : ['']) {
      const base = path.resolve(root.path, group);
      const section = group ? `${root.path.replace(/[\\/]+$/, '')}/${group}` : root.path;
      for (const e of entries(base)) {
        const dir = path.join(base, e.name);
        if (e.name.startsWith('.') || !isDir(dir) || (router && samePath(dir, router))) continue;
        found.push({ name: e.name, section, dir });
      }
    }
  }
  const count = {};
  for (const p of found) count[p.name] = (count[p.name] || 0) + 1;
  for (const p of found) p.id = count[p.name] > 1 ? `${path.basename(path.dirname(p.dir))}/${p.name}` : p.name;
  return found;
}

// What a project carries that applies only to a session started in it
function carriesOf(dir) {
  const c = [];
  if (SKILL_DIRS.some((s) => nonEmpty(dir, s))) c.push('skills');
  if (nonEmpty(dir, '.claude', 'commands') || nonEmpty(dir, '.claude', 'agents')) c.push('commands');
  if (['settings.json', 'settings.local.json'].some((f) => mentions(path.join(dir, '.claude', f), '"hooks"'))
    || has(dir, '.codex', 'hooks.json') || has(dir, '.agents', 'hooks.json')) c.push('hooks');
  if (has(dir, '.mcp.json') || has(dir, '.agents', 'mcp_config.json') || mentions(path.join(dir, '.codex', 'config.toml'), 'mcp_servers')) c.push('mcp');
  if (has(dir, '.claude', 'settings.json') || has(dir, '.codex', 'config.toml') || has(dir, 'opencode.json') || has(dir, 'opencode.jsonc')) c.push('settings');
  return c;
}

function describe(dir) {
  const isGit = has(dir, '.git');
  return {
    git: isGit,
    remote: isGit ? remoteOf(dir) : '',
    last_commit: isGit ? git(dir, 'log', '-1', '--format=%cs') : '',
    rules: RULE_FILES.filter((f) => has(dir, f)),
    carries: carriesOf(dir),
    stack: [...new Set(STACKS.filter(([f]) => has(dir, f)).map(([, s]) => s))],
  };
}

/* ---------- what each project offers and uses: Maven artifacts, npm packages, skills ---------- */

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
  // The project's own coordinates: outside <parent> and outside every section that lists other artifacts
  const own = raw.replace(/<parent>[\s\S]*?<\/parent>/, '')
    .replace(/<(dependencyManagement|dependencies|build|profiles|reporting|repositories|pluginRepositories|distributionManagement)>[\s\S]*?<\/\1>/g, '');
  // What it uses: its dependencies, not the versions it only manages nor its build plugins
  const usedPart = raw.replace(/<(dependencyManagement|build)>[\s\S]*?<\/\1>/g, '');
  const deps = [...usedPart.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)]
    .map((m) => ({ groupId: tag(m[1], 'groupId'), artifactId: tag(m[1], 'artifactId'), version: tag(m[1], 'version') }))
    .filter((d) => d.artifactId);
  return {
    artifactId: tag(own, 'artifactId'), groupId: tag(own, 'groupId') || tag(parent, 'groupId'),
    version: tag(own, 'version') || tag(parent, 'version'), name: tag(own, 'name'), description: tag(own, 'description'), deps,
  };
}

// Skills a project offers (published as skills/<name>/SKILL.md, or its own in an agent folder) and skills it uses
// (linked in, or recorded in skills-lock.json)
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
      let linked = false;
      try { linked = fs.lstatSync(p).isSymbolicLink() || !samePath(fs.realpathSync(p), path.join(realBase, e.name)); } catch { /* not linked */ }
      if (lock[e.name] || linked) uses.add(e.name); else offers.add(e.name);
    }
  }
  return { offers, uses };
}

function exchange(dir) {
  const offers = [];
  const takes = [];
  for (const f of pomFiles(dir)) {
    const pom = readPom(f);
    if (pom.artifactId) offers.push({ kind: 'maven', name: pom.artifactId, group: pom.groupId });
    for (const d of pom.deps) takes.push({ kind: 'maven', name: d.artifactId, group: d.groupId });
  }
  const pkg = readJson(path.join(dir, 'package.json'), null);
  if (pkg?.name) offers.push({ kind: 'npm', name: pkg.name });
  for (const k of NPM_DEPS) for (const n of Object.keys(pkg?.[k] || {})) takes.push({ kind: 'npm', name: n });
  const s = skillsOf(dir);
  for (const n of s.offers) offers.push({ kind: 'skill', name: n });
  for (const n of s.uses) takes.push({ kind: 'skill', name: n });
  return { offers, takes };
}

// Maven matches on artifactId, and on groupId too when both sides state a real one
const unknownGroup = (g) => !g || g.includes('${');
const matches = (o, t) => o.kind === t.kind && o.name === t.name && (o.kind !== 'maven' || unknownGroup(o.group) || unknownGroup(t.group) || o.group === t.group);
const label = (x) => (x.kind === 'maven' && !unknownGroup(x.group) ? `maven ${x.group}:${x.name}` : `${x.kind} ${x.name}`);

function addUsage(projects) {
  const byName = new Map();
  for (const p of projects) {
    Object.assign(p, exchange(p.dir));
    p.used_by = [];
    for (const o of p.offers) {
      const k = `${o.kind} ${o.name}`;
      if (!byName.has(k)) byName.set(k, []);
      byName.get(k).push({ p, o });
    }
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
    head: (date, n, missing) => `Scanned ${date}: ${n} projects, ${missing} without a description. Written by \`route.mjs scan\`; do not edit by hand (descriptions and aliases live in \`notes.json\`).`,
    sep: ': ', aka: (a) => ` (also: ${a.join(', ')})`, none: '(no description yet)', draft: ' [AI draft, not confirmed]',
    carries: (c) => `carries its own ${c.join(', ')}`, rules: (r) => `rules: ${r.join(', ')}`, noRules: 'no rule file',
    usedBy: (n) => `used by ${n} project${n === 1 ? '' : 's'}`, notGit: 'not a git repository',
    kinds: { skills: 'skills', commands: 'commands', hooks: 'hooks', mcp: 'MCP', settings: 'settings' },
  },
  zh: {
    title: '# 项目索引',
    head: (date, n, missing) => `${date} 扫描：共 ${n} 个项目，${missing} 个还没写说明。由 \`route.mjs scan\` 生成，不要手改（说明和别名写在 \`notes.json\`）。`,
    sep: '：', aka: (a) => `（又叫 ${a.join('、')}）`, none: '（还没写说明）', draft: '〔AI 起草，待确认〕',
    carries: (c) => `带自家配置：${c.join('、')}`, rules: (r) => `规则：${r.join('、')}`, noRules: '没有规则文件',
    usedBy: (n) => `被 ${n} 个项目用`, notGit: '不是 git 仓库',
    kinds: { skills: 'Skill', commands: '命令', hooks: '钩子', mcp: 'MCP', settings: '设置' },
  },
};

function scan(router, conf) {
  const reg = path.join(router, 'registry');
  const notes = readJson(path.join(reg, 'notes.json'), {});
  if (notes === undefined) fail('registry/notes.json is not valid JSON; fix it first.');
  const projects = listProjects(conf, router);
  addUsage(projects);
  const date = today();
  const rows = projects.map((p) => {
    const n = notes[p.id] || {};
    return {
      id: p.id, section: p.section, path: show(p.dir), ...describe(p.dir),
      about: n.about || '', aliases: n.aliases || [], draft: !!n.draft,
      offers: [...new Set(p.offers.map(label))], used_by: p.used_by, used_by_count: new Set(p.used_by.map((u) => u.project)).size,
    };
  }).sort((a, b) => a.section.localeCompare(b.section) || a.id.localeCompare(b.id));
  const T = TEXT[langOf(conf)];
  const line = (r) => [
    `- ${r.id}${r.aliases.length ? T.aka(r.aliases) : ''}${T.sep}${r.about || T.none}${r.about && r.draft ? T.draft : ''}`,
    r.path,
    ...(r.carries.length ? [T.carries(r.carries.map((c) => T.kinds[c]))] : []),
    r.rules.length ? T.rules(r.rules) : T.noRules,
    ...(r.used_by_count ? [T.usedBy(r.used_by_count)] : []),
    ...(r.stack.length ? [r.stack.join('+')] : []),
    ...(r.git ? [] : [T.notGit]),
  ].join(' | ');
  const missing = rows.filter((r) => !r.about);
  const sections = [...new Set(rows.map((r) => r.section))];
  const index = [T.title, '', T.head(date, rows.length, missing.length), '',
    ...sections.flatMap((s) => [`## ${s}`, '', ...rows.filter((r) => r.section === s).map(line), ''])].join('\n');
  write(path.join(reg, 'projects.json'), JSON.stringify({ scanned_at: date, count: rows.length, projects: rows }, null, 2) + '\n');
  write(path.join(reg, 'index.md'), index);
  if (!has(reg, 'notes.json')) write(path.join(reg, 'notes.json'), '{}\n');

  console.log(`Scanned ${rows.length} projects into registry/index.md and registry/projects.json.`);
  const carrying = rows.filter((r) => r.carries.length);
  console.log(`Carry their own configuration: ${carrying.map((r) => `${r.id} (${r.carries.join(', ')})`).join(', ') || 'none'}.`);
  console.log(`Used by other projects: ${rows.filter((r) => r.used_by_count).map((r) => `${r.id} (${r.used_by_count})`).join(', ') || 'none'}.`);
  const gone = Object.keys(notes).filter((k) => !rows.some((r) => r.id === k));
  if (gone.length) console.log(`notes.json has entries for projects no longer found: ${gone.join(', ')}. Ask the user whether they were renamed or removed.`);
  if (missing.length) {
    console.log(`Without a description (${missing.length}): ${missing.map((r) => r.id).join(', ')}.`);
    console.log('Draft them: run `route.mjs evidence` and follow .router/describing-projects.md.');
  }
}

function cmdScan({ opts }) {
  const { router, conf } = loadRouter(opts);
  scan(router, conf);
  return 0;
}

/* ---------- evidence: what an agent needs to draft a project's description ---------- */

function headOf(text, lines, chars) {
  if (!text) return '';
  const keep = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^(!\[|\[!\[|<img|<p|<\/p|<a |<!--)/i.test(l)).slice(0, lines).join('\n');
  return keep.length > chars ? `${keep.slice(0, chars)}…` : keep;
}
const firstFile = (dir, test) => { const e = entries(dir).find((x) => x.isFile() && test(x.name)); return e ? read(path.join(dir, e.name)) : null; };
// Without a README, the opening comment of the file a project runs from is often the only line saying what it is for
const ENTRY_NAMES = ['index.js', 'cli.js', 'main.js', 'server.js', 'app.js', 'src/index.js', 'src/index.ts', 'src/cli.js',
  'src/main.ts', 'main.py', '__main__.py', 'app.py', 'main.go', 'src/main.rs', 'src/lib.rs'];

function entryOf(dir, pkg) {
  const named = [];
  if (typeof pkg?.bin === 'string') named.push(pkg.bin);
  else if (pkg?.bin && typeof pkg.bin === 'object') named.push(...Object.values(pkg.bin));
  if (typeof pkg?.main === 'string') named.push(pkg.main);
  for (const rel of [...named, ...ENTRY_NAMES].map(String)) {
    const f = path.join(dir, rel);
    try { if (fs.statSync(f).isFile()) return { file: rel.replace(/\\/g, '/').replace(/^\.\//, ''), head: headOf(read(f), 12, 600) }; } catch { /* next */ }
  }
  return undefined;
}

function cmdEvidence({ words, opts }) {
  const { router, conf } = loadRouter(opts);
  const notes = readJson(path.join(router, 'registry', 'notes.json'), {}) || {};
  const limit = Number(opts.limit) || 20;
  const all = listProjects(conf, router).filter((p) => (words.length ? words.includes(p.id) || words.includes(p.name) : !notes[p.id]?.about));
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
      remote: isGit ? remoteOf(p.dir) : '',
      last_commit: isGit ? git(p.dir, 'log', '-1', '--format=%cs') : '',
    };
  });
  console.log(JSON.stringify({ shown: list.length, more: all.length - list.length, projects: list }, null, 2));
  return 0;
}

/* ---------- who-uses: who uses a shared thing, looked up now (read only; no table of dependencies is kept) ---------- */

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

function skillHits(projects, name) {
  const spots = [
    ...projects.flatMap((p) => [...SKILL_DIRS, 'skills'].map((s) => ({ where: p.id, dir: path.join(p.dir, s, name), lock: path.join(p.dir, 'skills-lock.json') }))),
    ...GLOBAL_SKILL_DIRS.map((s) => ({ where: `global ~/${s}`, dir: path.join(os.homedir(), s, name) })),
  ];
  const found = spots.filter((s) => isDir(s.dir) && has(s.dir, 'SKILL.md')).map((s) => ({ ...s, real: canon(fs.realpathSync(s.dir)) }));
  // Links and junctions point at one real folder: the spot that is that folder is the original, the others are the same copy
  // canon() follows links, so compare the spot by its real parent folder plus its own name
  const unlinked = (p) => path.join(canon(path.dirname(p)), process.platform === 'win32' ? path.basename(p).toLowerCase() : path.basename(p));
  const original = new Map();
  for (const s of found) if (s.real === unlinked(s.dir) || !original.has(s.real)) original.set(s.real, s.where);
  return found.map((s) => {
    const lock = s.lock ? readJson(s.lock, {})?.skills?.[name] : null;
    const first = original.get(s.real);
    return { where: s.where, folder: show(s.dir), fingerprint: hashDir(s.dir), same_as: first === s.where ? '' : first, source: lock ? (lock.source || lock.sourceUrl || '') : '' };
  });
}

function mavenHits(projects, name) {
  const [group, artifact] = name.includes(':') ? name.split(':') : [null, name];
  const groupOk = (g) => !group || unknownGroup(g) || g === group;
  const hits = [];
  for (const p of projects) for (const file of pomFiles(p.dir)) {
    const pom = readPom(file);
    const rel = show(path.relative(p.dir, file));
    if (pom.artifactId === artifact && groupOk(pom.groupId)) hits.push({ where: p.id, file: rel, role: 'the artifact itself', version: pom.version || '' });
    for (const d of pom.deps) if (d.artifactId === artifact && groupOk(d.groupId)) hits.push({ where: p.id, file: rel, role: 'uses it', version: d.version || '(managed elsewhere)' });
  }
  return hits;
}

function npmHits(projects, name) {
  const hits = [];
  for (const p of projects) {
    const pkg = readJson(path.join(p.dir, 'package.json'), null);
    if (!pkg) continue;
    if (pkg.name === name) hits.push({ where: p.id, file: 'package.json', role: 'the package itself', version: pkg.version || '' });
    for (const k of NPM_DEPS) if (pkg[k]?.[name]) hits.push({ where: p.id, file: 'package.json', role: `uses it (${k})`, version: pkg[k][name] });
  }
  return hits;
}

// Command-line tools, script names and the like have no install record: look for the word in rule files,
// skill bodies and package.json
function textHits(projects, word) {
  const hits = [];
  for (const p of projects) {
    const files = [...RULE_FILES, 'package.json'].map((f) => path.join(p.dir, f))
      .concat([...SKILL_DIRS, 'skills'].flatMap((s) => entries(path.join(p.dir, s)).map((e) => path.join(p.dir, s, e.name, 'SKILL.md'))));
    for (const f of files) {
      const t = read(f);
      if (t && t.includes(word)) hits.push({ where: p.id, file: show(path.relative(p.dir, f)), times: t.split(word).length - 1 });
    }
  }
  return hits;
}

function cmdWhoUses({ words, opts }) {
  const { router, conf } = loadRouter(opts);
  const [kind, name] = words;
  if (!kind || !name) { console.error(`usage: route.mjs who-uses <${BUILT_IN.join('|')}|a check from router.json> <name>`); return 2; }
  if (!BUILT_IN.includes(kind)) {
    const check = (conf.checks || []).find((c) => c.name === kind);
    if (!check) { console.error(`Unknown kind: ${kind}. Built in: ${BUILT_IN.join(', ')}; custom ones are the "checks" in router.json.`); return 2; }
    console.log(JSON.stringify({ looking_for: `${kind} ${name}`, how_to_check: check.how, note: 'A custom check: follow how_to_check yourself.' }, null, 2));
    return 0;
  }
  const projects = listProjects(conf, router);
  const hits = { skill: skillHits, maven: mavenHits, npm: npmHits, text: textHits }[kind](projects, name);
  console.log(JSON.stringify({
    looking_for: `${kind} ${name}`, found: hits.length, hits,
    note: 'Only this computer is searched. Users elsewhere (other computers, released versions) go in the change list as users out of reach.',
  }, null, 2));
  return 0;
}

/* ---------- setup: build a router repository, or refresh one after the skill was upgraded ---------- */

function renderBlock(conf) {
  const L = langOf(conf);
  const block = read(path.join(SKILL_DIR, 'assets', 'templates', `AGENTS.${L}.md`))?.match(BLOCK)?.[0];
  if (!block) fail(`assets/templates/AGENTS.${L}.md is missing or has no generated block; reinstall the skill.`);
  const roots = conf.roots.map((r) => `\`${r.path}\`${r.groups?.length ? (L === 'zh' ? `（分组：${r.groups.join('、')}）` : ` (groups: ${r.groups.join(', ')})`) : ''}`)
    .join(L === 'zh' ? '、' : ', ');
  const checks = conf.checks?.length
    ? (L === 'zh'
      ? `- 用户自己的依赖清单（${conf.checks.map((c) => c.name).join('、')}）：\`route.mjs who-uses <清单名> <这一件>\` 会告诉你怎么查。\n`
      : `- The user's own dependency lists (${conf.checks.map((c) => c.name).join(', ')}): \`route.mjs who-uses <list> <item>\` tells you how to check.\n`)
    : '';
  return block.replace(/^__CHECKS__\r?\n/m, () => checks).split('__ROOTS__').join(roots);
}

function withBlock(existing, block, L) {
  if (existing && BLOCK.test(existing)) return existing.replace(BLOCK, () => block);
  if (existing) return `${block}\n\n${existing}`;
  return `${block}\n\n${OWN[L]}\n`;
}

function readme(conf, name) {
  const text = read(path.join(SKILL_DIR, 'assets', 'templates', `README.${langOf(conf)}.md`));
  if (!text) fail(`assets/templates/README.${langOf(conf)}.md is missing; reinstall the skill.`);
  return text.split('__NAME__').join(name);
}

// Why a new router repository cannot go at this place, or null
function refusal(router) {
  let probe = router;
  while (!fs.existsSync(probe) && path.dirname(probe) !== probe) probe = path.dirname(probe);
  const top = git(probe, 'rev-parse', '--show-toplevel');
  if (top && !samePath(top, router)) return `${show(router)} is inside the git repository ${top}. A router repository has to be a repository of its own; pick another place.`;
  if (has(router, 'router.json')) return `${show(router)} is already a router repository. To regenerate its rules use setup --refresh.`;
  if (entries(router).some((e) => e.name !== '.git')) return `${show(router)} exists and is not empty. Ask the user what it is, and pick an empty or new folder.`;
  return null;
}

function cmdSetup({ opts, flags }) {
  if (!SKILL_DIR) fail('setup runs from the skill\'s own scripts/route.mjs (the rein-routing-projects skill), not from a router repository\'s .router/ copy.');
  const apply = flags.has('--apply');
  const refresh = flags.has('--refresh');
  const steps = [];
  const current = [];
  const act = (text, fn) => { steps.push(text); if (apply) fn(); };
  let router;
  let conf;
  if (refresh) {
    ({ router, conf } = loadRouter(opts));
  } else {
    if (!opts.router || !opts.answers) { console.error('usage: route.mjs setup --router <folder> --answers <answers.json> [--apply]   (an existing one: setup --refresh [--apply])'); return 2; }
    router = path.resolve(opts.router);
    const given = readJson(path.resolve(opts.answers), null);
    if (!given) { console.error(`answers: cannot read ${opts.answers} as JSON.`); return 2; }
    const problem = checkConf(given);
    if (problem) { console.error(`answers: ${problem}`); return 2; }
    const why = refusal(router);
    if (why) { console.error(`Refused: ${why}`); return 1; }
    conf = {
      version: 2, language: langOf(given),
      roots: given.roots.map((r) => ({ path: r.path.replace(/\\/g, '/'), ...(r.groups?.length ? { groups: r.groups } : {}) })),
      ...(given.checks?.length ? { checks: given.checks } : {}),
    };
    for (const r of conf.roots) if (!isDir(r.path)) console.log(`note: ${r.path} does not exist; scan skips it until it does.`);
    const name = path.basename(router);
    if (!has(router, '.git')) act(`${show(router)}: git init`, () => { fs.mkdirSync(router, { recursive: true }); git(router, 'init', '-q'); });
    act('router.json: the answers', () => write(path.join(router, 'router.json'), JSON.stringify(conf, null, 2) + '\n'));
    act('registry/notes.json: empty, for the project descriptions', () => write(path.join(router, 'registry', 'notes.json'), '{}\n'));
    act('.gitignore', () => write(path.join(router, '.gitignore'), read(path.join(SKILL_DIR, 'assets', 'templates', 'gitignore.txt')) || ''));
    act('README.md: what this repository is, in three lines', () => write(path.join(router, 'README.md'), readme(conf, name)));
  }

  const L = langOf(conf);
  const agents = path.join(router, 'AGENTS.md');
  const existing = read(agents);
  const next = withBlock(existing, renderBlock(conf), L);
  if (next === existing) current.push('AGENTS.md');
  else {
    const what = !existing ? 'write the rules' : BLOCK.test(existing) ? 'replace the block between the markers; everything outside it stays'
      : 'put the rules at the top; the text already there stays below them';
    act(`AGENTS.md: ${what}`, () => write(agents, next));
  }
  for (const [name, from] of Object.entries(COPIES)) {
    const source = fs.readFileSync(path.join(SKILL_DIR, ...from));
    const target = path.join(router, '.router', name);
    let old = null;
    try { old = fs.readFileSync(target); } catch { /* not there yet */ }
    if (old && old.equals(source)) current.push(`.router/${name}`);
    else act(`.router/${name}: ${old ? 'replace with the skill\'s version' : 'copy from the skill'}`, () => write(target, source));
  }

  if (!steps.length) {
    console.log('Everything is up to date; nothing to write.');
    return 0;
  }
  console.log(apply ? `Done in ${show(router)}:` : `Preview for ${show(router)}, nothing written yet. Show this to the user; with their yes, run the same command with --apply:`);
  for (const s of steps) console.log(`- ${s}`);
  if (current.length) console.log(`Already up to date: ${current.join(', ')}.`);
  if (has(router, 'CLAUDE.md') && !/^@AGENTS\.md\s*$/m.test(read(path.join(router, 'CLAUDE.md')) || '')) {
    console.log('note: there is a CLAUDE.md here without the line @AGENTS.md. Claude Code reads CLAUDE.md instead of AGENTS.md when both exist; ask the user to add that line or remove CLAUDE.md.');
  }
  if (!apply) return 0;
  console.log('');
  if (refresh) {
    console.log('Next: commit in the router repository.');
  } else {
    scan(router, conf);
    console.log('\nNext: draft the missing descriptions, then commit in the router repository. Pushing is the user\'s call.');
  }
  return 0;
}

/* ---------- entry point ---------- */

const USAGE = [
  'usage: node route.mjs <command>',
  '  setup --router <folder> --answers <answers.json> [--apply]   build a router repository (preview unless --apply; from the skill only)',
  '  setup --refresh [--router <folder>] [--apply]               after the skill was upgraded: regenerate the rules and .router/ (from the skill only)',
  '  scan                                                        write registry/index.md and registry/projects.json',
  '  evidence [<project>...] [--limit N]                         material for drafting descriptions (default: projects without one)',
  '  who-uses <skill|maven|npm|text|check> <name>                who uses a shared thing, with evidence',
  'Run from .router/route.mjs it finds its own router repository; elsewhere it looks upward for router.json, or takes --router <folder>.',
].join('\n');

const args = parse(process.argv.slice(2));
if (!args.command) { console.log(USAGE); process.exit(0); }
if (!COMMANDS.includes(args.command)) { console.error(`Unknown command: ${args.command}\n${USAGE}`); process.exit(2); }
const unknown = [...args.flags].filter((f) => !FLAGS[args.command].includes(f));
if (unknown.length) { console.error(`Unknown option for ${args.command}: ${unknown.join(', ')}\n${USAGE}`); process.exit(2); }
const run = { setup: cmdSetup, scan: cmdScan, evidence: cmdEvidence, 'who-uses': cmdWhoUses }[args.command];
process.exit(run(args) ?? 0);
