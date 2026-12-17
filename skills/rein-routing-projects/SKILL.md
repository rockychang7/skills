---
name: rein-routing-projects
description: "Builds and looks after a router repository: one folder with an index of a person's projects and generated rules (a plain AGENTS.md) that have any coding agent work out which project a request is about, whether it touches several, and what to change in each, then go to that project to change it. Covers building one, refreshing it after this skill is upgraded, moving to a new computer, rescanning and drafting project descriptions. Use when the user types /rein-routing-projects. Not for the everyday work inside a router repository (its AGENTS.md covers that), routes in a web app, or deciding where project documents go."
disable-model-invocation: true
license: MIT
compatibility: "Requires Node.js 18+ (no dependencies). The generated rules are a plain AGENTS.md, for any coding agent that reads one."
metadata:
  author: rockychang7
  version: "0.2.1"
---

# Routing Projects

A router repository is one folder a person starts their coding agent in, whatever they want changed. Their projects
stay where they are. The router repository holds an index of them, a few pages of rules, and in `.router/` the script
and references those rules use. The rules have the agent settle three things before it changes anything: which
project, one or several, and what to change in each. Then it goes to that project and changes it there; how it gets
there (a session started in the project, a subagent, switching folders) is the agent's own choice.

This skill builds and looks after router repositories, only when the user invokes it. Everything the everyday rules
need is copied into the repository, so it works without the skill and on any computer it is cloned to:
`references/many-projects.md` (changing several projects at once) and `references/describing-projects.md` go into
`.router/`, and the rules send the agent there. This skill reads only the second, when it drafts descriptions.

Talk to the user in the language they write in. The generated rules come in English or Chinese (`language` in the
answers); use the user's language unless they ask otherwise.

Three rules hold throughout:

- **Where the projects are, and what the router repository is called and where it lives, are the user's to decide.**
  Look at the computer first, then ask once, with what you saw and a recommendation.
- **Nothing of any one person goes into this skill's files.** Their folders and custom checks go into their
  `router.json`; descriptions into `registry/notes.json`; their own rules below the markers in `AGENTS.md`.
- **One router repository is one set of projects, with no divisions inside.** Someone who wants things kept apart
  (work and private, one client and another) builds one router repository per set. They share nothing.

## Done when

- The router repository has `router.json`, an `AGENTS.md` with the generated block, `.router/` and `registry/index.md`.
- Every project has a description, drafted ones marked as drafts, and the user knows where to correct them.
- Everything is committed in the router repository. Nothing is pushed: that is the user's call.
- The user knows how to check it: start a coding agent in the router repository and ask "where is <project>, and what
  would you change for <request>?".

## Output

A short reply, in the user's language: where the router repository is; how many projects it found and which carry
their own configuration; how many descriptions were drafted and where to correct them; the commit; that nothing was
pushed; how to check it. For a refresh or a rescan: what changed, in one or two sentences.

## Running the script

`route.mjs` below stands for `node <this skill's folder>/scripts/route.mjs`. `setup` runs only from here, because it
needs the templates; it previews, and writes only with `--apply`. It refuses a place inside another git repository, a
folder that is not empty, and an existing router repository: when it refuses, tell the user why; do not work around
it. Inside a router repository the same script sits at `.router/route.mjs` and finds the repository by itself; `scan`,
`evidence` and `who-uses` run from there.

## Which situation

| Situation | What to do |
| --- | --- |
| "Build me a router repository", "one place to start from for all my projects" | [1. Build one](#1-build-one) |
| The skill was upgraded; "refresh the router rules" | [2. Refresh](#2-refresh) |
| A new computer, or the project folders moved | [3. A new computer](#3-a-new-computer) |
| "Rescan", a new folder of projects, descriptions missing or wrong | [4. Rescan and describe](#4-rescan-and-describe) |
| "Keep work and private projects apart" | Section 1 once for each set |
| A hand-made hub or entry repository already exists | Not taken over: section 1 builds a new one next to it, and the user moves their own rules from the old one below the markers |

## 1. Build one

1. **Look first.** Find the folders that hold many git repositories (common code folders, any the user mentioned) and
   how many each holds; whether they are grouped one level down (a folder of folders); how the user names
   repositories. If a repository already looks like a hand-made hub (rules for agents at its root, a project list),
   say that this skill builds a new router repository instead of taking that one over.
2. **Ask once, both questions together, each with what you saw and your recommendation:**
   - **Where the projects are**: list the folders found and how many repositories each has; the user ticks and adds.
     A folder whose projects sit one level down in sub-folders gets `groups`.
   - **What the router repository is called and where it goes**: next to the projects, not inside any project or git
     repository; a lowercase-hyphen name that follows the user's naming and clashes with nothing.

   Only if the user brings it up: a list of their own that records what depends on what (it becomes a custom check:
   a name and how to check it). If the user wants things kept apart, say it means one router repository per set.
3. **Write the answers** to a temporary file outside every project, in the format of
   `assets/templates/router.example.json` (`language`, `roots`, optional `checks`).
4. **Preview, then build.** `route.mjs setup --router <place> --answers <file>`. Show the user what it lists and
   wait: answering the questions is not a yes to building. With their yes, run it again with `--apply`: it creates
   the repository, `router.json`, the rules, a short `README.md`, the copies in `.router/`, and runs the first scan.
5. **Describe the projects**: follow `references/describing-projects.md` for every project the scan lists as
   without a description.
6. **Commit** in the router repository. Do not push; suggest a private remote and leave pushing to the user.
7. **Tell the user how to check**: start a coding agent in the router repository and ask "where is <project>, and
   what would you change for <request>?".

## 2. Refresh

`route.mjs setup --refresh --router <router repository>` previews; with the user's yes, `--apply`. Only the block
between the two markers in `AGENTS.md` and the files in `.router/` are replaced; `router.json`, the notes and
everything below the markers stay as they are. Commit.

## 3. A new computer

1. Clone the router repository.
2. If the project folders sit elsewhere on this computer, correct `roots` in `router.json`.
3. `node .router/route.mjs scan` in the router repository, and commit.

## 4. Rescan and describe

`node .router/route.mjs scan` rewrites the index. A new folder of projects: add it to `roots` in `router.json` first.
Projects without a description: `references/describing-projects.md`. The router's own rules already tell the agent to
rescan when the index is out of date, so the user rarely needs this section.

## When to stop and ask

- Before building: the two questions, then the preview. A yes to one is not a yes to the next.
- Before a refresh: the preview.
- Before adding any file to a repository that is not the user's.
- Before changing global configuration (user-level settings of any tool, global skill folders).
- When `route.mjs` refuses.
