# AI 实时新闻自动化产线总控行动宪法（SOP）

> **定位**：本文件是 `ai-news-pipeline/` 自动化新闻生产流水线的最高行动准则。所有参与协作的 AI 工具与本地脚本均通过共享文件夹完成标准化接力，严禁跨权越界、严禁编造事实、严禁触碰版权与平台防封红线。

---

## 一、产线架构与共享目录接力契约

所有工位围绕本地共享目录 `ai-news-pipeline/` 进行接力协作，输入输出命名严格遵循以下规范：

```text
ai-news-pipeline/
├── SOP.md                     # 总控行动宪法（本文件）
├── sources.json               # 免费高质量 AI 新闻 RSS 信源清单（0-Token 源头）
├── news_history.md            # 7天防重台账（记录已抓取/已选题/已发布链接）
├── 01_raw_inbox/              # 原始抓取新闻 & Grok 热点侦察输出
│   ├── YYYY-MM-DD_raw.md      # fetch_rss.py 自动抓取汇总（按日归档）
│   └── YYYY-MM-DD_grok_{am|pm|eve}.md  # Grok Bot 早/中/晚 X 热点扫描
├── 02_washed_briefs/          # WorkBuddy 清洗去重后的结构化简报
│   └── YYYY-MM-DD_briefs.md   # 标准化直译简报（供主控大脑选题）
├── 03_selected_scripts/       # 选定选题的工作目录（按日+选题英文短名分目录）
│   └── YYYY-MM-DD_<topic_slug>/
│       ├── script_douyin.md   # 抖音口播稿 + 前3秒钩子 + 画面分镜表
│       ├── script_youtube.md  # YouTube 口播稿 / 标题 / 简介
│       ├── tweet_x.md         # X（Twitter）长/短推文文案
│       ├── voice.mp3          # 配音音频（支持 .mp3 / .wav / .m4a）
│       ├── captions.srt       # 时间轴字幕（支持 .srt / .ass）
│       └── 01_xxx.png / 02_xxx.mp4 ...  # 按播放顺序命名的画面素材
├── 04_media_assets/
│   ├── screenshots/           # 官网/GitHub/论文/推文实证截图原档
│   └── broll_library/         # Google Flow & Muse 生成的可复用科技空镜库
├── 05_ready_to_publish/       # FFmpeg 合成好的成品视频与发布文案包
│   └── YYYY-MM-DD_<topic_slug>/
│       ├── <topic_slug>_douyin_1080x1920.mp4
│       ├── <topic_slug>_youtube_1920x1080.mp4
│       └── publish_pack.md    # 终稿标题、标签、封面文案、来源声明
└── scripts/
    ├── fetch_rss.py           # 0-Token RSS 抓取脚本（仅 Python 标准库）
    └── build_video.py         # 0-Token FFmpeg 自动成片脚本
```

---

## 二、五大角色分工矩阵（严守边界）

| 角色 | 对应工具 / 载体 | 核心职责 | 严禁越界 / 配额限制 |
| :--- | :--- | :--- | :--- |
| **1. 主控大脑** | **反重力（Antigravity）** | 读取 `02_washed_briefs/` → 按「时效 / 热度 / 争议度」每天选出 **2~3 条** 最高价值选题 → 回溯原始链接做**事实核查** → 调度本地脚本合成视频 → **最终审片**（检查口误、错字、侵权风险与合规红线）。 | 严禁跳过事实核查直接放行二手传闻；严禁违规素材进入 `05_ready_to_publish/`。 |
| **2. 洗菜工** | **WorkBuddy** | 只负责把 `01_raw_inbox/` 的原始新闻与 Grok 热点进行**清洗、跨源去重、事实直译**，输出标准结构化简报进 `02_washed_briefs/`。 | **严禁编造任何数据或结论；严禁擅自改写或拟定爆款标题**（必须忠于原意直译）。 |
| **3. 内容厂** | **Muse + Google Flow** | 批量生成口播稿、X 推文、前 3 秒钩子与少量科技空镜；输出放入 `03_selected_scripts/<topic>/`。 | **每条 60 秒视频仅需 2~3 段 5 秒短片**，严禁滥用高成本视频生成；生成后的空镜**必须同时备份一份进 `04_media_assets/broll_library/`** 供后续复用。 |
| **4. 点睛润色** | **Claude（省额度模式）** | 只负责对主控大脑已拍板的 S 级选题，优化**最终爆款标题**与**前 3 秒开场钩子**。 | **每次投喂严格不超过 300 字**（只喂核心事实摘要+初稿标题钩子），严禁把整篇新闻或全文口播稿丢给 Claude。 |
| **5. 热点侦察** | **Grok Bot（普通 Pro）** | 监测 X（Twitter）实时 AI 舆论场与大博主首发动态，收集一手链接与争议点存入 `01_raw_inbox/`。 | **每天最多扫描 3 次 X 热点（早 / 中 / 晚各 1 次）**，单次输出附带原推文链接与发布时间。 |

### WorkBuddy 结构化简报标准模板（写入 `02_washed_briefs/YYYY-MM-DD_briefs.md`）

```markdown
### [简报编号] <客观直译标题，禁止情绪化爆款词>
- **发布时间**：YYYY-MM-DD HH:MM (UTC/CST)
- **原始信源**：<媒体/机构名> | <原始链接 URL>
- **核心事实（直译）**：
  1. 发生了什么（主体 + 动作 + 发布物/数据）
  2. 关键指标/版本/开源协议/价格变化（有则写，无则写“原文未披露”）
  3. 争议点或行业影响（仅限原文/原推明确提及的观点）
- **实证素材建议**：建议截取官网哪一页 / GitHub README / 原推文截图
```

---

## 三、版权与防封红线（一票否决，不可妥协）

任何一条成片只要触发以下任一红线，**直接一票否决打回重做**，不得进入 `05_ready_to_publish/` 发布：

1. **人脸与声音零克隆铁律**
   - **严禁**使用 AI 生成、换脸或声音克隆任何真实大博主、科技领袖、名人的脸部肖像与原声声线（无论用于正文还是开场钩子）。
2. **第三方引用最小化与强制水印铁律**
   - 引用大博主、外媒或官方视频内容，**优先使用静态截图**（推文卡片、官网公告页、Benchmark 数据图表、GitHub Release 截图）。
   - 若确需引用第三方动态视频片段：
     - **单段时长必须 ≤ 3~5 秒**；
     - **全部第三方动态片段总占比必须 < 10%**（例如 60 秒成片中合计不超过 6 秒）；
     - **强制在画面左上角叠加 `Source: @来源` 水印**（调用成片脚本时务必传入 `--watermark "Source: @来源" --watermark-pos top-left`）。
3. **75% 实证 + 25% 空镜画面配比铁律**
   - 整条视频画面时长配比强制遵守：**≥ 75% 实证截图 / 数据图表 / 核心大字卡** + **≤ 25% AI 视觉钩子与科技空镜**（`broll_library/` 复用空镜或 Google Flow 5 秒短片）。
   - 严禁整条视频全由无信息密度的 AI 炫酷空镜拼接。

---

## 四、每日标准接力流程（Step 0 → Step 6）

### Step 0：0-Token 自动抓取（每日早间 / 按需触发）
- 运行 `python3 scripts/fetch_rss.py`，读取 `sources.json` 中最近 24 小时 AI 动态，自动对照 `news_history.md` 剔除近 7 天已出现链接，生成 `01_raw_inbox/YYYY-MM-DD_raw.md`。

### Step 1：X 热点侦察（早 / 中 / 晚，每日最多 3 次）
- 使用 Grok Bot（普通 Pro）扫描 X 平台近数小时高热 AI 讨论、大佬官宣、争议事件，将结果归档至 `01_raw_inbox/YYYY-MM-DD_grok_{am|pm|eve}.md`。

### Step 2：清洗、去重与直译（WorkBuddy）
- 将 `01_raw_inbox/` 当日文件交由 WorkBuddy 清洗，合并同主题多源报道，剔除软文与无实证谣言，严格直译输出至 `02_washed_briefs/YYYY-MM-DD_briefs.md`。

### Step 3：选题决策与事实核查（主控大脑 · 反重力）
- 读取 `02_washed_briefs/YYYY-MM-DD_briefs.md`，按三维度评分每天选出 **2~3 条** 最高价值选题：
  - **时效性**（24 小时内首发 / 重大版本落地）
  - **热度**（社区讨论量 / HN / X 转发与 GitHub Star 增速）
  - **争议度**（颠覆共识 / 跑分打脸 / 开源闭源路线冲突 / 商业变局）
- **事实核查**：打开原始信源链接，核对关键数字、版本号、发布方原话与开源协议，确认无误后在 `03_selected_scripts/` 建立选题目录 `YYYY-MM-DD_<topic_slug>/`，并将实证截图保存至 `04_media_assets/screenshots/` 与选题目录。

### Step 4：内容量产与点睛润色（内容厂 + Claude）
- **Muse + Google Flow**：
  - 生成 60 秒左右口播稿、X 推文、初版前 3 秒钩子；
  - 优先复用 `04_media_assets/broll_library/` 中的科技空镜；仅在缺少匹配画面时生成 **2~3 段 5 秒短片**，并立即**备份一份到 `04_media_assets/broll_library/`**。
- **Claude 点睛润色（省额度）**：
  - 仅提取「1 句话核心事实 + 3 个备选标题 + 初版前 3 秒钩子」（**严格 ≤ 300 字**）发给 Claude，精修出最终 S 级标题与开场 3 秒钩子。

### Step 5：0-Token FFmpeg 自动成片（`build_video.py`）
- 确认选题目录 `03_selected_scripts/YYYY-MM-DD_<topic_slug>/` 内已备齐：
  - 配音音频（`.mp3` / `.wav` / `.m4a`）
  - 字幕文件（`.srt` / `.ass`）
  - 画面素材（实证截图 `.png/.jpg` + 少量 5 秒空镜 `.mp4`，确保实证占比 ≥ 75%）
- 运行 `python3 scripts/build_video.py`，自动在 `05_ready_to_publish/YYYY-MM-DD_<topic_slug>/` 输出：
  - 抖音竖屏版 `*_douyin_1080x1920.mp4`
  - YouTube 横屏版 `*_youtube_1920x1080.mp4`

### Step 6：最终审片与台账更新（主控大脑 · 反重力）
执行发布前 **6 项必查清单**：
- [ ] **事实与错字**：口播、字幕、封面、大字卡中的公司名/模型名/数字无错别字、无口误。
- [ ] **人脸/声音红线**：无任何 AI 伪造或克隆的名人/博主脸与声音。
- [ ] **动态引用红线**：若有第三方视频片段，单段 ≤ 3~5 秒、总占比 < 10%，且左上角已有 `Source: @来源` 水印。
- [ ] **画面配比红线**：实证截图/图表/大字卡占比 ≥ 75%，AI 空镜占比 ≤ 25%。
- [ ] **音画与字幕观感**：竖屏底部大字字幕不被抖音 UI 遮挡，右上角/左上角来源水印清晰，音画严格同步。
- [ ] **台账闭环**：在 `news_history.md` 中将对应选题链接状态更新为 `已发布`（或 `已放弃`），防止 7 天内重复选题。

---

## 五、本地脚本命令速查

> **环境注意**：本机当前已安装 `/usr/bin/python3`（无 `python` 命令别名）及 `/Users/user/.local/bin/ffmpeg`，请统一使用 `python3` 执行脚本。

### 1. 抓取近 24 小时 AI 新闻（0-Token）
```bash
cd /Users/user/自动化流程AI/ai-news-pipeline

# 默认抓取近 24 小时并自动去重写入 01_raw_inbox/ 与 news_history.md
python3 scripts/fetch_rss.py

# 抓取近 48 小时（例如周一补抓周末动态）
python3 scripts/fetch_rss.py --hours 48

# 试运行（只输出原始抓取文件，不写入 news_history.md）
python3 scripts/fetch_rss.py --no-update-history
```

### 2. FFmpeg 自动合成抖音竖屏 + YouTube 横屏成片（0-Token）
```bash
cd /Users/user/自动化流程AI/ai-news-pipeline

# 标准模式（默认：同时输出抖音 1080x1920 与 YouTube 1920x1080，水印位于右上角）
python3 scripts/build_video.py 03_selected_scripts/2026-11-28_demo_topic \
  --watermark "Source: @OpenAI"

# 含第三方动态片段引用合规模式（强制左上角叠加 Source 水印）
python3 scripts/build_video.py 03_selected_scripts/2026-11-28_demo_topic \
  --watermark "Source: @karpathy" \
  --watermark-pos top-left

# 仅输出抖音竖屏版，并自定义输出目录
python3 scripts/build_video.py 03_selected_scripts/2026-11-28_demo_topic \
  --format douyin \
  --watermark "Source: GitHub" \
  --output-dir 05_ready_to_publish/2026-11-28_demo_topic
```
