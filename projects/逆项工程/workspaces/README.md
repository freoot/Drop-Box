# 逆向任务工作区（workspaces）

用于存放后续具体的逆向工程分析任务与产物，建议按目标分别建目录，例如：

- `workspaces/<目标名称>/`

## 仓库安全说明

本目录所在的上级仓库 `/Users/user/Obsidian/Drop-Box` 会自动同步并推送到公开 GitHub 仓库 `freoot/Drop-Box`。

为避免把待分析的目标程序、抓取网页快照（`capture/`）、中间对比数据（`checks/`）或证据库（`*.cany/`）误推到公开仓库，`projects/逆项工程/.gitignore` 已默认忽略 `workspaces/*`（仅保留本说明文件与 `.gitkeep`）。
