# Changing several projects at once

Read this when the router repository's rules (section 2) decided that a request touches several projects: the user
named more than one, or the change alters the outward-facing part of something other projects really use.

The shape is the one batch-change tools use (preview first, the same branch name everywhere, track to the end), cut
down to one person: one Markdown change list and git branches. Each change still happens in one project at a time.

`route.mjs` below is `node .router/route.mjs`, run in the router repository.

## Done when

- A change list exists and the user approved it.
- Every row on it is verified, or says why the run stopped.
- Nothing was pushed, merged or released without the user's yes.
- The list and its progress are in one file in the router repository, `docs/process/work/<YYYY-MM-DD>-<short-name>/plan.md`,
  so a new session can pick the work up. The short name is lowercase English words joined by hyphens
  (`rename-format-day`). Whether the file is committed, and where it goes once finished, follows this repository's
  own rules for documents; with no such rule, leave it where it is, uncommitted.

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

| Order | Project | What changes | How to verify | Status | Result |
| --- | --- | --- | --- | --- | --- |

Status is one of: to do, verified, failed. Result is filled in as you go: the branch, the commit and what the check
showed; or, for a failed row, where it got stuck. A project the index marks as carrying its own configuration says so
in its row.

Order the rows like this:

1. The shared thing itself first, verified in its own project.
2. If the old way of using it still works, users can follow at their own pace. If it breaks, either make old and new
   both work first and remove the old once every user has moved ("expand, then contract"), or change and verify every
   user before anything is pushed.
3. Of the users, the simplest one goes first as a pilot; the rest only after the pilot passes.

Also write down: the branch name used in every project, `route/<YYYY-MM-DD>-<short-name>`; how to undo each project;
which later steps need another yes (push, merge, release).

**Stop here and wait for the user's yes.**

## 3. One project at a time

For each row, in order, go to the project (how is your choice; a project carrying its own configuration as section 3
of the router rules says), then:

1. `git status`. Uncommitted changes: stop and ask. If the user wants them left alone, work in a separate
   `git worktree`.
2. Create the branch `route/<YYYY-MM-DD>-<short-name>` from the default branch.
3. Read its rule file, make the row's change by its rules, run the row's verification.
4. Passed: commit locally in the project; set the row to "verified" and fill in its result.
5. Failed: set the row to "failed" with where it got stuck, and **stop the whole run**. Do not go on to the next row.
   Projects already done stay on their branches, untouched.
6. Cannot do a step in that project (cannot get there, cannot write or commit): set the row to "failed" with why, and
   stop the same way; tell the user, do not work around it.

## 4. Wrap up, then stop again

When every row is verified, give the user a short summary: which projects changed, their branches and commits, the
verification results, the users out of reach.

Then ask once which of them to push, merge or release, and do only what the user says yes to. If a project's own rules
name a special command for pushing or releasing, use it; do not go around it.

Afterwards set `plan.md` to `status: done`.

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
