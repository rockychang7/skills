---
name: rein-grilling-me
description: "Grills the user with questions until every fuzzy point in a plan, design or idea is settled and agreed, and keeps the decisions in the plan. Use when the user asks to settle something by questions and answers (\"通过问答形式和我确认\", \"一个个讨论\", \"先和我确认方案\", \"拷问计划\"), whether starting from a vague idea or walking through an existing plan, design or research item by item. Not for a single quick question, finding out why something broke (a bug, an error), analyzing someone else's requirement document, writing a skill (rein-writing-skills), or when the user said to just get on with it (\"直接做完，中途别问我\") or nobody is there to answer."
license: MIT
metadata:
  author: rockychang7
  version: "0.2.1"
---

# Grilling

The questions press every fuzzy point until the user and you agree on it; the plan then says what was agreed, so
the work can follow it.

Reply in Chinese by default, in plain words someone outside the field could follow. When the user asks for another
language, use that one, the labels below included.

## Done when

- Every question that came up was settled by the user, or they said to leave it open.
- Each decision is in the plan, written when it was made.
- The user picked one of 定稿并现在开工 / 定稿先不开工 / 还要改, or said to start before the close ("直接开工吧");
  nothing was built before they said to start.

## Steps

1. **Look up the facts first.** Whatever the code, the files, the tools or the web can answer, find out yourself;
   ask only for decisions, and use what you found in the recommendation.
2. **Lay out the agenda**: the items to go through, in order. When it is more than a handful of rounds, split the
   subject into parts first and go through one part at a time.
3. **Ask item by item**, in [the round](#the-round) below. An answer can open new questions or change old ones; when
   it changes one already settled, ask that one again.
4. **Write each decision down as soon as it is made**, not at the end:
   - There is material to work from (a requirement analysis, a plan, a design): change it there, at its source (the
     data a page is built from, not the built page), and nowhere else: no separate decision document, even when the
     project has a place for them.
   - There is none, or only someone else's document (a requirement document from product): a decision document,
     placed where the project's rules put such documents. When the project has no rule, ask once where.
5. **Close** when nothing is left to decide or the user says to stop ("先这样"). Tidy the plan: add what to change
   and in what order, open items last. Tell the user where it is, how many items are settled, how many are open and
   what each is waiting on, and whether any of them blocks the start. Then ask the
   [closing question](#the-closing-question).

### The round

- **First a few plain lines**: what is being decided now and why, what you found, what you recommend. From the second
  round on, open with what the last round recorded, which parts of it you inferred rather than heard, and which item
  is next.
- **Then the option box** (`AskUserQuestion` in Claude Code): the recommended option first, marked "(推荐)". The box
  can hide your text, so each question carries one line of context and reads on its own.
- **Big items one at a time**; small ones that do not depend on each other can share a box, at most 4.
- **Numbers run on** through the whole conversation, across rounds and parts; a part is not a new interview.
- **One recommendation per question**, even for a value only the user knows (a price, a name, a date): say what it is
  based on. "C or A" leaves the question open.
- **Each option says what happens if it is chosen.** Two options that differ only in wording are one option; do not
  make up a difference to have a choice.
- **No option box** (Codex, or the user turned it down to talk): ask in text, in this shape, answered by number with
  同意, 不同意 or "改成……":

```
**Q7 · <标题>**：<问题；有选项时写成 A / B / C>

➡️ 推荐：<你的答案>，因为<一句理由>。按推荐来吗？
```

### The closing question

One box: 定稿并现在开工 / 定稿先不开工 / 还要改. The plan being final and starting now are separate answers: some
plans wait for another day.

## When to stop and ask

- Every decision belongs to the user, even one whose answer looks obvious. Put it in a round and wait.
- How something looks or feels cannot be settled by talking. Make a rough version to look at, then ask; that is part
  of deciding, not building.
- The user says to start ("直接开工吧") before the close: that counts. If an open item blocks the start, name it in
  one line and ask whether to settle it first; if none does, finish the plan and start.

## Pitfalls

| Situation | What to do |
| --- | --- |
| The user answers "不知道" | Leave it open with what would settle it. Do not pick for them |
| The last question is answered and the agent starts building | Close and ask the closing question. An answer is not the go-ahead |
| Starting the next part of a split subject at Q1 | Go on from the last number used in this conversation |
| The user asks what is being discussed at all | The plain lines before the box were missing or hidden: say in two sentences what is being decided and why, then ask again |

## Output

A decision document, one section per item, written as the items are settled:

```
# <题目>

<一两句：为什么讨论、从哪来。>

## <第 1 项>（定了）

<定了什么>。<为什么，用户的原话用「」引>。<改掉了以前的哪一条，有就写>

## <第 2 项>（还没定）

卡在：<……>。怎样能定：<……>

## 要改哪些

## 先后
```

The last two sections are added at the close. When the decisions go into existing material, follow that material's
own shape instead.
