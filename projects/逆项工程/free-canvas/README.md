# FreeCanvas 自由无限画布工作台

本地优先、零登录/零会员限制的 AI 图像、视频与漫剧分镜无限画布桌面应用（React + TypeScript + `@xyflow/react` + Electron）。

## 核心能力

- **无限画布与多标签工作区**：自由拖拽、滚轮缩放、小地图导航、撤销/重做（`Ctrl+Z` / `Ctrl+Y`）、多标签切换与 `.freecanvas.json` 工程导入导出。
- **高效交互与编组**：
  - **空白处双击**快速新建节点；
  - **节点输出端口拖到空白处**自动弹出兼容下游节点并自动连线；
  - **右键菜单**支持运行单节点、向下游执行、复制、编组、自动排版与删除；
  - **框选编组**（`Ctrl+G` / `Cmd+G` 成组，`Ctrl+Shift+G` / `Cmd+Shift+G` 解组）；
  - **直接拖入本地图片/视频/音频文件**或 **`Ctrl+V` 剪贴板贴图**自动建节点。
- **AI 漫剧与视觉工作流节点**：
  - **提示词节点**（正/负向描述、快捷运镜标签、AI 润色）；
  - **剧本拆解分镜节点**（粘贴剧情自动拆解，一键在画布铺开多组 `提示词 -> 生图` 连续分镜）；
  - **参考图 / 音频 / 视频节点**（支持本地上传，参考图支持**画笔标注与局改涂鸦蒙版**）；
  - **AI 图像生成节点**（支持 `Anima 插画`、`MOSS 写实/文字`、`Flux/SDXL 通用`、`自定义 ComfyUI 工作流 JSON`）；
  - **多参考图生视频节点（Ref2VA）**（同时连入多张角色/场景参考图 + 运镜提示词 + 配音音频）；
  - **批量变体节点**、**自由便签卡片**、**成片输出与预览画廊**（大屏预览与一键保存到本地）。
- **三种算力模式（右上角「算力设置」随时切换）**：
  1. **本地演示沙盒**：零配置离线可用，即时渲染可视化分镜图与可播放 `.webm` 动效视频预览；
  2. **ComfyUI 推理后端**：直连本机 `http://127.0.0.1:8188` 或 AutoDL / 优云智算远端镜像（桌面主进程代理请求，免除 CORS 跨域问题，支持自定义 `Export (API Format)` JSON 与占位符注入）；
  3. **OpenAI 兼容 API**：填入任意自有 API Base URL 与 Key（仅保存在本机应用数据目录，不上传外部服务器）。

---

## 安装包与本地运行产物（已由 `.gitignore` 排除推送 GitHub）

构建完成后位于 `projects/逆项工程/free-canvas/release/`：

- **Windows 安装程序（NSIS，支持自选安装目录与桌面快捷方式）**：
  - `release/FreeCanvas-Setup-1.0.0.exe`
- **Windows 绿色便携版（免安装直接双击运行）**：
  - `release/FreeCanvas-Portable-1.0.0.exe`
- **macOS 本地应用**：
  - `release/mac-arm64/FreeCanvas.app`

---

## 开发与打包命令

在 `projects/逆项工程/free-canvas` 目录下运行（确保 Node.js >= 20）：

```sh
# 1. 安装依赖
npm install

# 2. 运行单元测试与启动冒烟校验
npm test
npm run smoke

# 3. 本地开发调试或直接启动桌面版
npm run dev
npm start

# 4. 打包 Windows x64 安装包 (.exe) 与绿色便携版 (.exe)
npm run dist:win

# 5. 打包 macOS 本地版本 (.app)
npm run dist:mac
```
