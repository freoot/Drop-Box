# Antigravity / Gemini 工作区说明

在本目录工作时，必须先读取并遵守 `AGENTS.md` 中的多 AI 协作与公开仓库安全规则。

每次访问本库默认读取并执行 `skills/caveman/SKILL.md`（与 `AGENTS.md` 中的 Caveman 规则保持一致）；写入正式文档、代码、提交信息或安全确认时保持正常完整书面语，用户说 `stop caveman` 或 `normal mode` 时退出。

涉及网站、落地页、官网或前端 UI 设计、搭建、重构与审查时，默认读取并执行 `design-taste-frontend`（库内文档见 `skills/design-taste-frontend/SKILL.md`，本机完整技能包位于 `~/.gemini/config/skills/design-taste-frontend` / `~/.agents/skills/design-taste-frontend`）。

记忆与上下文管理默认遵循 `skills/state-knowledge-memory/SKILL.md`：严格区分长期知识 `KNOWLEDGE.md`（确认后增量沉淀）与动态状态 `STATE.md`（<=150 字覆写清理），并支持「更新状态」「沉淀知识」「记忆体检」口令。

做游戏或游戏开发相关任务（引擎代码、玩法、美术、UI、音频、关卡、AI、性能、原型、game jam、Steam/itch.io 发布、GDD 等）时，优先调用 gamedev 技能：先读取 `skills/router/SKILL.md`，再按它的路由读取 `skills/<技能名>/SKILL.md` 执行（本机主目录 `~/.agents/skills/<技能名>/`，索引见 `skills/README.md` 第 4 节）。For any game-development task, load the `router` skill first and follow the skill it points to.

共享文件在 `inbox/`，项目归档在 `projects/`，接入和归档报告在 `reports/`，共享技能在 `skills/`。
