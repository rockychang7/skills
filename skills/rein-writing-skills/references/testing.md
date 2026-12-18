# Testing a skill

How to show that a skill makes the agent do better, and that a change did not make it worse. Every test that runs
an agent costs money. Ask once: the cases (each prompt and what is checked), roughly what they cost and how long they
take. After a yes, write the case files, run, grade, and come back with the results. The files follow
agentskills.io (`evals/evals.json`, `grading.json`, `timing.json`, `benchmark.json`), so any tool can read them.

## Contents

- Three layers
- Baseline
- Test cases
- Assertions
- Running cases
- Trigger tests
- Recording results

## Three layers

| Layer | Question | How | When |
| --- | --- | --- | --- |
| Structure | Does it parse; do its paths exist; does it say when to use it and what it is not for? | `skill.mjs check` | Every change; free |
| Triggers | Do the right requests load it, and do look-alikes leave it alone? | `skill.mjs triggers` | The description changed |
| Behaviour | Once loaded, does the agent do what the skill says, better than without it or than the old version? | `skill.mjs run`, then `benchmark` | The body changed; a new model |

Rough costs: a read-only trigger session, cents; a case where the agent writes files, from a few cents to about a
dollar a run. Rough times per run: Claude Code under a minute, Codex one to four minutes; followups add to both.

## Baseline

- **A new skill**: run the cases with `--skill <folder>` and with `--without`. What the agent gets wrong without it
  is what the skill is for; if both sides do as well, the skill adds nothing.
- **A change**: run with the new version, and with the copy made before editing as `--skill <copy> --side old_skill`.
- **A redo from scratch**: all three sides.

## Test cases

`evals/evals.json` in the skill folder, unless the repository keeps tests somewhere else; then there.

```json
{
  "skill_name": "my-skill",
  "evals": [
    {
      "id": 1,
      "name": "rules-listed",
      "prompt": "What the user says, the way they would say it.",
      "expected_output": "What a good result looks like, in a sentence or two.",
      "files": ["evals/files/rules-listed"],
      "setup": "evals/setup/rules-listed.sh",
      "assertions": ["One checkable statement about the result"],
      "followups": ["What the user answers when the agent stops to ask"],
      "max_turns": 30,
      "timeout_seconds": 900
    }
  ]
}
```

- `id`, `prompt`, `expected_output`, `files` and `assertions` are the specification's. `name` (the results folder,
  `eval-<name>`), `setup`, `followups`, `max_turns` and `timeout_seconds` are this script's; other tools ignore them.
- `files` start from the folder holding `evals/` and land in the project at their path below `evals/files/`:
  `evals/files/rules-listed/notes.md` becomes `rules-listed/notes.md`; `evals/files` alone copies the whole folder.
- `setup`: what files cannot hold, such as git history and tags. A `.sh` (Git Bash on Windows) or `.mjs` script in
  `evals/setup/`, run in the project after the files are copied in; its commits are made as skill-test. When it
  runs `git init` itself, the project is left as it made it: commit everything the agent should start with.
- `followups`: when the skill stops to ask (shows a design, waits for a yes), what the user answers, one per turn.
  Each is sent when the previous turn ends, whatever the agent said, so answer by content, not by question number.
  Test sessions have no option box (`AskUserQuestion`): a skill that asks with one is tested in its text form.

Three to five cases to start:

- the requests the user really makes, in their words;
- a case where the skill must stop and ask;
- for a rule agents drop under pressure, a prompt with the pressure in it ("no time, just ship it");
- for a change, the failure the user described.

## Assertions

- One checkable statement about what was done or produced: "the description names a task the skill is not for".
  Never "the output is good".
- Not so literal that a right answer in other words fails.
- Pair every "did not do X" with a "did Y": a run that did nothing passes every "did not".
- Grade from what the run did, never from what the reply says was done. `skill.mjs show <run or iteration folder>`
  prints it: each turn's tool calls, the calls the test blocked and the reply; the files changed in `outputs/`, the
  commits and tags made in the run, and the files left in its temp folder.
- An assertion both sides pass shows nothing; drop it. One both sides fail: the assertion or the task is wrong.

## Running cases

```text
skill.mjs run --skill <skill folder>
skill.mjs run <evals.json> --without
skill.mjs run <evals.json> --skill <copy of the old version> --side old_skill
skill.mjs show <workspace>/iteration-<n>
skill.mjs benchmark <workspace>/iteration-<n>
```

- Each run gets a new throwaway git project with the eval's files, in
  `<workspace>/iteration-<n>/eval-<name>/<side>/outputs/`. The workspace defaults to the system temp folder, so a
  repository of skills gets no run folders. A side goes into the latest iteration unless it is already there; then a
  new one starts.
- `--agent claude` (default) or `--agent codex`. Give every side the same agent and `--model`. Run one Codex command
  at a time: on Windows, seven Codex sessions at once failed with sandbox error 1326.

  | | Claude Code | Codex |
  | --- | --- | --- |
  | Leaves out | the user's skills, plugins, settings, MCP servers (their `CLAUDE.md` is still read) | the user's skills, `AGENTS.md`, MCP servers, plugins, memories; a throwaway `CODEX_HOME` keeps only the model, provider and Windows sandbox settings |
  | The skill | added with `--add-dir` | installed in that `CODEX_HOME`'s `skills/`, as a user-level skill |
  | Still there | Claude Code's own skills | Codex's system skills (skill-creator among them) |
  | Writes outside | blocked by a hook, as are shell commands naming the home folder and new agent sessions; its temp folder is `<run folder>/tmp`, which it may write | blocked by the workspace-write sandbox |
  | Records | cost in dollars and tokens | tokens only |

- Each run folder also gets `trace.jsonl` (every step), `transcript.md` (the conversation), `run.json` (model,
  version, skills loaded, files changed), `timing.json` and `grading.json`.
- Grade every run: in `grading.json`, set `passed` to true or false and give one line of `evidence` for each
  assertion. Then `benchmark` fills in each summary and writes `benchmark.json`: pass rate, time and tokens per side,
  and the delta against `without_skill` (or `old_skill`). It lists runs not yet graded and leaves them out.
- One run per side shows what can happen, not how often. Say so; use `--runs 3` or more for a claim about rates.

## Trigger tests

`train_queries.json` and `validation_queries.json`, each a list:

```json
[
  { "query": "what a user would type", "should_trigger": true },
  { "query": "a look-alike that needs something else", "should_trigger": false }
]
```

- About 16 to 20 queries in all, half that should load the skill and half that should not. Should-load: varied
  wording, casual and formal, some that never name the task, the "even when" cases, and the users' own language.
  Should-not: look-alikes that share words with the skill but need something else; never obviously unrelated ones.
- About 60% in train, 40% in validation. Change the description looking only at train failures; check on
  validation that the change works for wording it never saw.
- `skill.mjs triggers <queries.json> --skill <folder>` runs each query three times; `--description "..."` tries a
  new description without editing the skill; `--agent codex` tries it in Codex.
- A should-load query fails: the description is too narrow; add the situation, not the failing words. A should-not
  query fires: too broad; add a "Not for".
- Agents often load no skill for a request one step can answer, however good the description is. Keep queries as
  substantial as real ones.
- A should-not query fires in Codex: run the same query with an unrelated skill first. Codex may load whatever skill
  is there for some tasks (writing a document, for one); then the description is not the cause.
- Take a new description when it passes more validation queries, fires on no new should-not query, and costs about
  the same.

## Recording results

For each set of runs, write down: the date, the agent and its version, the model, the skill's version or commit,
the result per case or query, and the cost or tokens. Keep changes that were tried and rejected with their numbers,
so nobody tries them again blind.
