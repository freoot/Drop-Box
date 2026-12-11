# state-knowledge-memory

AI 记忆库防“变蠢”技能包：通过严格隔离“长期知识（Knowledge）”与“动态状态（State）”，防止上下文污染、新旧事实冲突与核心规则权重稀释。

## 目录结构

```text
state-knowledge-memory/
├── SKILL.md                             # 核心记忆管理规范、冲突裁决与口令执行流程
├── README.md                            # 本说明文件
└── templates/
    ├── SYSTEM-MEMORY-RULES.md           # 可直接复制到 Claude/ChatGPT/Cursor 的系统规则模板
    ├── KNOWLEDGE.template.md            # 通用长期知识库空白模板（Append & Refine）
    └── STATE.template.md                # 通用动态状态板空白模板（Overwrite & Prune，<=150 字）
```

## 本机安装与跨工具发现路径

- 规范主目录：`~/.agents/skills/state-knowledge-memory`
- 跨工具软链接：
  - `~/.gemini/config/skills/state-knowledge-memory`
  - `~/.claude/skills/state-knowledge-memory`
  - `~/.codex/skills/state-knowledge-memory`
  - `~/.workbuddy/skills/state-knowledge-memory`
- 共享仓库副本：`Drop-Box/skills/state-knowledge-memory/`

## 目录映射与三大口令

| 场景 | Knowledge（增量沉淀） | State（覆写清理） | Cold Archive（按需检索） |
|---|---|---|---|
| 项目 / 共享库 | `KNOWLEDGE.md` | `STATE.md` | `reports/` 或 `archive/` |
| Obsidian 私人库 | `长期事实/` | `当前状态/` | `历史记录/`（`待整理/` 为临时缓冲） |

常用口令：
- **更新状态**：提炼当前进度、已定决策与 Next Action，输出 `<= 150` 字的覆写式快照。
- **沉淀知识**：过滤临时细节，提炼 `<= 2` 句的长期规则，按 `[建议写入 Knowledge]：{内容}` 确认后写入。
- **记忆体检**：检查上下文与记忆文件里的过时、冲突、流水账和冗余条目，给出清理合并清单。
