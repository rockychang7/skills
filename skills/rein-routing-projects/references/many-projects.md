# Changing several projects at once

Read this when the router repository's rules (section 2) decided that a request touches several projects: the user
named more than one, or the change alters the outward-facing part of something other projects really use.

The shape is the one batch-change tools use (preview first, the same branch name everywhere, track to the end), cut
down to one person: a Markdown change list and git branches. Each write still happens in one project at a time.

`route.mjs` below is the command written at the top of the router repository's `AGENTS.md`.

## Done when

- A change list exists and the user approved it.
- Every row on it is verified, or says why the run stopped.
- Nothing was pushed, merged or released without the user's yes.
- The list and its progress sit in the router repository, in `docs/process/work/<YYYY-MM-DD>-<short-name>/`
  (`plan.md`, and `test.md` for verification results), committed there, so a new session can pick the work up.
  The short name is lowercase English words joined by hyphens (`rename-format-day`). If the tool cannot commit
  (some cannot write to `.git`), do not work around it: tell the user and give them the commit command.

## 1. Find who is affected (read only)

1. Say what changes, how behaviour differs afterwards, and whether the old way of using it still works.
2. Look up the users now, not from memory or an old list:
   - a skill: `route.mjs who-uses skill <name>`. Copies with different fingerprints are stale copies.
   - a Java library: `route.mjs who-uses maven <artifactId>` (or `<groupId>:<artifactId>`); a Node package:
     `route.mjs who-uses npm <name>`.
   - command-line tools, script names and anything else without an install record: `route.mjs who-uses text <word>`.
   - an item in the user's own dependency list: `route.mjs who-uses <check name> <item>` prints how to check it;
     follow that.
   - users this computer cannot see (other people's machines, versions already released): list them as
     "out of reach"; do not pretend they are not there.
3. For every user give the evidence: which file uses it.

## 2. Write the change list, then stop

Write `plan.md`, starting with front matter `status: active`, then this table:

| Order | Project | What changes | How to verify | How to enter (here / inside) | Status |
| --- | --- | --- | --- | --- | --- |

Order the rows like this:

1. The shared thing itself first, verified in its own project.
2. If the old way of using it still works, users can follow at their own pace. If it breaks, either make old and new
   both work first and remove the old once every user has moved ("expand, then contract"), or change and verify every
   user before anything is pushed.
3. Of the users, the simplest one goes first as a pilot; the rest only after the pilot passes.

Also write down: the branch name used in every project, `route/<YYYY-MM-DD>-<short-name>`; how to undo each project;
which later steps need another yes (push, merge, release).

Commit `plan.md` in the router repository. **Stop here and wait for the user's yes.**

## 3. One project at a time

For each row, in order:

1. `git status` in the project. Uncommitted changes: stop and ask. If the user wants them left alone, work in a
   separate `git worktree`.
2. Create the branch `route/<YYYY-MM-DD>-<short-name>` from the default branch.
3. Enter it as its row says. Here: read its rule file and proxy rules, then edit. Inside: as section 3 of the router
   rules says; a background session gets a brief that includes this row and its proxy rules.
4. Run the row's verification and record the result in `test.md`.
5. Passed: commit locally in the project; fill in the branch, commit and result; set the row to "verified"; commit
   `plan.md` in the router repository.
6. Failed: set the row to "failed" with where it got stuck, and **stop the whole run**. Do not go on to the next row.
   Projects already done stay on their branches, untouched.

## 4. Wrap up, then stop again

When every row is verified, give the user a short summary: which projects changed, their branches and commits, the
verification results, the users out of reach.

Then ask once which of them to push, merge or release, and do only what the user says yes to. If a project's own rules
name a special command for pushing or releasing, use it; do not go around it.

Afterwards set `plan.md` to `status: done`, keep what is worth keeping (a decision, a lesson), and move the whole
folder to `docs/process/work/archive/`.

## Undoing

- Not pushed yet: switch the project back to its original branch and delete the `route/…` branch. Other projects are
  not affected.
- Already pushed or released: nothing is undone automatically. Tell the user what it affects and let them choose
  between reverting and a follow-up fix.

## When to stop and ask

- More than 10 users.
- A project has uncommitted changes.
- A verification fails, or a project has no way to verify the change.
- A file would be added to a repository that is not the user's.
- Pushing, merging, releasing, deleting branches, changing global configuration.
