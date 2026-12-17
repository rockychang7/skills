---
name: <lowercase-with-hyphens, the same as the folder>
description: "<What it does, in one sentence.> Use when <the situations> (\"<the user's own words>\"), even when <the request the agent thinks it can handle alone>. Not for <the nearest tasks or skills>."
---

<!-- Always: the one line and Steps (or Rules). Every other section only when its note says so. A skill under
40 lines usually keeps just those two. Delete the notes and this comment. Every line is read each time the skill loads. -->

# <Title>

<One line: what the thing this skill produces is for.>

## Done when

<!-- Only when the agent may stop halfway. -->

- <A check the agent can make: a script exits 0, a file exists, every X has a Y.>

## Running the script

<!-- Only when there is a script. -->

`<tool>` below stands for `node <this skill's folder>/scripts/<tool>.mjs`. <What it prints; the exit codes that matter.>

## Which situation

<!-- Only when there is more than one path. -->

| Situation | What to do |
| --- | --- |
| <What the user says or what the agent sees> | <The section to follow> |

## Steps

<!-- Numbered when the order matters. When it does not, name the section Rules and list them. -->

1. **<Step.>** <The exact command where a mistake is costly; the goal where any way works.> Done when <only if it is not obvious>.

## When to stop and ask

<!-- Only when there is a decision the user must make, or one the agent gets badly wrong. -->

- <The decision.>

## Pitfalls

<!-- Only for something an agent really got wrong. -->

| Situation | What to do |
| --- | --- |
| <What an agent got wrong in a real run> | <What to do instead, and why> |

## Output

<!-- Only when the reply or the files have a fixed shape. -->

<What the reply or the files look like.>
