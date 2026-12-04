---
name: rein-routing-projects
description: "Builds and looks after a router repository: one place to start a coding agent for all of a person's projects, where generated rules have the agent decide which project a request is about, whether it touches several projects, and where to make the change. Covers building one (asks where the projects are, the router's name and place, which coding tools), turning an existing hand-made hub into one, refreshing the generated rules after an upgrade, moving to a new computer, rescanning and drafting project descriptions. Use when the user types /rein-routing-projects. Not for the everyday work inside a router repository (its own AGENTS.md covers that) or for deciding where project documents go."
disable-model-invocation: true
license: MIT
compatibility: "Requires Node.js 18+ (no dependencies) to run scripts/route.mjs. The generated rules cover Claude Code, Codex, OpenCode and Antigravity."
metadata:
  author: rockychang7
  version: "0.1.0"
---

# Routing Projects

A router repository is one folder a person starts their coding agent in, whatever they want changed. Their projects
stay where they are. The router repository holds an index of them and a few pages of rules, and the rules have the
agent settle three things before it touches anything: which project, one project or several, and where to make the
change (in this session, or inside the project so that its own skills, settings, hooks and MCP servers apply).

This skill builds and looks after router repositories. It is only used when the user invokes it, so the everyday
rules it generates must work without it: every command and file those rules need is written into them with its full
path (the script, `references/many-projects.md`, `references/describing-projects.md`).

Talk to the user in the language they write in. The generated rules come in English or Chinese (`language` in the
answers); use the user's language unless they ask otherwise.

Three rules hold throughout:

- **Where the projects are, what the router repository is called and where it lives, and which tools are used are the
  user's to decide.** Look at the computer first, then ask once, with what you saw and a recommendation.
- **Nothing of any one person goes into this skill's files.** Their folders, tools and custom checks go into their
  `router.json`; descriptions into `registry/notes.json`; their own rules below the markers in `AGENTS.md`.
- **One router repository is one set of projects, with no divisions inside.** Someone who wants things kept apart
  (work and private, one client and another) builds one router repository per set. They share nothing, and the
  agent's memory stays apart too, which one repository with sub-folders cannot give.

## Done when

- The router repository has `router.json`, an `AGENTS.md` with the generated block, and `registry/index.md`.
- Every project has a description, drafted ones marked as drafts, and the user knows where to correct them.
- Everything is committed in the router repository. Nothing is pushed: that is the user's call.
- The user knows how to check it: start each of their tools in the router repository and ask "where is <project>,
  and how would you change it?".

## Output

A short reply, in the user's language: where the router repository is; how many projects it found and which ones
must be worked on from inside; how many descriptions were drafted and where to correct them; the commit; that nothing
was pushed; how to check it. For a refresh or a rescan: what changed in one or two sentences.

## Running the script

`route.mjs` below stands for `node <this skill's folder>/scripts/route.mjs`. It finds the router repository by
looking upward from the current folder for `router.json`, or takes `--router <folder>`. `setup` only previews; it
writes with `--apply`. It refuses a place inside another git repository and a folder that is not empty (unless
`--adopt`): when it refuses, tell the user why; do not work around it.

## Which situation

| Situation | What to do |
| --- | --- |
| "Build me a router repository", "I want one place to start from for all my projects" | [1. Build one](#1-build-one) |
| There is already a hand-made hub or entry repository to turn into one | [2. Turn an existing hub into one](#2-turn-an-existing-hub-into-one) |
| The skill was upgraded; "refresh the router rules" | [3. Refresh after an upgrade](#3-refresh-after-an-upgrade) |
| A new computer, or the project folders moved | [4. A new computer](#4-a-new-computer) |
| "Rescan", a new folder of projects, descriptions missing or wrong | [5. Rescan and describe](#5-rescan-and-describe) |
| "Keep work and private projects apart" | Section 1 once for each set: one router repository per set |

## 1. Build one

1. **Look first.** Find the folders that hold many git repositories (common code folders, any the user mentioned)
   and how many each holds; whether they are grouped one level down (a folder of folders); how the user names
   repositories; which tools are installed (`claude`, `codex`, `opencode`, `agy` on the path). If one repository
   already looks like a hub (rules for agents at its root, a project list), ask whether to turn it into the router
   repository; if so, go to section 2.
2. **Ask once, three questions together, each with what you saw and your recommendation:**
   - **Where the projects are**: list the folders found and how many repositories each has; the user ticks and adds.
     A folder whose projects sit one level down in sub-folders gets `groups`.
   - **What the router repository is called and where it goes**: next to the projects, not inside any project or git
     repository; a lowercase-hyphen name that follows the user's naming and clashes with nothing.
   - **Which tools**: only these get "how to enter a project" lines and settings.

   Only if the user brings it up: a list of their own that records what depends on what (it becomes a custom check:
   a name and how to check it). If the user wants things kept apart, say it means one router repository per set.
3. **Write the answers** to a temporary file outside every project, in the format of
   `assets/templates/router.example.json` (`language`, `roots`, `tools`, optional `checks`).
4. **Preview, then build.** `route.mjs setup --router <place> --answers <file>`. Show the user what it lists and
   wait: answering the three questions is not a yes to building. With their yes, run it again with `--apply`: it creates
   the repository, `router.json`, the rules, a `README.md` saying how to start each tool there, the Claude Code settings
   that let a session there reach the project folders (and make edits to work-inside projects ask first; every scan
   keeps that list current), and runs the first scan.
5. **Describe the projects**: follow `references/describing-projects.md` for every project the scan lists as
   without a description.
6. **Commit** in the router repository. Do not push; suggest a private remote and leave pushing to the user.
7. **Tell the user how to check**: start each tool in the router repository as its `README.md` says (Codex and
   Antigravity need the project folders passed in to write there) and ask "where is <project>, and how would you
   change it?".

## 2. Turn an existing hub into one

1. Read the old hub's rule files, project lists and scripts. Sort everything in it into three kinds and show the user
   the table:
   - **Now generated**: project lists, finding a project, how to enter one, the steps for changing several projects,
     scan and lookup scripts. These are replaced and the old ones deleted.
   - **The person's own**: their approval levels, background jobs, links to their other systems, anything else
     particular to them. Kept: their rules move below the markers in `AGENTS.md` word for word, headings included;
     their scripts stay in their own folders.
   - **A project's documents** (plans, design notes, decision records): they do not belong in a router repository;
     move them back to their project, by whatever document rules the user follows.
2. Wait for the user's yes on the table.
3. Write the answers from the old configuration, then `route.mjs setup --router <hub> --answers <file> --adopt`.
   Show the user what it lists and wait: a yes to the table is not a yes to applying. With their yes to the preview,
   run it again with `--apply`. Nothing is deleted: the generated block goes to the top of `AGENTS.md` and the old
   text stays below it. Then carry out the table: delete what is now generated, move the person's own rules below
   the markers.
4. Section 1, steps 5 to 7.

## 3. Refresh after an upgrade

`route.mjs setup --refresh` previews; with the user's yes, `--apply`. Only the block between the two markers in
`AGENTS.md` is regenerated, and missing folders are added to the Claude Code settings; `router.json`, the notes and
everything below the markers stay as they are. Commit.

## 4. A new computer

1. Clone the router repository.
2. If the project folders sit elsewhere on this computer, correct `roots` in `router.json`.
3. `route.mjs setup --refresh --apply`: the rules carry the script's full path, which differs between computers.
4. `route.mjs scan`, and commit.

## 5. Rescan and describe

`route.mjs scan` rewrites the index. A new folder of projects: add it to `roots` in `router.json` first. Projects
without a description: `references/describing-projects.md`. The router's own rules already tell the agent to rescan
when the index is out of date, so the user rarely needs this section.

## When to stop and ask

- Before building: the three questions, then the preview. Before turning a hub into one: the table, then the preview.
  A yes to one is not a yes to the next.
- Before adding any file to a repository that is not the user's.
- Before changing global configuration (user-level settings of any tool, global skill folders).
- When `route.mjs` refuses.
