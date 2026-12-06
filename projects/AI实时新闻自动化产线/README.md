---
title: AI 实时新闻自动化产线（归档）
date: 2026-12-06
status: archived
source_path: ~/自动化流程AI/ai-news-pipeline
tags: [project, archive, ai-news, automation, ffmpeg, obsidian]
---

# AI 实时新闻自动化产线（归档副本）

> **原始工程路径**：`~/自动化流程AI/ai-news-pipeline`（原始目录及成品视频均完好保留未修改）  
> **归档日期**：2026-12-06  
> **安全合规**：本归档位于公开同步库 `Drop-Box`，已按 `AGENTS.md` 与 `reports/archive-manifest.md` 规范排除大体积视频/音频文件、重复截图副本及本地缓存，**0 密钥、0 凭据、单文件均 < 2MB**。

---

## 一、项目定位与 6-Agent 接力架构

本项目是一套围绕共享文件夹接力的 **0-Token 优先 AI 实时新闻生产流水线**，支持每日从免费公开 RSS 信源自动抓新闻、防重、清洗、选题核查、配音对齐、FFmpeg 自动合成抖音竖屏（1080×1920）与 YouTube 横屏（1920×1080）成片。

### 角色分工（详见 `[[SOP]]`）
| 角色 | 工具 / 载体 | 职责边界 |
| :--- | :--- | :--- |
| **主控大脑** | **反重力（Antigravity）** | 读取简报 → 每日选出 2~3 条高价值选题 → 原链接事实核查 → 调度脚本合成 → 合规终审 |
| **洗菜工** | **WorkBuddy**（配合 `skills/ai-news-wash/SKILL.md`） | 仅负责对原始资讯做去重、清洗与客观直译，严禁编造数据与写爆款标题 |
| **内容厂** | **Muse + Google Flow** | 产出完整口播、X 推文与少量 5 秒科技空镜（生成后备份进 `broll_library/` 复用） |
| **点睛润色** | **Claude（省额度）** | 单次投喂严格 ≤ 300 字，仅负责精修最终 S 级标题与前 3 秒钩子 |
| **热点侦察** | **Grok Bot（普通 Pro）** | 每日最多早/中/晚 3 次扫描 X 实时热点存入 `01_raw_inbox/` |
| **0-Token 引擎** | **本地 Python + FFmpeg** | `fetch_rss.py` 抓新闻防重 + `make_cards.py` 绘大字卡 + `tts_sync.py` 语音对齐 + `build_video.py` 成片 |

---

## 二、归档目录索引

- **总控行动宪法**：`[[SOP]]`
- **RSS 信源配置**：`sources.json`（含 18 个免 Key 公开源 + 2 个备用 Reddit 配置）
- **7 天防重台账**：`[[news_history]]`
- **配套洗菜技能**：`skills/ai-news-wash/SKILL.md`（源自 `~/.workbuddy/skills/ai-news-wash/SKILL.md`）
- **核心自动化脚本（`scripts/`）**：
  - `scripts/fetch_rss.py`：纯 Python 标准库 24h RSS/Atom 抓取与 7 天链接去重
  - `scripts/make_cards.py`：Pillow 1600×900 广播级实证数据大字卡生成器
  - `scripts/tts_sync.py`：macOS `say` 中文配音 + FFmpeg 切静默毫秒级字幕对齐
  - `scripts/build_video.py`：抖音 1080×1920 + YouTube 1920×1080 自动成片（含字幕、水印与 75%/25% 配比检查）
- **首轮跑通记录（2026-11-28）**：
  - 原始抓取：`[[01_raw_inbox/2026-11-28_raw]]`（18/18 信源成功，抓获 41 条近 24h 资讯）
  - 清洗简报：`[[02_washed_briefs/2026-11-28_briefs]]`（WorkBuddy 清洗直译 41 条）
  - 选题 1 脚本包：`03_selected_scripts/2026-11-28_openai_sues_apple/` & `[[05_ready_to_publish/2026-11-28_openai_sues_apple/publish_pack]]`
  - 选题 2 脚本包：`03_selected_scripts/2026-11-28_freevideo_8gb_minimax_h3/` & `[[05_ready_to_publish/2026-11-28_freevideo_8gb_minimax_h3/publish_pack]]`
  - 实证网页截图：`04_media_assets/screenshots/`（5 张原图，含 The Decoder 与 GitHub/OpenVDN 截图）

---

## 三、归档排除项与本地一键重建方法

为遵守 `Drop-Box` 公开仓库单文件 `< 2MB` 及不提交交付视频的规范，以下可再生或大体积文件**未放入本归档**（均完好保留在本地原目录 `~/自动化流程AI/ai-news-pipeline/`）：
- 4 支交付成品视频：`05_ready_to_publish/*/*.mp4`（11.6–14.5 MB/支）
- 2 段 5 秒抽象空镜：`04_media_assets/broll_library/broll_*.mp4`（2.5–2.9 MB/段）及其在 `03_selected_scripts/*/01_hook_broll.mp4` 的副本
- 2 份可再生 TTS 配音：`03_selected_scripts/*/voice.mp3`（1.3–1.4 MB/份）
- `03_selected_scripts/*/` 内与 `04_media_assets/screenshots/` 完全重复的实证截图副本

如需在任一台 macOS 重新由文稿一键复现配音、大字卡与全套成片：
```bash
cd ~/自动化流程AI/ai-news-pipeline
python3 scripts/make_cards.py
python3 scripts/tts_sync.py 03_selected_scripts/2026-11-28_openai_sues_apple/narration.txt \
  --out-audio 03_selected_scripts/2026-11-28_openai_sues_apple/voice.mp3 \
  --out-srt 03_selected_scripts/2026-11-28_openai_sues_apple/captions.srt
python3 scripts/build_video.py 03_selected_scripts/2026-11-28_openai_sues_apple --watermark "Source: The Decoder / FT"
```
