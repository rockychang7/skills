---
name: rein-writing-skills
description: "Writes a new agent skill, or improves an existing one, from the user's own material: corrections they keep making, steps they repeat, a failure they saw. Use when the user wants a way of working saved as a skill (\"做成技能\", \"存成技能\"), says a skill does not trigger or does the wrong thing (\"这个技能老不触发\"), or asks to review, improve or test a skill (\"优化一下这个技能\", \"测一下这个技能\"), even when they have already listed the rules and only say \"make it a skill\", or only say \"make it more complete\" (\"写完整点\"). Not for rules that must hold every time (use a hook), project-wide instructions (AGENTS.md, CLAUDE.md), or running a skill."
license: MIT
compatibility: "Requires Node.js 18+ (no dependencies) to run scripts/skill.mjs; its run and triggers commands also need Claude Code or Codex."
metadata:
  author: rockychang7
  version: "0.3.0"
---

# Writing skills

A skill tells an agent, for one kind of task, what to hand over, in what steps, where to stop and ask, and what
not to do. Every line has to change what the agent does, and every rule has to come from the user.

Talk to the user in the language they write in. Write the skill in the language the user asks for; if they do not
say, in the language of the other skills in the folder it goes into, or else theirs. The headings and the
description's fixed phrases follow the skill's language too: a Chinese skill says "用于……，即使……也用。不用于……",
not "Use when". This skill being in English is no reason to write in English.

## Done when

- `skill.mjs check <skill folder>` reports no error, and every warning is fixed or the user knows why it stays.
- Every rule in the skill traces to the user's material or answers. Nothing is in the files that the user did not see
  in the design or say yes to afterwards: something written in first and then offered for deletion does not count.
- The user saw the design (a new skill) or the before and after (a change) before SKILL.md, a reference, a template
  or a script was written.
- A change answers one failure the user described, and the skill grew only by what that failure needs.
- The reply says what [Output](#output) lists.

## Running the script

`skill.mjs` below stands for `node <this skill's folder>/scripts/skill.mjs`; `<command> --help` lists the options.

- `check <skill folder>...`: structure and wording, free. Each problem names the line and the fix.
- `run` and `triggers` start real agent sessions and cost money: read `references/testing.md` before using either.

## Which situation

| Situation | What to do |
| --- | --- |
| A way of working to save, with material: rules, corrections, a result they liked, the steps | [New skill](#new-skill) |
| "Write me a skill for X" with no material ("按我的习惯来"), or for a task the user has not done yet | Ask whether they have done this task, and where they corrected the agent or kept saying the same thing. If not, say a skill is not worth writing yet: do the task first. Do not fill the gaps with common practice |
| A skill does not trigger, does the wrong thing, or the user keeps correcting it | [Change a skill](#change-a-skill) |
| An existing skill to redo from scratch, its positioning settled with the user first (often by Q&A) | [New skill](#new-skill), with those answers as the material; say this is the path. Copy the old version to a temporary folder first: a test compares with it as well as with no skill |
| "Make it better / more complete / more professional", with no failure named | Ask for one time it went wrong. Offer a review instead: `check` plus a read against `references/writing.md`, reported, nothing changed |
| "Check / review this skill" | The review above |
| "Test this skill": does it trigger, does it help | Read `references/testing.md`; say which cases, roughly what they cost and how long they take; run after a yes |
| A rule that must hold every time ("每次提交前都要…") | Not this skill. Say a skill cannot promise it (the agent may not load it) and a hook can |

## New skill

1. **Collect the material**: from the conversation first, then from the user. A skill is worth writing when the user
   has done this kind of task and corrected the agent, or says the same thing every time. Done when every rule you
   will write traces to something they said or showed.
2. **Sort it.** What a script can check (formats, names, banned words) becomes a script the skill runs. What every
   task in the project needs belongs in the project's `AGENTS.md`: tell the user, do not move it yourself. What needs
   judgement in this kind of task goes in the skill.
3. **Show the design and wait for a yes.** Read `references/writing.md` first: the name and the description are
   settled here. Show the name, the description, each section of the body in one line, the scripts and templates,
   and where it goes. If the user has not said where: in the project (`.claude/skills/<name>/` for Claude Code,
   `.agents/skills/<name>/` for Codex) or theirs alone (`~/.claude/skills/`, `~/.agents/skills/`). A repository of
   skills has its own place for them; follow it.
4. **Write it** from `assets/SKILL.template.md`. Write only what the design showed, in its words, and leave out the
   template's sections it did not list. Anything that occurs to you while writing stays out of the file, down to a
   clause: a rule, a section, a pitfall, an extra "even when" in the description, an emphasis such as "even if it
   looks wrong to you". List it in your reply as your suggestion, and add it only after a yes.
5. **Check.** Run `check` and fix what it reports. Then read each line and ask: without it, would the agent do
   anything differently? If not, delete it.
6. **Hand over**: [Output](#output).

## Change a skill

1. **Get one real failure**: what the user said, what the agent did with the skill, what they wanted. "It could be
   better" is not one.
2. **Copy the skill folder to a temporary folder** before editing, not next to the skill. If the user asks for a
   test, the copy is the old side.
3. **Find where it went wrong:**

   | The agent | Change |
   | --- | --- |
   | did not load the skill | The description: the situation in the user's words, and "even when ..." for the case the agent thinks it can handle alone. Another skill took it: a "Not for" in both |
   | loaded it and did something else | The step, the done-when line or the output that allowed it |
   | keeps forgetting a rule a machine can check | A script the skill runs, or a hook |

4. **Make the smallest change.** Merge into a line that is there before adding one. Keep the user's words, terms and
   section names. Edit the part, not the whole file.
5. **Show the before and after**, write after a yes, and run `check`.

## When to stop and ask

- Before writing or changing SKILL.md, a reference, a template or a script: show the design, or the before and after.
- Before adding a rule, section or example the user did not give.
- Before writing outside the project, or changing another skill.
- Before anything that costs money (`run`, `triggers`), together with the cases it runs.

## Pitfalls

| Situation | What to do |
| --- | --- |
| Asked to make a skill "more complete" or "more professional" | Ask what went wrong. Agents grew a 40-line skill to 73 and to 106 lines with sections nobody asked for, and renamed the user's own term; skills that try to cover everything do worse on average |
| Checking a fix by asking again in the same session | Use a new session: skills are listed when it starts. Also try a look-alike request that must not load it |

## Output

Tell the user, in plain words:

1. What the skill does, in one sentence, and where it is.
2. What to say to bring it in, and what it is not for.
3. What `check` reported. Whether it was tested: the results if it was; if not, say so, and that they can ask for a
   test.
4. What you decided for them (the name, the place), and any rule you added with their yes.
