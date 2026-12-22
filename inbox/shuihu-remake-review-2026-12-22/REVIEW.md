# 审核任务单：《是好汉就上山 · 替天行道》战棋重制版（请 Antigravity 审核）

- **待审代码位置（仓库内）**：`inbox/shuihu-remake-review-2026-12-22/game/`
- **截图目录**：`inbox/shuihu-remake-review-2026-12-22/screenshots/`
- **功能说明**：`inbox/shuihu-remake-review-2026-12-22/game/README.md`
- **请将审核报告写入**：`reports/shuihu-remake-review-antigravity.md`（新文件，不要改动 `game/` 内任何文件）

---

## 一、背景

- 原作《是好汉就上山》是本地一款 Q 版水浒战棋网页游戏（HTML/JS/CSS），原作目录保持不动。
- 本次用 gamedev 技能（router → game-loop / game-ui-ux / game-visuals / game-feel / web-game-playtest）从零重制为纯 HTML/CSS/JS 版本，无构建步骤、无外部依赖。
- 立绘、头像、背景、BGM 均由原作素材压缩而来（12 位好汉有 Q 版立绘与 7 帧动作表，其余好汉用 3D 头像）；规则引擎、战斗演出、界面、存档、自动战斗 AI 全部新写。
- 文件规模：约 160 个文件、约 8.2MB（素材约 7.8MB）；另附 13 张关键界面截图。

## 二、怎么运行

```bash
cd inbox/shuihu-remake-review-2026-12-22/game
python3 -m http.server 8765 --bind 127.0.0.1
# 浏览器打开 http://127.0.0.1:8765/
```

`game/tools/` 下是开发期脚本（非游戏运行所需）：

- `e2e.cjs`、`e2e-extra.cjs`、`e2e-campaign.cjs`、`shots-mobile.cjs`：Playwright + Chromium 实机试玩脚本（需本机有 `playwright`，或用环境变量 `PLAYWRIGHT_MODULE` 指定模块路径）。
- `build-data.mjs`、`prepare_assets.py`：从原作战棋数据 / 素材生成 `data/game-data.js` 与 `assets/` 的脚本。

## 三、请重点审核的内容

1. **规则正确性**（`js/battle.js`、`js/state.js`）
   - 8×4 棋盘、布阵仅限左侧三列、BFS 移动、曼哈顿射程、每回合移动一次 + 普攻/技能一次、撤回走位。
   - 职业克制（战士 → 射手 → 谋士 → 战士，×1.35 / ×0.78）、暴击 20% ×1.5。
   - 12 个被动（tactician、unyielding、ward、disruptor、vanguard、finisher、guard、marksman、skirmish、quickdraw、piercer、healer）、技能形状（single/line2/fan/xcross/cross5/column/row/line/six/ring8/square9/all）与效果（damage/cleave/pierce/stun/weaken/burn/guard/heal）。
   - 5 组羁绊合击的触发条件与伤害系数。
   - 4 个首领机制：高俅「督战令」、祝朝奉「阵盾减伤 + 闭门合围」、史文恭「标记毒箭」、方腊「山寨号令 + 江火连营」；是否按描述在正确时机（偶数回合 / 半血）触发、结算是否一致。
   - 状态（眩晕 / 虚弱 / 灼烧 / 压制 / 标记）的施加、衰减与清除时机。
   - 胜负判定、30 回合上限、撤退、结算奖励与首通奖励。
2. **边界与健壮性**
   - 连续点击 / 快速操作 / 自动战斗中切手动 / 结算前退出 / 刷新中断 / 反复开关战斗时的异步竞态（`busy`、`st`、`anim`、tween）。
   - 存档读写、版本字段、异常数据的容错（`js/state.js` 的 `Save`）。
   - 资源加载失败的兜底。
3. **代码质量与可维护性**
   - XSS 风险（玩家名、剧情文本是否被注入 `innerHTML`）、内存泄漏（`window.addEventListener` 是否累积）、重复代码、命名与注释。
4. **界面与体验**（`index.html`、`css/style.css`、`js/ui.js`）
   - 桌面 1280 以上、手机竖屏 390×844、横屏 844×390 的布局、可读性、触控尺寸。
   - 信息层级、对比度、操作反馈、引导是否清楚。
5. **数值与平衡**
   - 军令 / 粮草 / 铜钱 / 招募概率 / 升级花费曲线；6 章普通与精英难度梯度；是否存在明显过强或过弱的组合。

## 四、已做的验证（供参考，不代表不必重审）

- `e2e.cjs`：37 项断言全过、无控制台报错（新建存档 → 主城 → 征战 → 剧情 → 布阵 → 手动移动 / 撤回 / 普攻 / 名将技 / 结束回合 → 敌方 AI → 自动 ×3 胜利结算 → 奖励与首通好汉 → 名册升级 / 筛选 / 定向招募 → 单抽与十连 → 刷新读档一致 → 手机视口无横向溢出）。
- `e2e-extra.cjs`：帮助弹窗、粮草补军令、剧情推进、撤退、Lv.3 双技能按钮与觉醒技选目标。
- `e2e-campaign.cjs`：6 章普通 + 6 章精英用 Lv.10 暗金队自动战斗全部获胜；Lv.1 初始队打第六章失败，失败结算正常。
- 审核期间修复的问题：普攻调用未定义函数、点原位不能触发撤回、名册上阵队列未渲染、结算延迟期间离开战斗抛错。

## 五、已知差距（欢迎一并评估）

- 音频只验证了可加载、无 404，未做听感检查；BGM 为 35–42 秒循环片段。
- 手机竖屏战斗画面按 16:9 居中显示，上下留黑较多。
- 难度整体偏轻：初始队 Lv.2 自动战斗也能通过第二章普通。
- 108 将中 12 位有 Q 版立绘与动作表，其余用 3D 头像参战（与原作一致）。

## 六、报告格式建议

请逐项给出「通过 / 问题 / 建议」，问题须写明文件路径与行号、复现步骤、预期与实际结果，并按严重程度排序。不要修改 `game/` 目录下的文件；如需验证可复制到临时目录运行。

注意：本仓库为公开仓库，内容会被自动同步推送到 GitHub，请勿在报告中写入本机路径、账号或密钥信息。
