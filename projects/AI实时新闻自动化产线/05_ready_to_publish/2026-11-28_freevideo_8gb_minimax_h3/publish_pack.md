# 发布文案包 — FreeVideo 8GB 显存本地跑 MiniMax H3（2026-11-28）

## 一、成品文件清单
- **抖音竖屏版（1080×1920）**：`2026-11-28_freevideo_8gb_minimax_h3_douyin_1080x1920.mp4`
- **YouTube 横屏版（1920×1080）**：`2026-11-28_freevideo_8gb_minimax_h3_youtube_1920x1080.mp4`
- **待点睛提示词（已压至 ≤300 字）**：`../../03_selected_scripts/2026-11-28_freevideo_8gb_minimax_h3/claude_hook_prompt.md`

## 二、抖音发布文案
- **推荐封面大字**：8G 显存本地跑 MiniMax H3！开源神器爆火
- **标题备选**：
  1. 只需 8G 显存！你的电脑就能本地跑 MiniMax H3 生视频了
  2. FreeVideo 冲上 GitHub 热门：Win/Mac 直接装，显卡避坑看这里
- **正文标签**：`#MiniMaxH3 #AI视频生成 #开源项目 #GitHub #本地部署 #科技快讯`
- **来源声明**：资讯核自 GitHub `FlashML-org/FreeVideo` 官方 README（画面右上角已附 `Source: GitHub @FlashML-org` 水印）

## 三、YouTube 发布文案
- **Title**：8GB 显存就能本地跑 MiniMax H3！GitHub 热门开源项目 FreeVideo 配置与显卡避坑指南
- **Description**：
  GitHub Trending 热门项目 `FlashML-org/FreeVideo`（5.2k Stars）基于 Video DeltaNet (VDN) 技术，将 MiniMax H3 视频生成模型的本地运行门槛降至最低推荐 8GB 显存 + 16GB 内存，并提供 Windows (.exe)、macOS (.dmg Apple Silicon 预览) 与 Linux (.AppImage) 一键安装包。

  时间轴：
  00:00 前 3 秒钩子：8GB 显存本地生视频
  00:05 GitHub 仓库主页实证
  00:14 核心配置参数大字卡
  00:25 官方 README 三端安装包说明
  00:37 VideoDeltaNet 原理主页
  00:48 支持与不支持显卡避坑表

  Sources:
  - GitHub: https://github.com/FlashML-org/FreeVideo
  - Video DeltaNet: https://openvdn.github.io/

## 四、X（Twitter）短推文
GitHub 热门项目 `FlashML-org/FreeVideo`（5.2k⭐）基于 Video DeltaNet，把 MiniMax H3 本地视频生成压到最低推荐 8GB VRAM + 16GB RAM，提供 Win/Mac/Linux 安装包（支持 RTX 30+ 及 Apple Silicon 预览，暂不支持 GTX 10/16、RTX 20 与 AMD/Intel）。Repo: https://github.com/FlashML-org/FreeVideo

## 五、SOP 六项终审自检表
- [x] **事实核查**：全部显存/内存/显卡限制核自 `FlashML-org/FreeVideo` 官方 README（8GB VRAM / 16GB RAM / RTX 30+ / Apple Silicon 预览 / 不支持 GTX 10/16/RTX 20/AMD/Intel），0 编造。
- [x] **人脸/声音红线**：0 任何真实名人/大博主 AI 换脸与声线克隆。
- [x] **动态引用红线**：无第三方动态原片搬运，仅使用 1 段 5 秒抽象 GPU 空镜（占整片约 8% < 10%）。
- [x] **画面配比红线**：官方 GitHub/VDN 截图（3 张）+ 数据大字卡（2 张）合计占比约 92%（远高于 75% 红线）。
- [x] **字幕与水印**：底部安全区白字黑边大字字幕 + 右上角 `Source: GitHub @FlashML-org` 水印清晰可辨。
- [ ] **配音升级可选**：当前由本地 macOS `Tingting` 0-Token 合成；如需真人感更强的声线，可替换 `voice.mp3` 后重跑 `build_video.py`。
