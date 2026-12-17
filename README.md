# Skills

English | [简体中文](./README.zh-CN.md)

A personal collection of reusable agent skills — mostly workflow and tooling skills that I use across projects. Skills follow the [Agent Skills](https://agentskills.io/specification) format and can be installed with the [skills](https://github.com/vercel-labs/skills) CLI, listed on [skills.sh](https://www.skills.sh/).

## Install

```bash
# Install all skills
npx skills add rockychang7/skills

# List available skills without installing
npx skills add rockychang7/skills --list

# Install a specific skill
npx skills add rockychang7/skills --skill <skill-name>

# Update installed skills
npx skills update
```

## Available Skills

| Skill | Description |
| --- | --- |
| [rein-analyzing-requirements](./skills/rein-analyzing-requirements/SKILL.md) | Turns a product requirement document into an analysis checked against the code, then generates the requirement brief, backend plan, table SQL, release checklist and frontend API guide. When the requirement changes, marks what changed since each reader's last copy and drafts the team notice. Output in Chinese or English. Needs Python 3.9+ (standard library only) |
| [rein-grilling-me](./skills/rein-grilling-me/SKILL.md) | Grills you with questions until every fuzzy point in a plan, design or idea is settled and you both agree, writing each decision down as it is made: into the material you are working from (a plan, a requirement analysis), or, when there is none, into a decision document placed by the project's rules. Lays out the agenda first and says what is being decided and why before each question; one recommended answer per question (an option box in Claude Code, numbered text elsewhere); ends by asking whether the plan is final and whether to start now, and builds nothing before you say so. Starts when you ask to settle something by questions and answers ("通过问答形式和我确认", "一个个讨论") or type `/rein-grilling-me`; not when you said to just get on with it, or while hunting a bug. No dependencies |
| [rein-managing-project-docs](./skills/rein-managing-project-docs/SKILL.md) | Keeps every project's documents under `docs/`, named the same way everywhere. The project's own documents (`AGENTS.md`, `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/CONVENTION.md`) get fixed names, empty skeletons on request and a "where documents are" section, but their content stays yours. Everything made while working with an agent (plans, test records, throwaway scripts and data, mockups, explainer pages, decisions, notes; any format) goes in `docs/process/`; you decide per project or group whether it is committed, and when it is not, git ignores it on your computer and the skill backs it up, one way, to a private store. Ships HTML page templates for explainers, test records and research. Installs a short global rule for Claude Code and Codex. Needs Node.js 18+ (no dependencies) |
| [rein-routing-projects](./skills/rein-routing-projects/SKILL.md) | Builds a router repository: one place to start your coding agent for all your projects. You say what you want; the rules it generates (a plain `AGENTS.md`, for any coding agent) have the agent work out which project that is (from an index with a one-sentence description of each project, drafted by the agent and corrected by you), whether it touches several projects (you named several, or it changes something other projects really use: a library's API, a skill, a CLI), and what to change in each; then it goes to that project and changes it there, in whatever way its tool allows. A project carrying its own skills, hooks or MCP servers is changed so that they apply. Several projects get a change list, a pilot, one project at a time and a stop on the first failure. The script and references are copied into the router repository, so it works without the skill: `route.mjs` scans, finds who uses a library, package or skill, and after an upgrade refreshes the rules without touching your own. Rules in English or Chinese. Runs only when you type `/rein-routing-projects`. Needs Node.js 18+ (no dependencies) |
| [rein-writing-changelogs](./skills/rein-writing-changelogs/SKILL.md) | Writes the release notes for a new version of your project, for the people who use it, where the project already keeps them (`CHANGELOG.md`, the body of an annotated tag, or wherever its `AGENTS.md` says) and in the language its notes already use; the first time, it asks once. One format: Breaking Changes (each with how to upgrade), Added, Changed, Fixed; every dependency upgrade listed; no commit lists, ticket ids or private links. `changelog.mjs check` checks the newest entry (or every entry), and `check --notes` the notes for a tag body. It writes the notes, shows them and stops: the version file, commit, tag, push and Release are yours. Needs Node.js 18+ (no dependencies) |
| [rein-writing-skills](./skills/rein-writing-skills/SKILL.md) | Writes a new agent skill or improves an existing one from your own material (corrections you keep making, steps you repeat, a failure you saw), and keeps it to what the agent would otherwise get wrong. Shows the design, or the before and after, before writing anything; asks for one real failure before changing a skill instead of padding it. `skill.mjs check` checks structure and wording for free; `run`, `benchmark` and `triggers` test a skill in the agentskills.io format, in throwaway Claude Code or Codex sessions, kept apart from your own skills and settings, against no skill or the old version. Needs Node.js 18+ (no dependencies); testing needs Claude Code or Codex |

## Repository Structure

```text
.
├─ skills/                    # All published skills live here
│  └─ <skill-name>/
│     ├─ SKILL.md             # Required: metadata + instructions
│     ├─ references/          # Optional: docs and output templates
│     ├─ scripts/             # Optional: executable helpers
│     └─ assets/              # Optional: static resources
├─ README.md
├─ README.zh-CN.md
└─ LICENSE
```

## Adding a Skill

1. Write it with the [rein-writing-skills](./skills/rein-writing-skills/SKILL.md) skill, or copy its template
   `skills/rein-writing-skills/assets/SKILL.template.md` to `skills/<skill-name>/SKILL.md`.
   - `name` — lowercase letters, numbers and single hyphens only, max 64 chars, **must match the folder name**.
   - `description` — what the skill does, when to use it, and what it is not for; max 1024 chars.
2. Check it; fix every error:

   ```bash
   node skills/rein-writing-skills/scripts/skill.mjs check skills/<skill-name>
   ```

3. Check that the CLI can discover it locally:

   ```bash
   npx skills add . --list
   ```

4. Add a row to the **Available Skills** table in both READMEs, then commit and push.

Once the repository is public on GitHub, skills appear on [skills.sh](https://www.skills.sh/) automatically after they are installed via `npx skills add rockychang7/skills`.

## License

[MIT](./LICENSE)
