# Drop-Box 长期知识库（Knowledge）

> `[Knowledge / 长期知识]` — 仅做增量提炼（Append & Refine），单条规则不超过 2 句，写入前须经用户确认；严禁写入密钥、凭据、个人隐私或临时过程流水账。

## 1. 仓库定位与协作机制
- `Drop-Box` 是多个 AI 工具（Codex、Claude、Grok、Muse、WorkBuddy、Devin、OpenMausBot 等）共用的公开文件交换与项目归档库（本地 `/Users/user/Obsidian/Drop-Box`，远端 `https://github.com/freoot/Drop-Box`）。
- 本机定时同步任务负责提交本地改动、拉取远端更新并推送，协作者不得新建重复的自动同步循环。

## 2. 目录与注意力预算分工
- `KNOWLEDGE.md` 存长期稳定的规范与事实；`STATE.md` 存此时此刻的当前焦点快照（`<=150` 字）；历史复盘与状态清单放入 `reports/` 冷归档，按需显式读取。
- 跨 AI 共享文件放入 `inbox/`；项目归档以复制方式放入 `projects/<项目名>/`，保持原始项目目录不变。
- 多 Agent 共享技能统一收口在 `skills/`，索引见 `skills/README.md`。

## 3. 默认执行规范与偏好
- 对话回复与状态汇报默认遵守 `skills/caveman/SKILL.md`（正式文档、代码、注释、提交信息、PR、安全警告与不可逆确认保持正常完整书面语；用户说 `stop caveman` 或 `normal mode` 时退出）。
- 涉及网站、落地页、官网或前端 UI 设计、搭建、重构与审查时，默认执行 `skills/design-taste-frontend/SKILL.md`（本机完整工具包位于 `/Users/user/.agents/skills/design-taste-frontend`）。
- 记忆读写、冲突裁决与维护口令（「更新状态」「沉淀知识」「记忆体检」）默认执行 `skills/state-knowledge-memory/SKILL.md`。

## 4. 协作边界与公开安全红线
- 不删除、覆盖或移动其他 AI 尚未完成的工作，修改前先检查 Git 状态和相关文件；禁止强制推送、改写历史或清理用户原始项目。
- 严禁加入密码、API Key、访问令牌、Cookie、私钥、账号数据库、`.env`、`.local/`、`.gstack/`、依赖缓存或嵌套 `.git/`；单文件达 `50MB` 须先说明，达 `95MB` 不得推送到普通 Git。
- 记忆冲突严格按「当前对话最新指令 > `STATE.md` > `KNOWLEDGE.md`」裁决，发现旧记录过期须主动提示更新或清理。
