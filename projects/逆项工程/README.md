# 逆项工程

基于 [`storytold/craft-anything`](https://github.com/storytold/craft-anything)（版本 `v0.7.0`）搭建的本地逆向分析与洁净室重建项目。

## 目录结构

```text
projects/逆项工程/
├── craft                      # 项目本地统一入口脚本（CLI / GUI / 安装）
├── bin/craft-anything-cli     # 已安装的官方 macOS Universal 命令行工具（Git 忽略）
├── app/Craft Anything.app     # 已安装的官方 macOS Universal 桌面工作台（Git 忽略）
├── craft-anything/            # storytold/craft-anything v0.7.0 完整源码与文档（已移除 .git）
├── free-canvas/               # 净室自研 FreeCanvas 自由无限画布桌面应用与 Windows .exe 打包工程
├── scripts/install-macos.sh   # 可复现的官方 macOS 二进制下载、校验与安装脚本
└── workspaces/                # 后续逆向工程目标与分析结果工作目录（内容默认 Git 忽略）
```

## 快速开始

在项目目录 `/Users/user/Obsidian/Drop-Box/projects/逆项工程` 下运行：

- **检查环境、引擎与可用编码 Agent**：
  ```zsh
  ./craft doctor
  ```
- **查看内置全部 320 个分析/逆向工具**：
  ```zsh
  ./craft commands
  ```
- **启动桌面工作台（支持 Simple 简单模式与 Advanced 进阶反编译视图）**：
  ```zsh
  ./craft gui
  ```
- **以 MCP 服务方式提供工具给 AI Agent 调用**：
  ```zsh
  ./craft mcp
  ```
- **针对新目标启动逆向分析或复刻（输出到本机工作目录）**：
  - 净室模式（默认，仅基于外部可见界面、文本、布局与运行表现）：
    ```zsh
    ./craft rebuild <URL-or-path> "<需求描述>" --project-folder ./workspaces/<任务名>
    ```
  - 深度模式（仅限自己有权检查的软件，启用内置反汇编/伪 C/JS/Ghidra 等全部深度工具）：
    ```zsh
    ./craft --deep rebuild <URL-or-path> "<需求描述>" --project-folder ./workspaces/<任务名>
    ```
- **在新机器或需要重装二进制时重新拉取官方 macOS 包**：
  ```zsh
  ./craft install
  ```

## 公开仓库与协作安全说明

- `/Users/user/Obsidian/Drop-Box` 会由系统同步任务自动提交并推送到公开 GitHub 仓库 `https://github.com/freoot/Drop-Box`。
- 项目 `.gitignore` 已默认忽略 `bin/`、`app/`、`target/`、`workspaces/*`、`*.cany/`、`capture/`、`checks/` 及常见密钥文件（`.env`、`*.key`、`*.pem` 等），既避免超出 GitHub 50MB/100MB 单文件限制，也防止待分析目标或私密证据被误推送至公开仓库。
- 上游来源：`https://github.com/storytold/craft-anything`（Tag `v0.7.0`，Commit `147ae6fec8af767c5e90dc190794c2610431d52e`，许可证 `MIT OR Apache-2.0`）。
