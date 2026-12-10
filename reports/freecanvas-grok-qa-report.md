# FreeCanvas macOS 端到端 QA 报告

- 时间：2026-12-10 14:07–14:09（Asia/Shanghai）
- 项目：`/Users/user/Obsidian/Drop-Box/projects/逆项工程/free-canvas`
- 版本：`freecanvas-studio@1.0.0`
- 主机：macOS 27.0.1（Build 26A434），`arm64`
- 运行时：Node `v24.22.1`，Electron `v45.7.0`
- 范围：单元测试、正式 smoke、隐藏窗口离屏 UI、Windows 包与相对资源路径。未在 Windows 上启动安装包。
- 隔离：离屏脚本把 `userData` 指到空目录 `/tmp/freecanvas-e2e-userdata`，避免读到本机已有画布。脚本没有加载 `electron/main.cjs`，因此没有注册正式 IPC。

## 单元测试与 smoke

`npm test` 退出码 0。

```text
Test Files  1 passed (1)
     Tests  7 passed (7)
  Duration  105ms
```

`npm run smoke` 退出码 0。Vite 8.4.2 构建 2243 个模块，140ms：

- `dist/index.html` 0.68 kB
- `dist/assets/index-B42wE6-J.css` 30.47 kB
- `dist/assets/index-erLza9Lm.js` 503.52 kB

构建有一条非失败警告：JS chunk 超过 500 kB。Electron smoke 最终输出：

```json
{"ok":true,"title":"FreeCanvas 自由无限画布工作台","nodeCount":7,"edgeCount":5,"errors":[]}
```

## 离屏 Electron UI

命令：`env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron /tmp/freecanvas-e2e-qa.cjs`  
窗口：`1460x920`、`show: false`，preload 为 `electron/preload.cjs`，`contextIsolation: true`，`nodeIntegration: false`，`sandbox: false`。加载 `dist/index.html`。进程退出码 0，汇总 `ok: true`。`render-process-gone` 次数为 0。渲染进程 console error 次数为 0。

| 检查 | 实测 |
|---|---|
| 默认页 | `[data-testid="freecanvas-ready"]`、`.react-flow` 均存在；`.react-flow__node` 7；`.react-flow__edge` 5；当前标签为「漫剧多参考图生视频 (Ref2VA)」；就绪耗时 282ms |
| Ref2VA 运行 | 点击「运行整条工作流」成功；2016ms 内出现 2 个 `<video>`，`src` 均为 `data:video/webm;codecs=vp9;base64,...`，两条 data URL 长度都是 285658 |
| 插画页铺节点 | 切到「AI 插画与中文海报生图」后节点 4、边 3；点击「一键铺开分镜节点」后节点变为 10（+6）。点击后 3ms 的边 DOM 仍是 3；工作流结束后边为 9 |
| 插画页出图 | 再次点击「运行整条工作流」；707ms 内出现 6 个 `src` 以 `data:image/png` 开头的 `<img>`（前缀 `data:image/png;base64,iVBORw0KGg`） |
| 算力设置 | 按钮文案为「算力设置 (本地沙盒)」；弹层打开，三个模式标题依次为「本地演示沙盒」「ComfyUI 推理后端」「OpenAI 兼容 API」；关闭后弹层消失 |
| 新建标签 | 点击 `title="新建画布标签"` 后 `.fc-tab` 从 3 变为 4。第四个标题实测为「画布 340」，对应 `画布 ${Date.now().toString().slice(-3)}`，后缀会随时间变化 |

未打包加载时有 1 条渲染进程 warning，不是 error：Electron 提示 CSP 含 `unsafe-eval`（`Electron Security Warning (Insecure Content-Security-Policy)`），并写明应用打包后这条警告不再出现。`dist/index.html` 的 CSP 确实包含 `'unsafe-eval'`。

临时脚本的主进程 stderr 出现 `workspace:load` / `workspace:save`「No handler registered」。原因是该脚本只创建了窗口，没有执行 `electron/main.cjs` 里的 `registerIpcHandlers()`。正式 `npm run smoke` 走主进程，`errors` 为空。这不记为应用缺陷。脚本自身使用了旧的 `console-message` 参数形式，Electron 另打印了一条该 API 将弃用的提示，来自测试脚本而不是应用代码。

## Windows 包与资源路径

本机 `file` 与 SHA-256：

| 文件 | 字节 | SHA-256 | `file` |
|---|---:|---|---|
| `release/FreeCanvas-Setup-1.0.0.exe` | 124,217,956（约 118.5 MiB） | `f894ed127cecf1a4334d3c07c20d64fdc14bd48a78f82ef122c4c70f764a4b0c` | PE32 GUI，Intel 80386，Nullsoft Installer self-extracting archive |
| `release/FreeCanvas-Portable-1.0.0.exe` | 111,582,238（约 106.4 MiB） | `91ea6ab1180eea88dcdee0723e7d516cf2de4732d58b8750760d372c9bb6f26c` | PE32 GUI，Intel 80386，Nullsoft Installer self-extracting archive |
| `release/win-unpacked/FreeCanvas.exe` | 250,777,088（约 239.2 MiB） | `92b7891307eeca8471ebef91248c8804e27635b4e1f9992cf30448e9d71b6f6b` | PE32+ GUI，x86-64 |
| `release/win-unpacked/resources/app.asar` | 35,824,240（约 34.2 MiB） | `35fc8d32520362b8af1affe70a414fca292e8994a57d704503afc6406ffc3f08` | data |

两个安装包的 SHA-256 与 `inbox/grok-bot-freecanvas-test-plan.md` 中记录一致。NSIS 安装器显示为 32 位 PE32 自解压存根，解包后的 `FreeCanvas.exe` 为 x86-64，这是 NSIS 包的常见形态，不是本次新增的失败项。

`dist/index.html` 与 `app.asar` 内的 `dist/index.html` 都使用 `./assets/index-erLza9Lm.js` 和 `./assets/index-B42wE6-J.css`。两处 `./assets/` 各 2 次，根路径 `/assets/` 均为 0。

本机 `arm64` 上未找到 `prlctl`、`utmctl`、`vmrun`、`VBoxManage`、`qemu`、`qemu-system-x86_64`、`qemu-system-aarch64`、`wine`。因此这里不能双击 NSIS 安装向导，也不能验证 Windows「设置 → 应用」卸载与注册表清理。便携版同样是 Windows PE，本机不能启动。

## 结论

本次 macOS 检查全部通过：7 个单元测试、smoke（7 节点 / 5 边 / 0 错误）、隐藏窗口下的 Ref2VA `.webm`、分镜铺开（+6 节点）、6 张 `data:image/png`、算力三模式弹层，以及第 4 个标签。未发现阻断功能的缺陷。

非阻断项：未打包时的 CSP `unsafe-eval` 警告，以及 Vite 单 chunk 超过 500 kB。新建标签名只有时间戳末三位，可读性弱，但不影响计数。

Windows 交接仍需在真实 Windows 上完成：NSIS 向导（安装目录、桌面与开始菜单快捷方式）、便携版双击、文件保存/工程导入、配置重启持久化，以及系统卸载。核对安装包时使用上表 SHA-256。不要把 `*.exe`、`node_modules/`、`dist/`、`release/` 提交进公开仓库。
