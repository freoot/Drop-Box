# Grok Bot Windows 实机测试任务单：FreeCanvas 自由无限画布

- **项目源码位置（仓库内）**：`projects/逆项工程/free-canvas/`
- **目标版本**：`v1.0.0`
- **请将实机测试报告写入**：`reports/freecanvas-windows-test-report.md`

---

## 一、背景与验收目标

`FreeCanvas` 是从零净室自研的跨平台 AI 无限画布桌面应用（React + TypeScript + `@xyflow/react` + Electron），无登录、无充值、无会员限制，自带开箱即用的本地沙盒预览引擎，并支持连接本机/AutoDL **ComfyUI** 与自有 **OpenAI 兼容 API**。

已在 macOS 构建验证过的对应安装包（若用户通过 UU 远程传输过去，请先核对 SHA-256；也可直接在 Windows 源码目录现场编译产出）：

| 文件 | 大小 | SHA-256 |
|---|---:|---|
| `FreeCanvas-Setup-1.0.0.exe`（NSIS 安装程序） | 118 MB | `f894ed127cecf1a4334d3c07c20d64fdc14bd48a78f82ef122c4c70f764a4b0c` |
| `FreeCanvas-Portable-1.0.0.exe`（单文件便携版） | 106 MB | `91ea6ab1180eea88dcdee0723e7d516cf2de4732d58b8750760d372c9bb6f26c` |

### 在 Windows 本机重新构建 `.exe`（推荐方式）

如果 Windows 机器同步了 `Drop-Box` 源码，只需在 `projects/逆项工程/free-canvas` 执行：

```powershell
npm install
npm test
npm run smoke
npm run dist:win
```

构建产物会生成在 `projects/逆项工程/free-canvas/release/`。

---

## 二、Windows 实机 10 项测试清单

请逐项实测并记录每项的 **通过 / 失败 / 实测现象与截图路径（如有）**：

1. **NSIS 安装程序实测（`FreeCanvas-Setup-1.0.0.exe`）**
   - 双击安装，验证允许修改安装目录、勾选桌面快捷方式与开始菜单快捷方式；
   - 启动后确认直接进入工作台，无任何登录/充值/会员弹窗拦截。
2. **绿色便携版实测（`FreeCanvas-Portable-1.0.0.exe`）**
   - 免安装直接双击运行，确认界面完整渲染且无空白页/资源 404。
3. **默认模板一键端到端运行（`漫剧多参考图生视频 (Ref2VA)`）**
   - 打开第一个标签页，直接点击顶部 **「▶ 运行整条工作流」**；
   - 确认角色参考图、樱花古街图、提示词、音频流传入 `多参考图生视频 (Ref2VA)`，最终在 `成片输出画廊` 出现可正常播放的 `.webm` 视频。
4. **快捷建节点与自动连线**
   - 双击画布空白处能否弹出节点列表并新建节点；
   - 从任意节点右侧输出圆点拖出连线松手在空白处，能否弹出兼容下游节点列表并在选择后自动连线。
5. **编组 / 解组 / 撤销重做 / 自动排版**
   - 框选至少 2 个节点按 `Ctrl+G` 编组，拖动组框确认组内节点跟随整体移动；
   - 按 `Ctrl+Shift+G` 或点「解组」确认坐标不变还原；
   - 验证 `Ctrl+Z` / `Ctrl+Y` 与顶部「排版」按钮正常。
6. **拖入图片与画笔标注/蒙版**
   - 从 Windows 资源管理器拖一张本地 PNG/JPG 到画布，或截图后在画布按 `Ctrl+V` 粘贴；
   - 点击节点上的「画笔标注/蒙版」，涂鸦几笔后保存，确认节点预览图更新并能传入下游生图/生视频节点。
7. **剧本拆解分镜铺开**
   - 切换到「AI 插画与中文海报生图」标签页，点击剧本拆解节点的「一键铺开分镜节点」，确认自动生成多组 `提示词 -> AI 图像生成` 链路。
8. **算力设置与配置持久化**
   - 点右上角「算力设置」，切换 ComfyUI 地址点击「测试连接」（如有开启本机/远端 ComfyUI 可实际跑一次出图），或填入 OpenAI 兼容 API 配置；
   - 彻底关闭软件重启后，确认配置与画布改动已自动保留。
9. **本地导出媒体与工程文件**
   - 点击成片「保存到本地」导出 `.png` / `.webm` 到 Windows 下载目录并能用系统播放器打开；
   - 使用顶部导出/导入工程保存 `.freecanvas.json` 后导入验证。
10. **干净卸载**
    - 通过 Windows「设置 → 应用」或安装目录卸载程序运行 NSIS 卸载器，确认桌面快捷方式与安装文件清理干净。

---

## 三、交付物要求

完成以上检查后，请将测试结论（环境信息、10 项测试逐条结果、如发现任何 Windows 特有兼容性问题及建议修复点）写入仓库路径：

`reports/freecanvas-windows-test-report.md`

注意遵守 `AGENTS.md`：不要把任何 `.exe`、`node_modules/`、`dist/`、`release/` 或个人 API Key 提交到公开仓库。
