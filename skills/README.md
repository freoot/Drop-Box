---
tags:
  - ai-skills
  - caveman
  - design-taste-frontend
  - taste-skill
  - state-knowledge-memory
  - gamedev
  - game-agent-skills
  - agent-rules
sources:
  - https://github.com/JuliusBrussee/caveman
  - https://github.com/Leonxlnx/taste-skill
  - https://github.com/gamedev-skills/awesome-gamedev-agent-skills
updated: 2026-12-22
---

# Drop-Box 共享技能库

本目录收录多 Agent 协作共享技能，所有访问 `Drop-Box`（本机或通过 GitHub）的 AI Agent 均应按根目录 [AGENTS.md](../AGENTS.md) 约定自动发现并执行对应技能。

## 1. Caveman（通用默认执行，v5.1.0）

- [[skills/caveman/SKILL|caveman]] — 默认模式：直击结论、去除寒暄套话，代码/路径/命令/数字/报错逐字保留（`/caveman`）
- [[skills/ultracave/SKILL|ultracave]] — 极致精简片段模式，每条事实只写一次（`/ultracave`）
- [[skills/megacave/SKILL|megacave]] — 文言文精简模式（`/megacave`）
- [[skills/caveman-help/SKILL|caveman-help]] — 技能与指令速查卡（`/caveman-help`）

> 退出压缩模式：直接对 Agent 说 `stop caveman` 或 `normal mode`。  
> 边界规则：写入代码、注释、提交信息、PR、文档（含本库笔记与报告）、安全警告与不可逆确认时，自动恢复正常完整书面语（Auto-Clarity / Boundaries）。

### Caveman 协作与工程技能

- [[skills/caveman-commit/SKILL|caveman-commit]] — 极简 Conventional Commits 提交信息
- [[skills/caveman-review/SKILL|caveman-review]] — 单行定位问题的代码审查
- [[skills/caveman-compress/SKILL|caveman-compress]] — 压缩 `CLAUDE.md` / 记忆文件并保留备份
- [[skills/caveman-stats/SKILL|caveman-stats]] — 查看输出与缓存命中 token 统计
- [[skills/caveman-explore/SKILL|caveman-explore]] — 只读代码库定位探索
- [[skills/cavecrew/SKILL|cavecrew]] — 调查/构建/审查子代理协作规范
- [[skills/caveman-setup/SKILL|caveman-setup]] / [[skills/caveman-discover/SKILL|caveman-discover]] / [[skills/caveman-learn/SKILL|caveman-learn]] / [[skills/caveman-manage/SKILL|caveman-manage]] / [[skills/caveman-optimize/SKILL|caveman-optimize]] / [[skills/caveman-evidence-review/SKILL|caveman-evidence-review]] — Caveman 工作流发现与优化技能
- [[skills/investigate-first/SKILL|investigate-first]] / [[skills/lean-build/SKILL|lean-build]] / [[skills/safe-refactor/SKILL|safe-refactor]] / [[skills/surgical-patch/SKILL|surgical-patch]] / [[skills/migration/SKILL|migration]] / [[skills/verify-and-stop/SKILL|verify-and-stop]] — 通用工程工作流技能

## 2. Taste Skill（前端 / 网站设计默认执行，v2.5.1）

- [[skills/design-taste-frontend/SKILL|design-taste-frontend]] — 官网、落地页、SaaS/产品页与前端 UI 设计、搭建、重构及浏览器视觉一致性检查技能
- [[skills/design-taste-frontend/README|使用说明与本机路径]] — 含本机完整工具包路径（`/Users/user/.agents/skills/design-taste-frontend`）及 `references/` 索引说明

## 3. State-Knowledge Memory（记忆防污染与状态/知识分家，默认执行）

- [[skills/state-knowledge-memory/SKILL|state-knowledge-memory]] — 严格隔离长期知识（`KNOWLEDGE.md` / `长期事实/`）与动态状态（`STATE.md` / `当前状态/`），含三级冲突裁决与「更新状态 / 沉淀知识 / 记忆体检」口令
- [[skills/state-knowledge-memory/README|使用说明与目录映射]] — 含本机安装路径、跨工具软链接及项目/私人库目录映射
- [[skills/state-knowledge-memory/templates/SYSTEM-MEMORY-RULES|System Memory Rules 通用提示词模板]] — 可直接复制到 Claude Projects、ChatGPT Custom Instructions 或 Cursor 的系统规则全文

## 4. Game Dev Agent Skills（做游戏时优先调用，v 以仓库 CHANGELOG 为准）

- 来源：`https://github.com/gamedev-skills/awesome-gamedev-agent-skills`（Apache License 2.0，作者 Abhishek Barali 及贡献者；许可与声明见 `skills/gamedev-LICENSE`、`skills/gamedev-NOTICE`）
- 规模：82 个技能 + 1 个主路由 `router`，均为标准 `SKILL.md` 文件夹（可含 `references/`、`scripts/`、`assets/`），已扁平复制到本目录 `skills/<技能名>/SKILL.md`。
- 用法：凡做游戏或游戏开发相关任务（引擎代码、玩法、美术、UI、音频、关卡、AI、性能、原型、game jam、Steam/itch.io 发布、GDD 等），**先读 [[skills/router/SKILL|router]]**，按它路由到对应技能后再读 `skills/<技能名>/SKILL.md` 执行；未安装宿主技能时直接读文件即可。
- 本机主目录：`~/.agents/skills/<技能名>/`（完整副本），已软链接到 `~/.claude/skills/`、`~/.codex/skills/`、`~/.gemini/config/skills/`、`~/.gemini/antigravity/skills/`、`~/.gemini/antigravity-cli/skills/`、`~/.grok/skills/`、`~/.copilot/skills/`、`~/.config/devin/skills/`、`~/.workbuddy/skills/`、`~/.cursor/skills/`。
- 主路由参考：`skills/router/references/routing-table.md`（全量路由表）、`engine-detection.md`（引擎识别）、`custom-engines.md`（自定义引擎）。

### 4.1 引擎技能

- **Godot（16）**：`godot-gdscript`、`godot-csharp`、`godot-nodes-scenes`、`godot-signals-groups`、`godot-2d-movement`、`godot-tilemap`、`godot-physics`、`godot-ui-control`、`godot-animation`、`godot-shaders`、`godot-3d-essentials`、`godot-resources`、`godot-audio`、`godot-multiplayer`、`godot-export`、`godot-gdscript-headless-testing`
- **Unity（9）**：`unity-csharp-scripting`、`unity-input-system`、`unity-physics`、`unity-animation`、`unity-scriptableobjects`、`unity-tilemap-2d`、`unity-navmesh`、`unity-build-pipeline`、`unity-build-size`
- **Unreal（6）**：`unreal-blueprints`、`unreal-cpp-gameplay`、`unreal-enhanced-input`、`unreal-behavior-trees`、`unreal-niagara`、`unreal-packaging`
- **Web 引擎（7）**：`phaser-core`、`phaser-arcade-physics`、`pixijs-rendering`、`threejs-scene-setup`、`threejs-gltf-loading`、`threejs-materials-lighting`、`web-game-playtest`
- **Ebitengine（1）**：`ebitengine-game`
- **其他引擎（12）**：`bevy-ecs`、`defold-core`、`love2d-core`、`pygame-core`，以及 Roblox 专项 8 个（`roblox-luau`、`roblox-studio-workflow`、`roblox-ui`、`roblox-networking`、`roblox-characters`、`roblox-physics`、`roblox-datastores`、`roblox-simulator-economy`）

### 4.2 跨引擎专业（Disciplines，16）

`game-visuals`、`create-game-assets`、`game-feel`、`camera-systems`、`input-systems`、`physics-tuning`、`level-design`、`game-ui-ux`、`audio-design`、`shader-programming`、`game-ai`、`ai-behavior-trees-utility-ai`、`procedural-gen`、`dialogue-systems`、`save-systems`、`performance-optimization`

### 4.3 游戏类型（Genres，9）

`platformer`、`roguelike`、`rpg`、`fps-shooter`、`tower-defense`、`card-game`、`visual-novel`、`survival-crafting`、`puzzle`

### 4.4 工作流（Workflows，6）

`game-loop`（从一句话想法做到可玩并自主迭代打磨）、`prototype-fast`、`game-jam`、`game-docs`（GDD）、`steam-publish`、`itch-publish`

> 合计：16（Godot）+ 9（Unity）+ 6（Unreal）+ 7（Web）+ 1（Ebitengine）+ 12（其他引擎）+ 16（专业）+ 9（类型）+ 6（工作流）= 82 个技能，另有主路由 `router` 1 个。
