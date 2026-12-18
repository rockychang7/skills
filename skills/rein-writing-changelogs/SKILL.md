---
name: rein-writing-changelogs
description: "Writes the release notes for a new version of the user's own project, for the people who use it: what changed for them and how to upgrade, in one fixed format, into CHANGELOG.md or wherever the project keeps its notes. Use when releasing a version or asked to write a changelog or release notes (\"写更新说明\"), even when the user only says \"发版\" or \"tag v1.4\". Not for commit messages, pull request descriptions, READMEs, internal release records, or a company service's test or deploy notes."
license: MIT
compatibility: "Requires Node.js 18+ (no dependencies) to run scripts/changelog.mjs."
metadata:
  author: rockychang7
  version: "0.3.1"
---

# Writing changelogs

Release notes tell the people who use a project what changed for them in one version, and what they have to do to
upgrade.

This skill writes the notes and stops there. The version file, the commit, the tag, the push and the GitHub Release
belong to the user or the project's own release process. Only when the request itself asks for the tag ("写完直接打
tag"), make it after the notes, and do not push.

## Done when

- `changelog.mjs check` (or `check --notes`) reports no problems for the new notes; where the project's rules set
  their own format, `check` is not run and the reply says so.
- The user has seen the notes, the version and where they were written.
- Nothing was committed or pushed, no tag was made unless the request asked for one, and older entries are unchanged.

## Running the script

`changelog.mjs` below stands for `node <this skill's folder>/scripts/changelog.mjs`, run from the project root.

- `check [file]`: checks the newest version in a changelog file (`--all`: every version).
- `check --notes <file>`: checks notes with no `# Changelog` or version heading, as kept in a tag body.

Each problem names the line and the fix. Exit 0 no problems, 1 problems, 2 wrong usage or no file.

## Where the notes go

Write them where, and in the language, the project already keeps its notes: its release rules in `AGENTS.md` or
`CLAUDE.md` (where they set a format or a place, they win over this skill), its `CHANGELOG.md` (the new version at
the top, below `# Changelog`), or the body of its earlier tags.

When the project has none of these, ask once, offering `CHANGELOG.md` in the language of the README. The file you
create is the project's way from then on.

Notes for a tag body go in a file in the system temp folder, not in the project; the tag is made with
`git tag -a <tag> -F <file> --cleanup=verbatim` (without it, Git drops the `##` headings as comments).

## The notes

```markdown
# Changelog

## 1.4.0 - 2026-11-24

### Breaking Changes

- <what changed>. To upgrade: <what the user does>.

### Added

- ...

### Changed

- ...

### Fixed

- ...
```

- Every new version uses this format, whatever the older entries look like. Older entries stay as they are.
- Sections in this order, only those with items, named in the language of the notes: in Chinese, 不兼容改动, 新增,
  调整, 修复.
- Notes for a tag body have only the sections, as `##` headings.
- Each item says what a user notices, in a sentence or two; one item may cover several commits. A breaking change
  may run longer, in sub-items.
- Every breaking change says how to upgrade: the commands, the files to edit, what is lost.
- Every upgrade of a dependency or runtime goes under Changed: what was upgraded, and to which version.
- Refactoring, CI and tests stay out unless users feel them; then they go where the effect belongs (a higher minimum
  Node.js is a breaking change). A version with nothing else gets one line under Changed: nothing changes in use.
- No commit hashes, commit lists, install instructions, ticket ids, links into private repositories or
  company-internal details.

## Steps

1. **Find what changed**: the commits and the diff since the last tag (`git describe --tags --abbrev=0`). The
   commits are material, not text. With no tag, this is the first release: write what the project does, and say so
   when you show it.
2. **Find where the notes go**, as above.
3. **Set the version**: what the user said; else the one in the project's version file; else suggest one from the
   changes: a breaking change raises the major (the minor below 1.0), anything added the minor, the rest the patch.
   With no version anywhere, 0.1.0.
4. **Write the notes and run `check`**, unless the project's rules set their own format; fix what it reports.
5. **Show the user and stop.**

When the user asks to fill in versions that have no notes, or to bring older entries into this format, write them
version by version from the tags, then run `check --all`.

## When to stop and ask

- The project has no way of keeping notes yet: no release rules, no `CHANGELOG.md`, no notes in tags.

## Pitfalls

Seen in earlier releases of the user's projects:

| Situation | What to do |
| --- | --- |
| The Release text was a list of commits, or only said how to install | Write what changed for users; a commit list tells them nothing they can act on |

## Output

The version (and why, when you suggested it); where the notes were written (the file, or the temp file for a tag
body); the `check` result; the notes in full, exactly as written.
