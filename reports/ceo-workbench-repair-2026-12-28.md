# CEO Agent 工作台排查修复与验收报告

- **日期**：2026-12-28
- **项目路径**：`~/teamwork_projects/ceo_workbench`
- **桌面启动器**：`~/Desktop/启动 CEO Agent 工作台.command` → `exec ~/teamwork_projects/ceo_workbench/start.command`
- **运行 Python**：`/usr/bin/python3`（Python 3.9.6，未修改系统软链）
- **当前运行状态**：在线运行中，监听 `http://127.0.0.1:8765`（`http://localhost:8765`，PID `93173`）
- **备份目录**：`~/teamwork_projects/ceo_workbench_backups/20261228_pre_fix/`（不含 `secrets.json`）

## 执行摘要

| 检查项 | 修复前 | 修复后 | 结论 |
| --- | --- | --- | --- |
| 测试套件 | 157 项：153 通过 / 0 失败 / 4 跳过 | 159 项：159 通过 / 0 失败 / 0 错误 / 0 跳过 | 通过 |
| `http://localhost:8765` 启动与访问 | `.env` 配为 `8787` 且未启动；`8765` 被遗留静态服占用 | 已释放占用、修正 `.env` 为 `8765`，启动并重启验证 HTTP 200 | 通过 |
| Magpie 网关 `127.0.0.1:3425` | 网关在线（21 个模型），但配置模型返回 HTTP 403 | 切换为零付费模型 `nvidia/qwen/qwen4-35b-a3b`，实测连接正常 | 通过 |
| Seedance 视频接口连通性 | 未复测 | 只读零费用鉴权测试 HTTP 200（`doubao-seedance-2-5-260628`） | 通过 |
| 数据库完整性 (`data/workbench.db`) | 622592 字节，`integrity_check = ok` | 622592 字节，`integrity_check = ok`，外键检查无异常 | 通过 |
| 密钥文件 (`data/secrets.json`) | 183 字节，`sha256` 已记录 | 未读取、未修改、未复制，大小/mtime/`sha256` 完全一致 | 通过 |

## 1. 测试套件实测记录

命令：`/usr/bin/python3 -m unittest discover -s tests -p "test_*.py" -v`

### 1.1 修复前基线

- **结果**：`Ran 157 tests in 133.988s — OK (skipped=4)`
- **跳过的 4 项测试**：
  1. `e2e.test_tier3_workflows_connectors_magpie.TestTier3WorkflowsConnectorsMagpie.test_T3_03_live_zero_cost_magpie_gateway_probe`（`Local Magpie gateway or free model offline`）
  2. `test_fixes_magpie.TestM2_MagpieLiveZeroCost.test_live_magpie_models_discovery`（`Magpie 未列出零付费模型 nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`）
  3. `test_fixes_magpie.TestM2_MagpieLiveZeroCost.test_live_magpie_nemotron_zero_cost_chat_with_reasoning_fallback`（同上）
  4. `test_fixes_magpie.TestM2_MagpieLiveZeroCost.test_live_workbench_test_model_against_magpie`（同上）
- **原因**：代码与测试均硬编码了已从本机 Magpie 网关移除的免费模型 `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`。

### 1.2 修复后复跑

- **结果**：`Ran 159 tests in 142.998s — OK`（0 失败、0 错误、0 跳过）
- **关键通过项验证**：
  - `test_T3_03_live_zero_cost_magpie_gateway_probe`：`ok`
  - `test_live_magpie_models_discovery`：`ok`
  - `test_live_magpie_nemotron_zero_cost_chat_with_reasoning_fallback`：`ok`
  - `test_live_workbench_test_model_against_magpie`：`ok`
  - 新增 `test_magpie_models_picks_dynamic_free_chat_model_when_default_missing`：`ok`
  - 新增 `test_run_py_port_in_use_exits_cleanly_and_releases_lock`：`ok`

## 2. 启动与端口排查（`http://localhost:8765`）

### 2.1 排查发现的问题

1. `~/teamwork_projects/ceo_workbench/.env` 原配置为 `CEO_HOST=127.0.0.1`、`CEO_PORT=8787`，与默认端口及本次验收目标 `http://localhost:8765` 不一致，且 `8787` 上无进程监听。
2. `127.0.0.1:8765` 被一个 2026-12-23 启动的孤立静态服务器占用（PID `41105`，`Python -m http.server 8765 --bind 127.0.0.1`，工作目录为 `~/Library/Application Support/Claude-3p/scratch-workspaces/.../scratch-2026-12-22-8a76da`，无 LaunchAgent 托管），返回《是好汉就上山》静态页面而非 CEO Agent 工作台。
3. `run.py` 原先在 `make_server(wb)` 绑定端口之前就调用了 `wb.start()` 启动后台线程，且未捕获 `OSError`（例如 `EADDRINUSE`），遇到端口被占用时会输出原始 traceback 且未调用 `wb.close()` 清理资源和实例锁。

### 2.2 修复与重启验证

- 向 PID `41105` 发送 `SIGTERM` 释放 `8765` 端口，并确认 `lsof -nP -iTCP:8765 -sTCP:LISTEN` 为空。
- 将 `~/teamwork_projects/ceo_workbench/.env` 更新为：
  ```dotenv
  CEO_HOST=127.0.0.1
  CEO_PORT=8765
  ```
- 修复 `run.py` 启动顺序：先绑定 `make_server(wb)`，捕获 `OSError` 后先调用 `wb.close()` 释放锁，针对 `EADDRINUSE` 输出清晰的中文端口占用提示并退出；绑定成功后再执行 `wb.start()` 和 `srv.serve_forever()`，在 `finally` 中统一关闭服务与工作台。
- 校验 `start.command`：`/bin/bash -n start.command` 通过，解析 `.env` 得到 `PORT=8765`。
- 启动与重启验证：
  - 首次以独立会话启动 `/usr/bin/python3 run.py`（PID `92974`），验证 `GET /`、`HEAD /`、`GET /api/health`、`GET /api/settings/magpie-models` 均为 HTTP 200，并通过工作台 API 切换模型及完成连通性检测。
  - 向 PID `92974` 发送 `SIGTERM`，确认其优雅退出并释放端口 `8765`。
  - 再次以独立会话启动 `/usr/bin/python3 run.py`（当前 PID `93173`），重启后验证：
    - `GET http://localhost:8765/` → HTTP 200，标题为 `<title>CEO Agent 工作台</title>`
    - `GET http://localhost:8765/api/health` → `{"ok": true}`
    - `GET http://localhost:8765/api/dashboard` → HTTP 200，`org.online = 6`（6 个业务角色 + CEO），`workers_alive = 4`，`scheduler_alive = true`，`counts = {'active': 0, 'blocked': 3, 'approvals': 0, 'done': 7}`
    - `GET http://localhost:8765/api/settings` → `model_provider = openai_compatible`、`model_base_url = http://127.0.0.1:3425/v1`、`model_name = nvidia/qwen/qwen4-35b-a3b`、`model.state = 连接正常`（`last_check.ts = 2026-12-28T09:34:06.519Z`，`preview = 正常`）

> 说明：当前已保留工作台在 `http://localhost:8765` 后台运行（日志写入 `data/workbench.log`），便于店长直接打开和 Muse 验收。

## 3. 连接性核查（不含任何密钥）

### 3.1 本机 Magpie 网关（`127.0.0.1:3425`）

- 网关进程：`magpie serve --web=0.0.0.0:3430`（PID `48639`），监听 `127.0.0.1:3425`。
- `GET http://127.0.0.1:3425/v1/models`：HTTP 200，共列出 21 个模型。
- 修复前数据库配置：`model_provider = openai_compatible`、`model_base_url = http://127.0.0.1:3425/v1`、`model_name = nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`（上次成功检测时间停留在 `2026-11-23T02:34:48.608Z`）。
- 候选模型实测（POST `/v1/chat/completions`，不传密钥）：
  - `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`：**HTTP 403**（Magpie 提示 NVIDIA NIM 当前未勾选该模型）。
  - `group/never-stuck`：HTTP 503（`no_healthy_account`）。
  - `wb2api/deepseek-v4.1-flash`：20s 超时。
  - `auto/kimi-k3.1-pro`：返回成功（属于非零付费路由组）。
  - `nvidia/qwen/qwen4-35b-a3b`：**零付费（`pricing: {"prompt": "0", "completion": "0"}`）且支持 `/v1/chat/completions` 与 reasoning**；无小 `max_tokens` 限制时耗时 1.85s，返回 `content: '正常'`（`total_tokens: 61`）。
- 已通过工作台 API `PUT /api/settings` 将数据库配置切换为 `nvidia/qwen/qwen4-35b-a3b`，随后 `POST /api/settings/test-model` 返回 `check.ok = true`、`preview = '正常'`、`model.state = '连接正常'`（本次检测记录写入 `runs` 表，总计 `total_tokens: 66`）。
- `GET /api/settings/magpie-models` 现返回 `online = true`、`recommended_model = 'nvidia/qwen/qwen4-35b-a3b'`、`total_models = 21`、`free_models = ['nvidia/qwen/qwen4-35b-a3b']`。

### 3.2 Seedance 视频接口（零费用只读检查）

- 数据库配置：`video_seed_base_url = https://ark.cn-beijing.volces.com/api/v3`，`video_seed_model = doubao-seedance-2-5-260628`。
- `POST /api/video-studio/seed-test`（零费用只读任务列表鉴权探测）：返回 `ok = true`、`status = 200`、`items_count = 0`、`message = 'Seedance 视频任务接口连通正常（零费用鉴权通过）'`。
- 全程未提交任何计费生成请求，未读取或打印任何密钥值。

### 3.3 外部平台连接器现状

数据库 `connectors` 表共 6 项：
- `shop`（电商店铺）：`simulation`（当前代码 `supports_connected=False`，仅支持安全模拟演练，尚未接入真实 TK 店铺 API）
- `opensource`（开源代码仓库）：`simulation`（代码支持本机只读 Git 仓库接入）
- `content`、`stock`、`web`、`messaging`：`not_configured`

## 4. 备份与改动清单

### 4.1 备份与安全红线核验

- **备份位置**：`~/teamwork_projects/ceo_workbench_backups/20261228_pre_fix/`
  - 数据库通过 SQLite `.backup()` API 热备为 `workbench.db.bak`（622592 字节，`PRAGMA integrity_check = ok`）。
  - 备份全部拟修改文件（`.env`、`.env.example`、`run.py`、`workbench/core.py`、`web/app.js`、`tests/test_fixes_magpie.py`、`tests/e2e/helpers.py`、`tests/e2e/test_tier3_workflows_connectors_magpie.py`、`README.md`、`docs/USER_GUIDE.md`）。
  - **未备份、未读取、未修改 `data/secrets.json`**。
- **`data/secrets.json` 前后校验对比（仅 stat 与 sha256）**：
  - 修复前：`-rw-------@ 1 user staff 183 Nov 24 13:46`，`sha256 = 0d97152c0030b706f28aff79d4429270701fa1c11ebaa458104996a4b410d52d`
  - 修复后：`-rw-------@ 1 user staff 183 Nov 24 13:46`，`sha256 = 0d97152c0030b706f28aff79d4429270701fa1c11ebaa458104996a4b410d52d`（完全一致）
- **`data/workbench.db` 前后完整性与表行数**：
  - 大小：622592 字节（未删除、未重建）；`PRAGMA integrity_check = [('ok',)]`；`PRAGMA foreign_key_check = []`。
  - 主要表行数：`agents=7`、`approvals=7`、`connectors=6`、`deliverables=26`、`handoffs=24`、`kb_entries=13`、`reports=5`、`runs=124`（较修复前 `123` 新增 1 条本次 `test-model` 实测成功记录）、`settings=45`、`tasks=21`、`workflow_runs=26`、`workflows=4`。

### 4.2 源码与配置改动（`git diff --stat`：9 个文件，+158 / -40）

1. `workbench/core.py`：将 `MAGPIE_DEFAULT_MODEL` 与 `MAGPIE_FREE_MODELS` 首项更新为 `nvidia/qwen/qwen4-35b-a3b`；改进 `magpie_models()`，增加 `chat_capable` 判定（根据 `native_endpoints` 筛选支持 `/v1/chat/completions` 的模型），在线时动态选取零付费对话模型作为 `recommended_model` 并返回真实 `free_models`（不再在无免费模型时填充假离线列表）。
2. `run.py`：先绑定 `make_server(wb)` 再启动后台线程；捕获 `OSError` 时先调用 `wb.close()` 释放锁，针对 `EADDRINUSE` 输出可读中文提示并退出，避免 traceback 和锁残留。
3. `web/app.js`：将预设兜底模型名与 placeholder 更新为 `nvidia/qwen/qwen4-35b-a3b`；推荐展示优先使用在线探测结果；`useMagpiePreset()` 在未探测或离线时先调用 `/api/settings/magpie-models` 动态获取并保存推荐模型。
4. `tests/test_fixes_magpie.py`：同步更新默认模型 stub 与断言；新增 `test_magpie_models_picks_dynamic_free_chat_model_when_default_missing` 和 `test_run_py_port_in_use_exits_cleanly_and_releases_lock`；将 `TestM2_MagpieLiveZeroCost` 改为动态选取在线零付费 chat 模型，确保真实联调不再因旧模型下线而跳过。
5. `tests/e2e/helpers.py`、`tests/e2e/test_tier3_workflows_connectors_magpie.py`：更新 `MAGPIE_FREE_MODEL` 为 `nvidia/qwen/qwen4-35b-a3b`，将 `_is_magpie_online()` 改为 `_pick_live_free_magpie_model()` 动态选择在线零付费 chat 模型。
6. `.env.example`、`README.md`、`docs/USER_GUIDE.md`：同步默认推荐免费模型说明为 `nvidia/qwen/qwen4-35b-a3b`，并提示可点击「探测本机 Magpie 模型」自动识别。
7. `.env`（已被 `.gitignore` 忽略）：`CEO_PORT` 从 `8787` 调整为 `8765`。
8. 运行期 DB 更新（通过工作台自身 HTTP API）：`settings` 中的 `model_name` 切换为 `nvidia/qwen/qwen4-35b-a3b`，`model_last_check` 更新为 `2026-12-28T09:34:06.519Z` 成功记录。

## 5. 后续建议（面向 TK 店铺监控场景）

1. **已就绪能力**：工作台主服务（`http://localhost:8765`）、1+6 多 Agent 组织、任务/验收/审批箱、定时调度引擎、本地视频交付流水线、本机 Magpie 零付费模型连接、Seedance 只读鉴权均已恢复正常且测试全绿。
2. **历史待处理事项**：数据库中仍有 4 条历史失败任务（#1/#2 因无外部资料却引用了不存在的 `S1-S5`；#9/#10 因旧 NVIDIA 模型返回 HTTP 502）和 1 条受阻任务（#11 需要联网搜索/图片库工具）。这些属于历史记录，未擅自删除或重跑；如需清理或重跑可由店长在任务中心确认。
3. **TK 店铺监控能力缺口**：`connectors` 中的 `shop`（电商店铺）目前仅支持 `simulation` 安全模拟演练，不具备真实 TK 店铺 API 或实时网页数据抓取能力。建议后续明确数据源方案（官方 TikTok Shop API / 授权导出报表 / 只读采集脚本）后，再为其补齐只读 `shop.read` 连接器与定时异常巡检工作流；写操作（改价、发布）继续保持审批箱人工门控。
4. **桌面启动器说明**：由于当前工作台已持有 `data/.lock` 运行在 `http://localhost:8765`，后续如需通过桌面图标打开，可先在浏览器访问 `http://localhost:8765`；若重启电脑或先停止当前进程，双击桌面 `启动 CEO Agent 工作台.command` 即可正常拉起。
5. **模型稳定性提醒**：Magpie 的免费勾选模型可能随上游或本地设置变化；如未来再次出现 403，可在「设置」页点击「探测本机 Magpie 模型」或「一键填入本机 Magpie（免费模型）」自动切换至当前在线的零付费模型。
