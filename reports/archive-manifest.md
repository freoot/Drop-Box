# 项目归档清单

归档日期：2026-11-08  
归档位置：`projects/`  
本地归档：2479 个文件，约 102MB  
GitHub 跟踪：2224 个文件；差额是各项目自带忽略规则排除的 `temp/`、构建状态和本机运行文件

| 项目 | 原始位置 | 归档体积 | 说明 |
|---|---|---:|---|
| 萌三国 | `~/Documents/Codex/youxi/meng` | 34MB | 小程序、Cocos 工程、好汉游戏源码与文档；排除了游戏素材包和历史 Git |
| 电影项目-dianyin | `~/.codex/.chatgpt-projects/g-p-6ab9cc04ec3081919552de59c1293d42` | 45MB | 人物设定、导演镜头、旁白、关键帧和制作文档 |
| 武士-Pinngoo | `~/.codex/.chatgpt-projects/g-p-6ab9dc5ad9ec8191b0d0e8a3eca1d015` | 5.5MB | Pinngoo Studio、AgentPoints 源码和文档 |
| 小说与报告-2026-09-27 | `~/Documents/Codex/2026-09-27` | 704KB | 小说、剧本、分镜与分析报告 |
| Overlay-Studio | `~/Documents/ChatGPT/rea/overlay-studio` | 3.2MB | 编辑器源码和说明；排除了大型项目媒体与模型 |
| TTS-Studio | `~/Documents/Codex/TTS-Studio` | 1.6MB | 本地语音合成源码和配置样例 |
| Pixelle-Video | `~/Documents/Codex/Pixelle-Video` | 8.7MB | AI 短视频工程 |
| 公众号SOP监控 | `~/Documents/Codex/ops/wechat-sop-monitor` | 312KB | 公众号信号监控系统 |
| Muse桌面项目 | `~/Documents/Codex/2026-11-04/muse-desktop-valthra-shared-muse-inbox` | 2.7MB | Muse 项目文件与验收材料 |
| AI实时新闻自动化产线 | `~/自动化流程AI/ai-news-pipeline` | 2.6MB | AI 实时新闻 0-Token 自动化产线（SOP宪法、RSS信源、4个Python脚本、WorkBuddy洗菜技能、首轮41条简报、2套选题文案包与实证截图）；排除了交付视频 .mp4、空镜 .mp4、可再生配音 .mp3 与重复截图 |

## 统一排除项

- 历史与嵌套仓库：`.git/`
- 密钥和本机设置：`.env`、`.npmrc`、`.local/`、`.gstack/`、证书与私钥
- 依赖和缓存：`node_modules/`、`.venv/`、`.godot/`、`.cache/`、UV/Hugging Face 缓存、Cocos `library/`
- 生成产物：`dist/`、`build/`、`__pycache__/`
- 大体量中间产物：模型库、素材发布包、审片目录、OCR 目录、工作帧目录、交付视频
- 数据与日志：本地数据库、SQLite、日志
- 单文件大于 2MB 的素材

## 安全检查

- 未发现嵌套 `.git`
- 仅保留 `.env.example`，没有实际 `.env`
- 没有超过 10MB 的单文件
- 已移除归档副本中的一处硬编码 DashScope 密钥，改为只从环境变量读取
- 原始项目目录均未修改

## 增量归档记录（2026-12-06）

- **新增归档项目**：`projects/AI实时新闻自动化产线/`（38 个文件，约 2.6MB）
- **原始目录**：`~/自动化流程AI/ai-news-pipeline/`（保持原样未修改，4 支成片视频与配音均保留于原位置）
- **安全与体积校验**：0 嵌套 `.git`、0 `.env` 或密钥凭据、0 个超过 2MB 的单文件、0 个 `.mp4`/`.mp3` 交付音视频文件

## 增量归档记录（2026-12-09）

- **新增项目**：`projects/逆项工程/`（包含 `storytold/craft-anything` `v0.7.0` 完整源码与文档及项目启动/安装脚本；本地已安装官方签名公证的 macOS Universal `bin/craft-anything-cli` 与 `app/Craft Anything.app`）
- **上游来源**：`https://github.com/storytold/craft-anything`（tag `v0.7.0`, commit `147ae6fec8af767c5e90dc190794c2610431d52e`）
- **安全与体积校验**：0 嵌套 `.git`、0 `.env` 或密钥凭据、Git 跟踪单文件最大 < 1MB（大体积本地二进制 `bin/`、`app/` 及逆向运行工作目录 `workspaces/*` 已由 `.gitignore` 排除公开推送）

## 增量归档记录（2026-12-10）

- **新增净室自研应用**：`projects/逆项工程/free-canvas/`（FreeCanvas 自由无限画布桌面端源码，支持多标签画布、节点工作流 DAG、Ref2VA 多参考图生视频、剧本分镜拆解、画笔涂鸦标注、ComfyUI / OpenAI 兼容接口接入及 Windows NSIS/Portable `.exe` 打包）
- **协作测试单**：`inbox/grok-bot-freecanvas-test-plan.md`（供 Grok Bot 在 Windows 实机验收 `.exe` 安装包与 10 项核心功能）
- **安全与体积校验**：`node_modules/`、`dist/`、`release/`、`*.exe` 与 `*.app` 均已由 `free-canvas/.gitignore` 排除公开推送；Windows 安装产物仅保留于本机 `projects/逆项工程/free-canvas/release/`
