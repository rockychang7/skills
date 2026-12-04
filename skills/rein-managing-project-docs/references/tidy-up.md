# Tidy up scattered documents

Section 6 of SKILL.md. "Section N" below means a section of SKILL.md.

In one project, documents from version 0.1 of this skill, or an old repository of documents the user made before.

1. `docs.mjs check` and work through what it lists. An old documents repository: first work out which project each
   folder belongs to; register unregistered projects by section 2.
2. For every item, say where it would go and what it would be called; put it all in one table for the user and act
   only after a yes.
3. **The project's own documents under other names** (`check` says `own-docs-name`: an `ARCHITECTURE.md` at the root,
   a `docs/conventions.md`): the table proposes the fixed name and lists every line that points at the old one
   (`AGENTS.md`, `CLAUDE.md`, README); after a yes, rename and fix those lines, nothing else. Files the project's own
   rule files use under a name of their own (a spec-driven workflow's `SPEC.md` and `TASKS.md`) stay as they are:
   add their paths to `allow` (`docs.mjs init --allow <path>`) so the checks let them through.
4. Cannot tell the type (one file mixes a plan and a decision): put the whole file in `docs/process/notes/`; do not
   split it.
5. Documents leaving the repository that were committed stay in history: tell the user as in section 4.
6. The repository has the user's uncommitted or staged changes: do not move tracked files there (your renames would
   end up in their next commit). List what would move and leave it for when their work is committed.
7. Whether to delete or archive an emptied old repository is the user's call.

**From version 0.1.** The registry is converted when read (four types in the repository → `--commit`; all in the
store → `--no-commit`; a mix → not decided, ask). The documents move by hand, with the table of step 2:

- `docs/work/`, `docs/decisions/`, `docs/notes/` in the repository → `docs/process/` (same names). `docs/internals/`:
  a page explaining something to the user → `docs/process/explain/`; a code map or conventions for agents → the
  project's own (`docs/ARCHITECTURE.md`, `docs/CONVENTION.md`).
- The store's `projects/<project>/{work,decisions,notes}` → the project's `docs/process/`. `internals/` there: same
  split as above; agent-facing ones go back to the project's own places, and the rule files point there again.
- Then `docs.mjs init` and `docs.mjs backup --force` once (the store's copy becomes the copy of `docs/process/`; the
  old layout stays in its history).
