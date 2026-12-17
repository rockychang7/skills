# Skills

[English](./README.md) | 简体中文

个人的通用 Agent Skill 合集，主要是在各个项目里反复用到的流程类、工具类 skill。所有 skill 遵循 [Agent Skills](https://agentskills.io/specification) 规范，可以用 [skills](https://github.com/vercel-labs/skills) 命令行工具安装，并收录在 [skills.sh](https://www.skills.sh/)。

## 安装

```bash
# 安装全部 skill
npx skills add rockychang7/skills

# 只查看有哪些 skill，不安装
npx skills add rockychang7/skills --list

# 只安装某一个 skill
npx skills add rockychang7/skills --skill <skill-name>

# 更新已安装的 skill
npx skills update
```

## 现有 Skill

| Skill | 说明 |
| --- | --- |
| [rein-analyzing-requirements](./skills/rein-analyzing-requirements/SKILL.md) | 把产品需求文档变成一份对照代码检查过的底稿，再生成需求导读、后端安排、建表 SQL、上线清单、前端接口对接。需求变了，按每个读者上次收到的那版标出改动，并写好群通知。产出可选中文或英文。需要 Python 3.9 及以上（只用标准库） |
| [rein-grilling-me](./skills/rein-grilling-me/SKILL.md) | 拷问计划：把方案、设计或想法里模糊的地方一问一答问清楚，直到我们达成共识；定一条写一条，写进你手上的材料（方案、需求分析），没有材料就写一份决定文档，放哪照项目的规矩。先列出要过的几件，每问之前先说清在定什么、为什么；每题一个推荐答案（Claude Code 里用选项框，别处用编号文字）；最后问你定不定稿、现在开不开工，你说开工之前什么都不做。你说「通过问答形式和我确认」「一个个讨论」时自动用上，也可以输入 `/rein-grilling-me`；你说了「直接做完，中途别问我」、或者是在查 bug，就不用。不用装依赖 |
| [rein-managing-project-docs](./skills/rein-managing-project-docs/SKILL.md) | 让每个项目的文档都放在 `docs/` 下，起名都一样。项目自己的文档（`AGENTS.md`、`CLAUDE.md`、`docs/ARCHITECTURE.md`、`docs/CONVENTION.md`）固定名字和位置，需要时给出只有小节标题的骨架，并在 `AGENTS.md` 里维护"文档在哪"一小段，内容仍由你写。和 AI 一起干活产生的东西（方案、测试记录、一次性脚本和数据、页面草稿、说明页、决定记录、笔记，什么格式都行）放 `docs/process/`；提不提交由你按项目或按一组项目定，不提交的只在你这台电脑上被 git 忽略，再单向备份进私库。附带说明页、测试记录、调研三种 html 页面模板。会给 Claude Code 和 Codex 装一段简短的全局规则。需要 Node.js 18 及以上（不用装依赖） |
| [rein-routing-projects](./skills/rein-routing-projects/SKILL.md) | 建一个「路由仓库」：所有项目都从这一个地方进。你说要做什么，它生成的规则（一份普通的 `AGENTS.md`，哪个编码工具都能读）让 AI 先弄清三件事：改哪个项目（看项目清单，每个项目一句说明，由 AI 起草、你来改）；是不是牵涉好几个项目（你点了好几个，或者改的是别的项目真在用的东西：公共包的接口、Skill、命令行工具）；每个项目改什么。然后去那个项目里改，怎么去由 AI 按自己的工具定；带着自己 Skill、钩子、MCP 的项目，要让这些配置生效。牵涉好几个项目时先出改动单、先试一个、一个一个改、失败就停。脚本和参考都拷进路由仓库，不装技能也能用：`route.mjs` 负责扫描、现查谁在用某个包或 Skill，Skill 升级后刷新规则，不碰你自己写的规矩。规则有中文和英文两份。只在你输入 `/rein-routing-projects` 时启动。需要 Node.js 18 及以上（不用装依赖） |
| [rein-writing-changelogs](./skills/rein-writing-changelogs/SKILL.md) | 发版时写这一版的更新说明，写给使用者看，写到项目已有的地方（`CHANGELOG.md`、带注释的 tag 正文，或项目 `AGENTS.md` 规定的地方），语言跟项目已有的说明走；第一次用时先问你一次。格式固定：不兼容改动（每条附怎么升级）、新增、调整、修复；依赖升级一律写；不贴提交记录、工单号、私有链接。`changelog.mjs check` 检查最新一版（或全部版本），`check --notes` 检查写在 tag 正文里的说明。只写说明、给你看就停：版本文件、提交、tag、推送和 Release 都归你。需要 Node.js 18 及以上（不用装依赖） |
| [rein-writing-skills](./skills/rein-writing-skills/SKILL.md) | 用你自己的材料（反复纠正的地方、重复的步骤、出过的错）写新技能或改旧技能，只写 AI 不说就会做错的东西。动笔前先给你看设计或改动前后的对比；改技能先要一次真实出错，不往里堆内容。`skill.mjs check` 免费检查结构和写法；`run`、`benchmark` 和 `triggers` 按 agentskills.io 的格式，在临时的 Claude Code 或 Codex 会话里测技能，和你自己的技能、设置隔开，跟不装技能或旧版对比。需要 Node.js 18 及以上（不用装依赖），测试需要 Claude Code 或 Codex |

## 目录结构

```text
.
├─ skills/                    # 所有对外发布的 skill 都放这里
│  └─ <skill-name>/
│     ├─ SKILL.md             # 必须：元信息 + 说明
│     ├─ references/          # 可选：参考文档、输出模板
│     ├─ scripts/             # 可选：可执行脚本
│     └─ assets/              # 可选：静态资源
├─ README.md
├─ README.zh-CN.md
└─ LICENSE
```

## 新增一个 Skill

1. 用 [rein-writing-skills](./skills/rein-writing-skills/SKILL.md) 这个 skill 来写；或者把它带的模板
   `skills/rein-writing-skills/assets/SKILL.template.md` 复制成 `skills/<skill-name>/SKILL.md`。
   - `name`：只能用小写字母、数字和单个横杠，最多 64 个字符，**必须和文件夹同名**。
   - `description`：写清楚做什么、什么时候用、不用于什么，最多 1024 个字符。
2. 检查一遍，报错的都要改掉：

   ```bash
   node skills/rein-writing-skills/scripts/skill.mjs check skills/<skill-name>
   ```

3. 在本地确认命令行工具能识别到它：

   ```bash
   npx skills add . --list
   ```

4. 在中英文两份 README 的"现有 Skill"表格里各加一行，然后提交并推送。

仓库在 GitHub 上公开后，只要有人通过 `npx skills add rockychang7/skills` 安装，skill 就会自动出现在 [skills.sh](https://www.skills.sh/) 上。

## 开源协议

[MIT](./LICENSE)
