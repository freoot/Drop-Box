# 第二轮验收变更日志 · 是好汉就上山（替天行道）

对照 `NEXT-STEPS-ROUND2.md`：Batch 1（R2-01、R2-05~R2-08 六项小缺口）、Batch 2（R2-02~R2-04 数值与经济定标）、Batch 3（10 项审美与交互升级）。

## 验收结论速览

| 项目 | 结果 | 证据 |
|---|---|---|
| `node tools/e2e-round2.cjs` | **30 / 30 PASS** | 见下方「回归清单」逐项实测值 |
| `node tools/e2e.cjs` | 37 / 37 PASS，0 pageerror / 0 console error | 主流程回归 |
| `node tools/e2e-extra.cjs` | 全过（补给 30 粮→15 军令：铜钱/粮草/军令 `55/90` 用例通过） | 无异常 |
| `node tools/e2e-p0p1.cjs` | 16 / 16 PASS | 横屏画布 521×293 = 16:9；竖屏顶栏底 42、页头顶 50，无重叠 |
| `node tools/e2e-campaign.cjs MODE=both` | 6 章普通 + 6 章精英全部胜利，0 报错 | 暗金队 Lv.10 自动扫荡 |
| `node tools/shots-mobile.cjs` | ok，竖屏无横向溢出（390/390），0 报错 | 截图已刷新 |
| 数据/经济静态校验 | 全过（见 R2-02 / R2-03 / R2-04） | `e2e-round2` 内 Node 侧断言 |
| 公开仓库卫生 | 新增/修改文件无本机绝对路径、用户名、令牌或密钥（`tools/` 脚本内 Playwright 路径统一改为 `process.env.PLAYWRIGHT_MODULE \|\| 'playwright'`） | grep 检查 |

---

## Batch 1：布局 / 视觉缺陷与小缺口

### R2-01 主城顶栏掉到屏幕正中 + 竖屏热点裁切
- **改动文件**：`css/style.css`、`js/ui.js`
- **做法**：
  - `#screen-hub` 增加 `flex-direction: column`（其余界面 `.screen.active` 的 `display:flex` 默认横排导致顶栏被当作侧栏居中）；顶栏贴顶，背景图区域 `flex:1`。
  - 热点改为 `--hx` 变量 + `left: clamp(96px, var(--hx, 50%), calc(100% - 96px))`，窄屏自动水平内收，不越出视口。
  - 「聚义厅 · 征战」热点标 `primary`，牌匾略放大并加 2.6s 克制金光呼吸（`hub-pulse`）。
- **自测**：1440×900 顶栏 `top=10 / h=40`；390×844 `top=6 / h=36`（单行）；两档热点与顶栏碰撞数 `0`，3 个热点全部在视口内（竖屏 journey 67–261、recruit 7–181、roster 238–370）。

### R2-05 剧情兜底头像被永久隐藏
- **改动文件**：`js/ui.js`
- **做法**：删除 `onerror="this.remove()"` 内联写法，改为单一 `error` 监听：首次失败且该说话人有 3D 头像时写入 `im.dataset.fb='1'` 并切换到 `assets/heroes/<id>.webp`；只有兜底也失败才 `visibility:hidden`。
- **自测**：Playwright 拦截 `assets/q/songjiang.webp` 令其 abort 一次，推进到宋江台词：`src=assets/heroes/hero-001.webp`、`dataset.fb=1`、`visibility=visible`、`naturalWidth=224`。

### R2-06 选中 Boss / 非 Q 将黄色箭头埋进胸口
- **改动文件**：`js/battle.js`
- **做法**：`drawUnitOverlay` 中选中箭头锚点上移到名字/冠冕上方：`anchor = (isBoss || isSel) ? ((nameY ?? by - 6*rs) - (reusedBoss ? 14 : 16)*rs) : (by - 14*rs)`，`arrowY = anchor - sin(t/240)*5`。
- **自测**：第六章布阵选中方腊：`nameY=141.76`，`arrowY=125.04`（箭头在名字上方 16.7px），截图 `21-deploy-fangla-selected.jpg`。

### R2-07 手机竖屏标题页主副层次倒置
- **改动文件**：`css/style.css`
- **做法**：`≤760px` 下 `.title-inner` 改为 `flex-direction: column; justify-content: space-between`，大标题置顶（单行 `clamp(38px, 10.8vw, 78px)` + nowrap，修复「山」字孤行），开局卡片 `margin: auto auto 0` 落在中下拇指区；`.title-foot` 改浅暖高对比字 + 暗色渐变垫底。
- **自测**：390×844：标题 `top=75.9 / bottom=118.1`，卡片 `top=531.7 / bottom=784.3 ≤ 844`，标题单行；`foot` 颜色 `rgb(246, 231, 200)`。

### R2-08 六项小缺口
| 子项 | 改动文件 | 做法 / 自测 |
|---|---|---|
| Boss 情报补基础数值 | `js/battle.js` | 首领基础数值并入统一 `.ci-stats` 徽章行（生命 / 攻击 / 移动 / 射程），描述只留 `【机制名】机制说明`，避免与 Batch 3-6 重复。自测选中方腊：`生命1560/1560 攻击39 移动2 射程3` + `【山寨号令】…` |
| 30 回合判负回合数口径 | `js/battle.js` | `finish` 中 `st.stats.rounds = Math.min(st.round, MAX_ROUND)`，结算 `rounds: Math.min(st.round, MAX_ROUND)`。自测 `.round=30` 后自动战斗：`stats.rounds === 30` |
| 剧情 `Esc` 后清理焦点 | `js/ui.js` | `closeOverlay(true)` 时 `document.activeElement?.blur()` 再 `onDismiss`。自测 Esc 后 `activeElement=BODY`、不残留剧情框、不扣军令 |
| 酒肆满队抽卡文案 | `js/ui.js` | 抽卡结果记录每位 `joined`；结算尾部按 `allJoined` 输出「新好汉已加入上阵队列」或「新好汉已收入名册，可前往编队调整」 |
| 战败文案去重 & 变更日志修正 | `js/ui.js`、`CHANGELOG-ROUND1.md` | 战败副文案改为「升级好汉、调整站位或先挑战普通难度后再来。」；已完成 Round 1 的 B-15 总升级费用由 `2,730 / 3,080 / 3,870 / 4,950` 更正为 **`2,530 / 3,190 / 3,960 / 4,950`**（11 次升级：蓝 11×80+30×55、紫 11×110+36×55、红 11×150+42×55、暗金 11×200+50×55） |
| 移动端 Toast 防撞顶栏 | `css/style.css` | 竖屏单行顶栏底 42px，`#toasts` `top: calc(50px + safe-t)`。自测 `toastTop=50 ≥ topbarBottom=42` |

---

## Batch 2：经济与战斗数值定标

### R2-02 闭合粮草 ↔ 军令永动机
- **改动文件**：`js/state.js`、`data/game-data.js`、`tools/patch-data-round1.mjs`、`tools/build-data.mjs`、`tools/e2e.cjs`、`tools/e2e-extra.cjs`、`js/ui.js`（文档化）
- **数值**：
  - `REFILL_GRAIN=30, REFILL_TOKENS=15`（原 20→30），折算 1 粮 = 0.5 军令。
  - 单局粮草：普通 2 / 2 / 2 / 3 / 3 / 3，精英 ×2.6 四舍五入后 5 / 5 / 5 / 8 / 8 / 8（均落在 2~5、4~10 建议区）。
  - 单局折算军令：普通 1~1.5 < 2；精英 2.5~4 < 5（严格小于，无净赚）。
- **自测**：`e2e-round2` 输出 `ch1:2→1t/5→2.5t … ch6:3→1.5t/8→4t` 全过；`e2e-extra` 补给用例 `tokens=55, grain=90`；征战页文案「30 粮草可补 15 军令」。
- **脚本同步**：`patched` 二次运行幂等（`shapes 0 splash 0`），`build-data.mjs` 使用同一套 `CHAPTER_GRAIN` / `BOND_OVERRIDE` / `splashFor`。

### R2-03 羁绊倍率温和平滑，消除第 1 章 0 回合秒杀
- **改动文件**：`data/game-data.js`、`js/battle.js`、`tools/patch-data-round1.mjs`、`tools/build-data.mjs`
- **数值（代码与文案百分比逐一对应）**：
  | 羁绊 | 类型 | ratio | 文案 |
  |---|---|---|---|
  | 替天行道 | 敌方全体 | 0.15 | 全队攻击总和的 15% |
  | 忠义双雄 | 最前排一名 | 0.27 | 全队攻击总和的 27% |
  | 拳杖双绝 | 随机两名 | 0.30 | 每击 30% |
  | 神箭双璧 | 随机两名 | 0.30 | 每击 30% |
  | 巾帼并肩 | 敌方全体 | 0.16 | 全队攻击总和的 16% |
- **实现说明**：`忠义双雄` 目标由「最前列全部敌人」收束为「最前排一名」（同列取行号最小者）。初始五虎 Lv.1（总攻 249）对第 1 章（总血 725）：`替天行道 37×4=148` + `忠义双雄 67` = **215（29.7%）**，落在 22%~32% 目标区；巡粮哨长 176/280、刀盾手 153/190、弓手 93/130、谋士 88/125，全部存活，无 0 回合减员。
- **自测**：`e2e-round2` 实机开场 4 人存活、`dmg=215/725=29.7%`；同时验证开场羁绊横幅出现且带 2 个参与者头像。

### R2-04 为 50 个非 Q 群攻补齐 `splash` 衰减
- **改动文件**：`data/game-data.js`、`tools/patch-data-round1.mjs`、`tools/build-data.mjs`
- **数值**：`square9` 0.65（`burn` 灼烧型 0.60）共 44 个（27 + 17），`line` 0.72 共 8 个，合计 **50 个非 Q 群攻全部 splash < 1**，无残留满伤。
- **自测**：`e2e-round2` 静态遍历 108 将：`aoe=50 bad=`；脚本二次运行幂等。

---

## Batch 3：审美与交互升级（10 项）

1. **国风内联 SVG 图标**（`index.html`、`js/ui.js`、`css/style.css`）：`<body>` 顶部内联 `<symbol>`：`i-coin` 方孔铜钱、`i-grain` 麦穗、`i-token` 木令牌、`i-bell` 鸣钟、`i-mute` 静音、`i-gift` 礼盒；全界面 🪙🌾📜🔊🔇🎫🎁 替换为 `<svg class="ico"><use href="#i-…"/></svg>`，静音切换按钮同步更新。自测页面 DOM `svg.ico use` 存在、无残留 emoji。
2. **金按钮 `.rc-cost` 对比度**（`css/style.css`）：`.rcard .btn.gold .rc-cost` 改深褐字 `#3a230c` + 浅暖胶囊底 `rgba(255,248,220,.42)`。自测计算色 `rgb(58, 35, 12)`。
3. **亮背景副标题暗漆底衬 + tabular-nums**（`css/style.css`）：`.page-head` 加半透深漆渐变 + 边框 + 模糊；`.page-sub` 提亮到 `#ecdab8` + 文字阴影；`body` 全局 `font-variant-numeric: tabular-nums`。自测 journey `.page-sub = rgb(236, 218, 184)`、`tnum=tabular-nums`。
4. **Canvas `drawUnits` 双遍渲染**（`js/battle.js`）：Pass 1 `drawUnitBody`（阴影、脚环、光环、受击压缩、立绘），Pass 2 `drawUnitOverlay`（血条、护盾条、状态、冠冕、名字、选中三角）；未行动友军脚底蓝环呼吸脉冲（`rgba(130,210,255,·)` + 外圈金环），已行动友军转灰并 `globalAlpha×0.8`。
5. **Boss 紫冠暖化 + 卡片四角金回纹**（`js/battle.js`、`css/style.css`）：方腊 `BOSS_AURA` 由冷紫改为 `#a86ed6`，`drawCrown` 描边 `#f6dc9a`；`.title-card / .result-card / .story-box` 用 `::before` 8 段双色渐变画 10px 四角细金折角。
6. **命令栏 `.ci-desc` 结构化**（`js/battle.js`、`css/style.css`）：四维拆成 `.ci-stats` 徽章（生命 / 攻击 / 移动 / 射程），被动与首领机制留 `.ci-desc` 并 `-webkit-line-clamp: 2`，被动不再被截半句。
7. **2D/3D 色调融合**（`css/style.css`）：名册网格与十连揭示立绘加 `contrast(1.05) saturate(.92) sepia(.06)` + 暖宣纸径向暗角/内阴影；`.hc-team` 绿色「上阵」标签移到右上角（`top:23px`）不再压腿；`.roster-detail::after` 底部 sticky 渐隐遮罩。自测 filter 与 `tagTop=23px` 通过。
8. **手机横屏战斗舞台最大化（844×390）**（`css/style.css`、`js/battle.js`）：`#screen-battle.active` 改 CSS Grid：`.unit-strip` 102px 侧栏纵列、底部单行 `.cmdbar`、画布 443×249 → **528×297（占屏宽 52% → 62.6%，面积 +42%）**；布阵态 `tray-on` 单列，`.deploy-tray` `flex-wrap: nowrap; overflow-x: auto` 单行横滚，「布阵完成 · 开战」sticky 右侧常驻。说明：在 390px 高度内保持 16:9 与 ≥44px 触控按钮，70% 宽（约 591px）几何上不可达（需 332px 高，仅剩 58px 给上下两栏），当前为可达上限。
9. **竖屏单行顶栏 + 名册底部常驻操作条 + 触控热区**（`css/style.css`、`js/ui.js`）：
   - 顶栏 390px 单行：`gap:4px`、胶囊 `2px 6px`、隐藏 `.lbl`、用户胶囊收成 32px 圆头像、按钮 36px，整条高 36px。
   - 竖屏名册新增 `#rd-quickbar` 固定底栏（头像/名字/升级费用/上阵下阵/详情/招募），详情改底部抽屉（`sheet-open`，位于底栏上方 `bottom: 60px + safe-b`，`max-height:68vh`），网格视野翻倍。
   - `.ts-slot button` 与 `.bt-btn` 触控 ≥44×44px；自测抽屉内 5 个下阵按钮全部 ≥44，战斗顶栏 4 个按钮 `minH=44`、`btnRight=386.3 ≤ 390`、不重叠。
   - 竖屏战斗顶栏隐藏 `.bt-round`（回合信息移到上方简条），绝不出横向滚动/重叠。
10. **主城视觉权重 + 战斗微动效（加分项，已落地）**：
    - 主城「聚义厅 · 征战」primary 牌匾放大 + 金光呼吸（R2-01 同上）。
    - 开场羁绊 0.65s 卷轴合击横幅 `#bond-banner`（参与好汉圆形小头像 + 羁绊名 + 目标与百分比），`js/battle.js` `showBondBanner` + `css/style.css` `bond-in` 动画。
    - 受击非 raw 伤害加挤压缩放（`u.squash`，0.09/0.06 轴向，按 0.006/ms 衰减）；破盾额外 8 粒金色碎盾粒子 + `破盾 -N` 飘字（普通吸收仍显示 `护盾 -N`）。
    - 竖屏战斗上方 `.battle-summary` 单行简条：「敌 4 · 我 5 · 第 1 回合」。

---

## 回归清单（NEXT-STEPS-ROUND2 要求逐项）

| 要求 | 实测 |
|---|---|
| 全流程 0 pageerror、0 console error | `e2e-round2`、`e2e`、`e2e-p0p1`、`shots-mobile` 全部为 0（R2-05 用例故意 abort 一次 Q 版图，已单独豁免网络失败日志） |
| 主城 1440×900 顶栏高度 < 90px、与全部 `.hotspot` 零碰撞、牌匾按钮在视口内 | `h=40`，碰撞 0，3 热点均在视口 |
| 主城 390×844 同上 | `h=36`，碰撞 0，3 热点均在视口（recruit 7–181 等） |
| 经济：6 章普通/精英单局粮草折算军令严格 < 本关消耗 | 普通 1~1.5 < 2；精英 2.5~4 < 5，6/6 通过 |
| 数值：第 1 章开场双羁绊 < 40% 且无 0 回合减员 | 215 / 725 = 29.7%，4/4 存活 |
| 50 个非 Q 群攻 splash < 1 | 44×square9（0.65/0.60）+ 8×line（0.72）= 50，全部 < 1 |
| R2-05 兜底头像 `visibility !== 'hidden'` | `visible`，`dataset.fb=1`，`naturalWidth=224` |
| R2-06 选中 Boss 箭头 y 在 nameY 上方 | `arrowY=125.04 < nameY=141.76` |
| R2-08 第 30 回合判负 `rounds === 30` | `stats.rounds=30`，结算文案已更新 |

## 截图刷新说明（`screenshots/`）

- `02-hub.jpg`：桌面主城（顶栏贴顶、热点正常）。
- 新增 `19-mobile-title.jpg`（竖屏标题）、`20-mobile-hub-portrait.jpg`（竖屏主城单行顶栏）、`21-deploy-fangla-selected.jpg`（布阵选中方腊，箭头在名字上方 + Boss 情报徽章）、`22-mobile-roster-detail-sheet.jpg`（竖屏名册详情抽屉）、`23-mobile-portrait-deploy.jpg`（竖屏布阵 sticky 开战按钮）、`24-bonds-opening.jpg`（开场羁绊合击后的战场）。
- 刷新 `11-recruit-ten.jpg`（酒肆金按钮 `.rc-cost` 深褐字）、`13~16` 手机横屏战斗 / 横屏布阵 / 竖屏战斗 / 竖屏名册（底部常驻操作条）、`06 / 09 / 10 / 18` 等主流程截图。

## 已知说明 / 遗留

- 横屏画布占屏宽 62.6%（非 70%）：受 390px 高度与 16:9 比例物理约束，详见 Batch 3-8。
- 音频仅验证加载流程无 404，未做人工听感检查（同 Round 1）。
- 手机竖屏战斗按 16:9 居中，上下仍留深色空白；已加回合简条缓解单调。
