// Self-tests for scripts/route.mjs. Run: node --test evals/script-tests/   (from the skill folder; free, no agent)
// Every test builds its own projects in the system temp folder and removes them afterwards.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = path.join(SKILL, 'scripts', 'route.mjs');

function tmp(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rrp-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const text = (file) => fs.readFileSync(file, 'utf8');
const fwd = (p) => p.split(path.sep).join('/');

function gitInit(dir) {
  fs.mkdirSync(dir, { recursive: true });
  execFileSync('git', ['-C', dir, 'init', '-q']);
  execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'init']);
}

// Run the script with a home folder of its own, so global skill folders of the real user never show up
function run(args, { script = SCRIPT, cwd, home } = {}) {
  const env = { ...process.env };
  if (home) Object.assign(env, { HOME: home, USERPROFILE: home });
  const r = spawnSync(process.execPath, [script, ...args], { cwd: cwd || os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

function answers(base, extra = {}) {
  const file = path.join(base, 'answers.json');
  put(file, JSON.stringify({ language: 'en', roots: [{ path: fwd(path.join(base, 'code')) }], ...extra }));
  return file;
}

// A small world: plain projects in code/, and grouped ones in work/apps and work/libs
function world(base) {
  const code = path.join(base, 'code');
  gitInit(path.join(code, 'todo-cli'));
  put(path.join(code, 'todo-cli', 'AGENTS.md'), 'Rules: add a line to CHANGES.md. Lint with md-lint.\n');
  put(path.join(code, 'todo-cli', 'package.json'), JSON.stringify({ name: 'todo-cli', bin: { todo: 'cli.js' }, dependencies: { 'shared-utils': '^1.0.0' } }));
  put(path.join(code, 'todo-cli', 'cli.js'), '// todo: a tiny command-line to-do list\nconsole.log(1);\n');
  gitInit(path.join(code, 'shared-utils'));
  put(path.join(code, 'shared-utils', 'package.json'), JSON.stringify({ name: 'shared-utils', version: '1.2.0' }));
  put(path.join(code, 'kestrel', 'README.md'), '# kestrel\n\nTurns CSV files into Excel workbooks.\n');
  gitInit(path.join(code, 'billing'));
  put(path.join(code, 'billing', '.claude', 'skills', 'invoice', 'SKILL.md'), '---\nname: invoice\n---\n');
  put(path.join(code, 'billing', '.mcp.json'), '{}');
  gitInit(path.join(code, 'quiet'));
  put(path.join(code, 'quiet', '.claude', 'settings.local.json'), JSON.stringify({ permissions: { allow: ['Bash(ls)'] } }));
  gitInit(path.join(code, 'hooked'));
  put(path.join(code, 'hooked', '.claude', 'settings.local.json'), JSON.stringify({ hooks: { PreToolUse: [] } }));
  gitInit(path.join(code, 'skillhub'));
  put(path.join(code, 'skillhub', 'skills', 'foo', 'SKILL.md'), '---\nname: foo\n---\n');
  gitInit(path.join(code, 'consumer'));
  fs.mkdirSync(path.join(code, 'consumer', '.claude', 'skills'), { recursive: true });
  fs.symlinkSync(path.join(code, 'skillhub', 'skills', 'foo'), path.join(code, 'consumer', '.claude', 'skills', 'foo'), 'junction');
  gitInit(path.join(code, 'locker'));
  put(path.join(code, 'locker', 'skills-lock.json'), JSON.stringify({ skills: { foo: { source: 'someone/skills' } } }));

  const work = path.join(base, 'work');
  const pom = (g, a, deps = '') => `<project><groupId>${g}</groupId><artifactId>${a}</artifactId><version>1.0</version><dependencies>${deps}</dependencies></project>`;
  const dep = (g, a) => `<dependency><groupId>${g}</groupId><artifactId>${a}</artifactId></dependency>`;
  gitInit(path.join(work, 'libs', 'core-lib'));
  put(path.join(work, 'libs', 'core-lib', 'pom.xml'), pom('com.x', 'core'));
  gitInit(path.join(work, 'apps', 'svc'));
  put(path.join(work, 'apps', 'svc', 'pom.xml'), pom('com.x', 'svc', dep('com.x', 'core')));
  gitInit(path.join(work, 'apps', 'other'));
  put(path.join(work, 'apps', 'other', 'pom.xml'), pom('com.y', 'other', dep('com.y', 'core')));
  gitInit(path.join(work, 'apps', 'tool'));
  gitInit(path.join(work, 'libs', 'tool'));
  return { code, work };
}

function build(t, extra = {}) {
  const base = tmp(t);
  const w = world(base);
  const router = path.join(base, 'router');
  const roots = [{ path: fwd(w.code) }, { path: fwd(w.work), groups: ['apps', 'libs'] }];
  const r = run(['setup', '--router', router, '--answers', answers(base, { roots, ...extra }), '--apply'], { home: base });
  assert.equal(r.code, 0, r.err);
  return { base, router, ...w };
}

/* ---------- setup ---------- */

test('setup without --apply only previews', (t) => {
  const base = tmp(t);
  fs.mkdirSync(path.join(base, 'code'));
  const router = path.join(base, 'router');
  const r = run(['setup', '--router', router, '--answers', answers(base)]);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Preview/);
  assert.match(r.out, /\.router\/route\.mjs: copy from the skill/);
  assert.equal(fs.existsSync(router), false);
});

test('setup --apply builds the whole repository', (t) => {
  const { router, code } = build(t);
  for (const f of ['router.json', 'AGENTS.md', 'README.md', '.gitignore', 'registry/notes.json', 'registry/index.md', 'registry/projects.json',
    '.router/route.mjs', '.router/many-projects.md', '.router/describing-projects.md', '.git']) {
    assert.ok(fs.existsSync(path.join(router, f)), `missing ${f}`);
  }
  const agents = text(path.join(router, 'AGENTS.md'));
  assert.doesNotMatch(agents, /__[A-Z]+__/);
  assert.ok(agents.includes(fwd(code)), 'roots written into the rules');
  assert.match(agents, /\.router\/many-projects\.md/);
  assert.match(agents, /Your own rules go below this line/);
  assert.ok(agents.indexOf('rein-routing-projects:end') < agents.indexOf('Your own rules'));
  assert.doesNotMatch(agents, /claude-code|Codex|OpenCode|Antigravity/);
  const conf = json(path.join(router, 'router.json'));
  assert.equal(conf.version, 2);
  assert.equal(conf.tools, undefined);
  assert.deepEqual(conf.roots[1].groups, ['apps', 'libs']);
  assert.ok(fs.readFileSync(path.join(router, '.router', 'route.mjs')).equals(fs.readFileSync(SCRIPT)));
  assert.ok(fs.readFileSync(path.join(router, '.router', 'many-projects.md')).equals(fs.readFileSync(path.join(SKILL, 'references', 'many-projects.md'))));
  assert.match(text(path.join(router, 'README.md')), /^# router/);
  assert.equal(fs.existsSync(path.join(router, '.claude')), false, 'no tool settings');
});

test('Chinese answers get the Chinese rules, README and index', (t) => {
  const { router } = build(t, { language: 'zh' });
  assert.match(text(path.join(router, 'AGENTS.md')), /# 路由仓库/);
  assert.match(text(path.join(router, 'AGENTS.md')), /你自己的规矩写在这行下面/);
  assert.match(text(path.join(router, 'README.md')), /路由仓库/);
  assert.match(text(path.join(router, 'registry', 'index.md')), /# 项目索引/);
  assert.match(text(path.join(router, 'registry', 'index.md')), /带自家配置：Skill、MCP/);
});

test('custom checks show up in the rules only when there are some', (t) => {
  const { router } = build(t, { checks: [{ name: 'roadmap', how: 'Read roadmap.yaml.' }] });
  assert.match(text(path.join(router, 'AGENTS.md')), /own dependency lists \(roadmap\)/);
  const plain = build(t);
  assert.doesNotMatch(text(path.join(plain.router, 'AGENTS.md')), /dependency lists/);
});

test('setup refuses a folder inside a git repository, a non-empty folder, an existing router and bad answers', (t) => {
  const base = tmp(t);
  fs.mkdirSync(path.join(base, 'code'));
  const a = answers(base);
  gitInit(path.join(base, 'repo'));
  let r = run(['setup', '--router', path.join(base, 'repo', 'router'), '--answers', a]);
  assert.equal(r.code, 1);
  assert.match(r.err, /inside the git repository/);
  put(path.join(base, 'busy', 'notes.txt'), 'x');
  r = run(['setup', '--router', path.join(base, 'busy'), '--answers', a]);
  assert.equal(r.code, 1);
  assert.match(r.err, /not empty/);
  assert.equal(run(['setup', '--router', path.join(base, 'router'), '--answers', a, '--apply']).code, 0);
  r = run(['setup', '--router', path.join(base, 'router'), '--answers', a]);
  assert.equal(r.code, 1);
  assert.match(r.err, /already a router repository/);
  put(path.join(base, 'bad.json'), JSON.stringify({ roots: [{ path: 'relative/code' }] }));
  r = run(['setup', '--router', path.join(base, 'other'), '--answers', path.join(base, 'bad.json')]);
  assert.equal(r.code, 2);
  assert.match(r.err, /absolute/);
});

test('an empty folder that is already its own git repository is fine', (t) => {
  const base = tmp(t);
  fs.mkdirSync(path.join(base, 'code'));
  fs.mkdirSync(path.join(base, 'router'));
  execFileSync('git', ['-C', path.join(base, 'router'), 'init', '-q']);
  const r = run(['setup', '--router', path.join(base, 'router'), '--answers', answers(base), '--apply']);
  assert.equal(r.code, 0, r.err);
  assert.doesNotMatch(r.out, /git init/);
});

test('options from 0.1 are rejected, and setup does not run from the .router copy', (t) => {
  const { router, base } = build(t);
  let r = run(['setup', '--router', path.join(base, 'x'), '--answers', path.join(base, 'answers.json'), '--adopt']);
  assert.equal(r.code, 2);
  assert.match(r.err, /Unknown option for setup: --adopt/);
  r = run(['setup', '--refresh'], { script: path.join(router, '.router', 'route.mjs') });
  assert.equal(r.code, 2);
  assert.match(r.err, /runs from the skill/);
});

test('refresh regenerates the rules and .router/, and leaves everything else alone', (t) => {
  const { router } = build(t);
  const agentsFile = path.join(router, 'AGENTS.md');
  const mine = '\n## My own rule\n\nAlways say hello.\n';
  fs.appendFileSync(agentsFile, mine);
  put(agentsFile, text(agentsFile).replace('## 4. What needs the user\'s yes', '## 4. Old wording'));
  put(path.join(router, '.router', 'many-projects.md'), 'old copy\n');
  const confBefore = text(path.join(router, 'router.json'));

  let r = run(['setup', '--refresh', '--router', router]);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Preview/);
  assert.match(r.out, /AGENTS\.md: replace the block between the markers/);
  assert.match(r.out, /\.router\/many-projects\.md: replace/);
  assert.match(r.out, /Already up to date: \.router\/route\.mjs, \.router\/describing-projects\.md/);
  assert.match(text(agentsFile), /Old wording/);

  r = run(['setup', '--refresh', '--apply'], { cwd: router });
  assert.equal(r.code, 0, r.err);
  const after = text(agentsFile);
  assert.doesNotMatch(after, /Old wording/);
  assert.ok(after.endsWith(mine), 'own rules below the markers kept word for word');
  assert.equal(text(path.join(router, '.router', 'many-projects.md')), text(path.join(SKILL, 'references', 'many-projects.md')));
  assert.equal(text(path.join(router, 'router.json')), confBefore);

  r = run(['setup', '--refresh', '--router', router, '--apply']);
  assert.match(r.out, /Everything is up to date/);
});

test('refresh puts the rules on top of an AGENTS.md that lost its markers', (t) => {
  const { router } = build(t);
  put(path.join(router, 'AGENTS.md'), '# Hand-written\n\nKeep me.\n');
  const r = run(['setup', '--refresh', '--router', router, '--apply']);
  assert.equal(r.code, 0, r.err);
  const after = text(path.join(router, 'AGENTS.md'));
  assert.ok(after.startsWith('<!-- rein-routing-projects:begin -->'));
  assert.ok(after.endsWith('# Hand-written\n\nKeep me.\n'));
});

/* ---------- scan ---------- */

test('scan lists every project with its marks, and finds who uses what', (t) => {
  const { router } = build(t);
  const rows = Object.fromEntries(json(path.join(router, 'registry', 'projects.json')).projects.map((p) => [p.id, p]));
  assert.deepEqual(Object.keys(rows).sort(), ['apps/tool', 'billing', 'consumer', 'core-lib', 'hooked', 'kestrel', 'libs/tool', 'locker', 'other',
    'quiet', 'shared-utils', 'skillhub', 'svc', 'todo-cli']);
  assert.deepEqual(rows.billing.carries, ['skills', 'mcp']);
  assert.deepEqual(rows.hooked.carries, ['hooks']);
  assert.deepEqual(rows.quiet.carries, [], 'a settings.local.json with only permissions is not own configuration');
  assert.deepEqual(rows['todo-cli'].rules, ['AGENTS.md']);
  assert.equal(rows.kestrel.git, false);
  assert.deepEqual(rows['shared-utils'].used_by, [{ project: 'todo-cli', via: 'npm shared-utils' }]);
  assert.deepEqual(rows['core-lib'].used_by, [{ project: 'svc', via: 'maven com.x:core' }], 'a different groupId is not a user');
  assert.deepEqual(rows.skillhub.used_by.map((u) => u.project).sort(), ['consumer', 'locker']);
  assert.equal(rows.consumer.carries.includes('skills'), true);
  for (const r of Object.values(rows)) assert.equal(r.enter, undefined);
  assert.equal(json(path.join(router, 'registry', 'projects.json')).claude_ask_rules, undefined);

  const index = text(path.join(router, 'registry', 'index.md'));
  assert.match(index, /- billing: \(no description yet\) \| .* \| carries its own skills, MCP \| no rule file/);
  assert.match(index, /- shared-utils: .* \| used by 1 project \|/);
  assert.match(index, /- kestrel: .* \| not a git repository/);
  assert.match(index, /## .*\/work\/apps/);
});

test('scan shows descriptions, aliases and drafts, and reports what is missing or gone', (t) => {
  const { router } = build(t);
  put(path.join(router, 'registry', 'notes.json'), JSON.stringify({
    kestrel: { about: 'Turns CSV into Excel.', aliases: ['csv2xlsx'], draft: true },
    'todo-cli': { about: 'A to-do list on the command line.' },
    'old-thing': { about: 'Gone.' },
  }));
  const r = run(['scan', '--router', router]);
  assert.equal(r.code, 0, r.err);
  const index = text(path.join(router, 'registry', 'index.md'));
  assert.match(index, /- kestrel \(also: csv2xlsx\): Turns CSV into Excel\. \[AI draft, not confirmed\]/);
  assert.match(index, /- todo-cli: A to-do list on the command line\. \|/);
  assert.match(index, /14 projects, 12 without a description/);
  assert.match(r.out, /no longer found: old-thing/);
  assert.match(r.out, /Without a description \(12\)/);
  assert.match(r.out, /\.router\/describing-projects\.md/);
});

test('the .router copy finds its own repository from anywhere', (t) => {
  const { router, base } = build(t);
  const r = run(['scan'], { script: path.join(router, '.router', 'route.mjs'), cwd: base, home: base });
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Scanned 14 projects/);
});

test('a router repository inside one of its roots is not listed as a project', (t) => {
  const base = tmp(t);
  gitInit(path.join(base, 'code', 'app'));
  const r = run(['setup', '--router', path.join(base, 'code', 'router'), '--answers', answers(base), '--apply']);
  assert.equal(r.code, 0, r.err);
  const ids = json(path.join(base, 'code', 'router', 'registry', 'projects.json')).projects.map((p) => p.id);
  assert.deepEqual(ids, ['app']);
});

/* ---------- who-uses ---------- */

const hitsOf = (r) => JSON.parse(r.out).hits;

test('who-uses finds npm, Maven, skill and text users', (t) => {
  const { router, base } = build(t);
  const who = (...a) => run(['who-uses', ...a, '--router', router], { home: base });
  assert.deepEqual(hitsOf(who('npm', 'shared-utils')).map((h) => `${h.where}:${h.role}`).sort(),
    ['shared-utils:the package itself', 'todo-cli:uses it (dependencies)']);
  assert.deepEqual(hitsOf(who('maven', 'com.x:core')).map((h) => h.where).sort(), ['core-lib', 'svc']);
  assert.deepEqual(hitsOf(who('maven', 'core')).map((h) => h.where).sort(), ['core-lib', 'other', 'svc'], 'no group given: every artifactId match');
  const skill = hitsOf(who('skill', 'foo'));
  assert.deepEqual(skill.map((h) => h.where).sort(), ['consumer', 'skillhub']);
  assert.equal(skill.find((h) => h.where === 'consumer').same_as, 'skillhub');
  assert.deepEqual(hitsOf(who('text', 'md-lint')).map((h) => `${h.where}:${h.file}`), ['todo-cli:AGENTS.md']);
});

test('who-uses passes a custom check on, and refuses an unknown kind', (t) => {
  const { router } = build(t, { checks: [{ name: 'roadmap', how: 'Read roadmap.yaml.' }] });
  let r = run(['who-uses', 'roadmap', 'login', '--router', router]);
  assert.equal(r.code, 0, r.err);
  assert.equal(JSON.parse(r.out).how_to_check, 'Read roadmap.yaml.');
  r = run(['who-uses', 'gem', 'rails', '--router', router]);
  assert.equal(r.code, 2);
  assert.match(r.err, /Unknown kind: gem/);
});

/* ---------- evidence ---------- */

test('evidence gathers what a description can be drafted from', (t) => {
  const { router } = build(t);
  let out = JSON.parse(run(['evidence', '--router', router, '--limit', '3']).out);
  assert.equal(out.shown, 3);
  assert.equal(out.more, 11);
  out = JSON.parse(run(['evidence', 'kestrel', 'todo-cli', '--router', router]).out);
  const by = Object.fromEntries(out.projects.map((p) => [p.id, p]));
  assert.match(by.kestrel.readme, /CSV files into Excel/);
  assert.equal(by['todo-cli'].entry.file, 'cli.js');
  assert.match(by['todo-cli'].entry.head, /command-line to-do list/);
  assert.match(by['todo-cli'].rules, /CHANGES\.md/);
  assert.equal(by['todo-cli'].package.name, 'todo-cli');
});

test('no command prints the usage; an unknown command fails', () => {
  assert.match(run([]).out, /usage: node route\.mjs/);
  assert.equal(run(['adopt']).code, 2);
});
