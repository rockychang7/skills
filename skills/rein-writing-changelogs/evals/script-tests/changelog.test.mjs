// Tests for scripts/changelog.mjs. Run from anywhere: node --test <this file>
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const tool = resolve(here, "../../scripts/changelog.mjs");
const run = (...args) => spawnSync(process.execPath, [tool, ...args], { encoding: "utf8" });
const check = (file, ...extra) => run("check", join(here, file), ...extra);
const notes = (file) => run("check", "--notes", join(here, file));

const changelogs = {
  "01-good.md": [0, /No problems/],
  "02-breaking-no-upgrade.md": [0, /reminder: a breaking change without "upgrade"/],
  "03-wrong-order.md": [1, /out of order/],
  "04-commit-hash.md": [1, /commit hash/],
  "05-empty-section.md": [1, /is empty/],
  "06-old-format-heading.md": [1, /is not "## <version> - <YYYY-MM-DD>"/],
  "07-chinese.md": [0, /No problems/],
  "08-chinese-no-upgrade.md": [0, /reminder: .*升级方法/],
  "09-not-newest-first.md": [1, /Newest versions go first/],
  "10-unknown-section.md": [1, /is not a section name/],
  "11-commit-list.md": [1, /commit message/],
  "12-fixed-before-changed.md": [1, /"### Changed" is out of order/],
  "13-verification.md": [1, /"### Verification" is not a section name/],
  "18-chinese-all-sections.md": [0, /No problems/],
  "19-breaking-sub-items.md": [0, /No problems/],
};
for (const [file, [code, pattern]] of Object.entries(changelogs)) {
  test(file, () => {
    const r = check(file);
    assert.equal(r.status, code, r.stdout + r.stderr);
    assert.match(r.stdout + r.stderr, pattern);
  });
}

const notesFiles = {
  "14-notes-good.md": [0, /No problems in the notes/],
  "15-notes-no-upgrade.md": [0, /1 reminder\(s\)/],
  "16-notes-with-title.md": [1, /is a title/],
  "17-notes-version-heading.md": [1, /is a version heading/],
};
for (const [file, [code, pattern]] of Object.entries(notesFiles)) {
  test(`--notes ${file}`, () => {
    const r = notes(file);
    assert.equal(r.status, code, r.stdout + r.stderr);
    assert.match(r.stdout + r.stderr, pattern);
  });
}

test("a title in tag-body notes is one problem, not also text before the first section", () => {
  const r = notes("16-notes-with-title.md");
  assert.doesNotMatch(r.stdout, /text before the first section/);
});
test("tag-body notes are not a changelog file", () => {
  const r = check("14-notes-good.md");
  assert.equal(r.status, 1);
  assert.match(r.stdout, /does not start with "# Changelog"/);
});
test("a newest version dated today gets no date reminder", () => {
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const dir = mkdtempSync(join(tmpdir(), "changelog-test-"));
  const file = join(dir, "CHANGELOG.md");
  writeFileSync(file, `# Changelog\n\n## 1.0.1 - ${day}\n\n### Fixed\n\n- A fix.\n\n## 1.0.0 - 2026-01-01\n\n### Added\n\n- First.\n`);
  const r = run("check", file);
  rmSync(dir, { recursive: true, force: true });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /is not today/);
});
test("a newest version dated another day gets a reminder, not a problem", () => {
  const r = check("01-good.md");
  assert.equal(r.status, 0);
  assert.match(r.stdout, /reminder: 2026-11-24 is not today/);
});
test("a missing file is wrong usage", () => {
  assert.equal(check("no-such-file.md").status, 2);
});
test("--notes without a file is wrong usage", () => {
  assert.equal(run("check", "--notes").status, 2);
});
test("--notes with --all is wrong usage", () => {
  assert.equal(run("check", "--notes", join(here, "14-notes-good.md"), "--all").status, 2);
});
test("print is gone", () => {
  const r = run("print", "1.4.0", join(here, "01-good.md"));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /unknown command "print"/);
});
