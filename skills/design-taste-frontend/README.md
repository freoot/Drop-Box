---
tags:
  - ai-skills
  - design-taste-frontend
  - taste-skill
  - frontend
source: https://github.com/Leonxlnx/taste-skill
version: 2.5.1
updated: 2026-12-11
---

# design-taste-frontend（Taste Skill 2.5.1）

来自 [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) 的防模板化前端与网站设计技能，规范详见 [[skills/design-taste-frontend/SKILL|SKILL.md]] 与 [[skills/design-taste-frontend/references/system|references/]]。

## 适用范围

- 触发场景：构建、设计、改版、重构或审查网站、官网、落地页（SaaS / AI / 开发者工具 / 游戏 / 产品 / 门店 / 服务），支持纯 HTML/CSS 以及 React、Next.js、Vue、Svelte、Astro、Tailwind 项目。
- 核心机制：按业务类型（`software`、`gaming`、`tech`、`product`、`service`、`place`）配对调色板与字体、单屏单节布局、真实照片与品牌 SVG 图标、浏览器渲染一致性检查与收尾 Gate。

## 运行环境与资产位置

- **本机完整技能包**（含完整 `assets/`、`scripts/`、`library/`，约 39 MB）：`/Users/user/.agents/skills/design-taste-frontend`
- **本机 Git 克隆源码**：`/Users/user/Applications/agent-tools/taste-skill`
- **云端上游仓库**：`https://github.com/Leonxlnx/taste-skill`
- **体积边界说明**：为保持公开 Obsidian Git 仓库轻量化，本库仅收录 `SKILL.md` 与 `references/` 纯文本规范文档，未复制 `assets/` 与 `scripts/` 媒体及脚本包；本机 Agent 执行时请直接调用本地完整技能路径。
- **浏览器检查依赖**：运行 `scripts/consistency.mjs` 需要 Node 22+ 与 Chrome / Edge / Chromium（未安装标准路径浏览器时需设置 `CHROME_PATH`；`ffmpeg` 为可选）。
