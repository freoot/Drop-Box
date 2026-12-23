# 第一轮审核修复记录（CHANGELOG-ROUND1）

- 对应审核报告：`reports/shuihu-remake-review-antigravity.md`
- 对应修复指引：`inbox/shuihu-remake-review-2026-12-22/NEXT-STEPS-FOR-DEV.md`
- 同步位置：`inbox/shuihu-remake-review-2026-12-22/game/`、`screenshots/`
- 修复顺序：第一批（A-01~B-14）→ 第二批（C-01~C-12、D-01、D-02）→ 第三批（B-15~B-17、C-13），全部完成后统一回归。

## 一、改动文件总览

| 文件 | 主要改动 |
|---|---|
| `js/state.js` | 新增 `escHTML`、`heroImgAttr`、`toInt`、`cleanPlayerName`、数值常量（初始 700 铜钱、补 30 军令、品质升级/招募价、精英倍率 2.6、重复首通 60 等）；重写 `Save.load` 版本/类型/未知好汉/队伍清洗与 `dailyReset` |
| `js/battle.js` | 会话代次 `sessionId`、单一 `autoNext` 调度、`applyHit` 统一受击管线、`skillShapeOf` 形状兜底、`areaCells` 扇形/横排/九宫/八格修复、首领机制（方腊号令、史文恭标记、眩晕跳过、运筹帷幄、公孙胜虚弱、羁绊倍率、`ring8` 主倍率）、30 回合即时判负、第 3 章精英押运官、`BOSS_AURA`/金冠/名牌与血条锚点、AI 走位躲标、死代码清理、头像/立绘 `onerror` 兜底 |
| `js/ui.js` | 全量 `escHTML` 与 `heroImgAttr`；统一遮罩管理器 `openOverlay/closeOverlay`（结算不可 Esc、确认框 Esc 返回 false、剧情 Esc 取消且清理监听）；顶栏 `data-res-chip` 实时刷新；品质定价/补给/精英奖励/精英首通/重复首通展示；羁绊合击查看、被动与敌军情报、Q 版头像统一、文案修正；移除重复胜利音效与死代码 |
| `js/audio.js` | `inTimer` 竞态修复、静音时不调用 `audio.play()`、淡入淡出互斥 |
| `css/style.css` | 顶栏/页面头改文档流；`.battle-stage` 用容器查询严格 16:9；标题印章不再压底栏；剧情进度移入底栏；横屏保留状态与技能描述；触控热区 ≥40px；羁绊列表样式 |
| `index.html` | 移除 `user-scalable=no`，加入 `viewport-fit=cover` |
| `data/game-data.js` | 50 个非 Q 将的技能形状修正：`cleave` → `square9` 27 项、`burn` → `square9` 17 项、`pierce` → `line` 8 项（共 52 个技能条目）；升级费用按品质重定 |
| `tools/build-data.mjs` | 与数据补丁同源的 `shapeFor` 与 `LEVEL_COSTS`，保证重生成不回退 |
| `tools/patch-data-round1.mjs` | 新增：对 `data/game-data.js` 幂等补丁脚本 |
| `tools/e2e.cjs`、`tools/e2e-extra.cjs` | 断言适配新数值（700 初始铜钱、品质定向价、20 粮草补 30 军令） |
| `tools/e2e-p0p1.cjs` | 新增：第一轮 P0/P1 专项回归 16 项 |
| `README.md` | 数值、测试说明同步 |

---

## 二、逐项修复状态

### 第一批：P0 + P1

| 编号 | 级别 | 状态 | 说明 / 修改文件 | 自测 |
|---|---|---|---|---|
| A-01 | P0 | 已修 | 所有动态文本（玩家名、好汉名、称号、技能、章节等）经 `escHTML()`；`Save.load`/`start` 用 `cleanPlayerName` 剔除 `<>"'\`&` 与控制字符、截断 8 字；`js/state.js`、`js/ui.js`、`js/battle.js` | `e2e-p0p1`：标题输入 `<img onerror>` 被清洗为纯文本不执行；伪造脏存档 name/roster/team 清洗通过 |
| A-02 | P0 | 已修 | 新增遮罩管理器 `openOverlay(html, ctx)` / `closeOverlay(dismissed)`；结算弹窗 `dismissible:false`，Escape 无效且只能点按钮离开；`js/ui.js` | `e2e-p0p1`：结算页按 Esc 弹窗仍在，点击按钮正常返回地图 |
| B-01 | P1 | 已修 | `tools/build-data.mjs` 与 `tools/patch-data-round1.mjs` 为 50 个技能补齐形状；`js/battle.js` 增加 `skillShapeOf(e)` 运行期兜底（`cleave`/`burn`→`square9`，`pierce`→`line`）；`data/game-data.js` | 数据分布核对：`cleave|square9` 27、`burn|square9` 17、`pierce|line` 8，全部具备正确范围形状；`e2e` 技能用例通过 |
| B-02 | P1 | 已修 | 半血号令触发移入 `applyHit` 统一管线（`queueBossRally` + 动作收尾 `flushBossRally`），普攻/技能/灼烧/羁绊均可触发；倍率统一为文案 `12%` 攻击（`bossRally` 用 `calcDamage`/`applyHit`）；`js/battle.js` | `e2e-p0p1`：方腊被普攻打到 45% 血后 `_rallied=true` 且获得护盾 234 |
| B-03 | P1 | 已修 | `resolveMarks` 先判移动再判回合：位置变化即删除 `statuses.mark` 并移出队列；单位倒下丢弃标记；`aiAllyTurn` 识别自身标记并优先走位躲开；`js/battle.js` | `e2e-p0p1`：被标记者 AI 移动且标记清除 |
| B-04 | P1 | 已修 | `enemyAct` 眩晕时记录 `_stunnedTurn = st.round`；`bossSpecial` 跳过该回合被眩晕的首领；`js/battle.js` | `e2e-campaign` 12 场无报错；`e2e-extra` 通过 |
| B-05 | P1 | 已修 | `calcDamage` 检查全队存活友军是否含 `tactician`，整次技能施法全部目标结算完毕后再置 `st.tacticianUsed = true`；删除死代码；`js/battle.js` | `e2e` 吴用技能用例通过 |
| B-06 | P1 | 已修 | 技能状态读取兼容 `e.status` 与中文别名；范围/全场技能对全部命中目标挂状态；`js/battle.js` | `e2e-campaign` 第 6 章精英（公孙胜/方腊）通过 |
| B-07 | P1 | 已修 | 羁绊伤害去掉 `*0.5`，与文案倍率一致；`js/battle.js` | `e2e` 开场羁绊对敌军造成伤害（伤害翻倍后首章可击倒刀盾手，测试断言已同步） |
| B-08 | P1 | 已修 | `validSkillTargets` 过滤 `ring8` 命中 0 敌人的位置；手动空目标给出提示且不消耗次数；`ring8` 命中目标使用主倍率；AI 跳过 0 命中候选；`js/battle.js` | `e2e-extra`、`e2e` 技能用例通过 |
| B-09 | P1 | 已修 | `runEnemyPhase` 中 `st.round++` 后立即 `checkEnd()`，超过 30 回合当场判负；`js/battle.js` | `e2e-p0p1`：`round=30` 时敌方回合结束立即结算「败」 |
| B-10 | P1 | 已修 | `Battle` 增加递增 `sessionId`；`open()`/`dismiss()` 递增；所有 `await`/`sleep` 后校验 `stale(sid)`；`dismiss` 清空补间；`js/battle.js` | `e2e-p0p1`：敌方回合中切回主城无残留弹窗、0 报错 |
| B-11 | P1 | 已修 | 移除 `postAction`/`toggleAuto` 重复调度，保留单一串行 `autoNext` 循环与 `_autoRunning` 锁；`aiAllyTurn` 全程保持 busy 并在每个 await 后检查 `auto`/会话；`js/battle.js` | `e2e` 自动战斗与 `e2e-campaign` 12 场均正常结束 |
| B-12 | P1 | 已修 | 顶栏改用 `data-res-chip="coins/grain/tokens"`；`refreshResourceChips()` 更新全部匹配节点，名册升级/定向招募/酒肆招募后即时刷新；`js/ui.js` | `e2e-p0p1`：名册升级后顶栏铜钱即时由 1,000 → 350 |
| B-13 | P1 | 已修 | `.battle-stage-wrap` 设 `container-type: size`，`.battle-stage` 用 `width: min(100%, calc(100cqh * 16 / 9)); aspect-ratio: 16/9`；`css/style.css` | `e2e-p0p1`：844×390 实测 443×249.19，比例 1.7778；`shots-mobile` 通过 |
| B-14 | P1 | 已修 | 顶栏、页面头改为文档流；征战舞台 `flex:1`；名册/酒肆内边距按流式重排；竖屏/横屏均无重叠；`css/style.css`、`js/ui.js` | `e2e-p0p1`：390×844 与 844×390 顶栏底部均不压页面标题；`shots-mobile` 无横向溢出 |

### 第二批：P2 + P3

| 编号 | 级别 | 状态 | 说明 / 修改文件 | 自测 |
|---|---|---|---|---|
| C-01 | P2 | 已修 | `ward` 改为按 `a.hp - b.hp`（再比百分比）排序，并支持多 `ward` 依次生效；`js/battle.js` | `e2e-campaign` 全通过 |
| C-02 | P2 | 已修 | `applyRawDamage` 统一走 `applyHit`（`raw` 模式）：阵盾减伤、护盾全吸收不浮 0、`unyielding` 半血护盾、方腊号令触发、Boss 减攻/虚弱均生效；`js/battle.js` | `e2e-campaign`、`e2e-p0p1`（方腊号令）通过 |
| C-03 | P2 | 已修 | `fan` 改为目标+身后横向/纵向 3 格扇形；`line` 改为同横排贯穿（跨行仅命中目标）；`disruptor` AOE 对全部命中目标施加 `atkDown`；`js/battle.js` | `e2e-campaign` 12 场通过 |
| C-04 | P2 | 已修 | 友军眩晕保留至其下个回合开始再标记跳过并显示「眩晕中」，画布/底栏状态可见；`js/battle.js` | `e2e-campaign` 通过 |
| C-05 | P2 | 已修 | 首通已拥有奖励好汉折算 `+60` 铜钱计入结算展示；满队文案改为「已收入名册（上阵已满 5 人，请到名册调整编队）」；「新好汉入伙！战 战士」补空格；`js/ui.js`、`js/state.js` | `e2e` 首通奖励展示通过；截图 `09-result.jpg` |
| C-06 | P2 | 已修 | 剧情 `Escape` 走 `closeOverlay(true)` 取消返回、不扣军令；`closeOverlay` 统一执行 `cleanup` 注销剧情 keydown；`confirmModal` 按 Esc/点遮罩 `resolve(false)`；`js/ui.js` | `e2e-p0p1`：剧情 Esc 不扣军令；撤退确认 Esc 留在战斗 |
| C-07 | P2 | 已修 | `Save.load` 增加 `v` 版本号与 `migrate`、数值 `toInt` 钳制、未知 `heroId` 剔除、等级 1~12、队伍去重/≤5/空队自动补全；`go()` 与 30s 定时器触发 `dailyReset` 跨日刷新；`js/state.js`、`js/ui.js` | `e2e-p0p1` 脏存档清洗通过；`e2e` 刷新读档通过 |
| C-08 | P2 | 已修 | `setTrack` 清理 `fadeTimer` 与 `inTimer`；静音时只设 `src` 不 `play()`；`fadeIn`/`setMusicOn` 加 `play().catch`；`js/audio.js` | `e2e`、`e2e-extra` 无音频报错 |
| C-09 | P2 | 已修 | 剧情进度 `#story-progress` 与圆点移入 `.story-foot` 左侧，不再越界；`js/ui.js`、`css/style.css` | 截图 `04-story.jpg` 显示「1 / 13」 |
| C-10 | P2 | 已修 | `.title-seal` 去掉 `margin-top: 52vh`，改为底部对齐并留出 9vh 间距，不再压底栏；`css/style.css` | 截图 `01-title.jpg` |
| C-11 | P2 | 已修 | 血条/名字锚点按实际绘制高度 `drawH` 与是否 Q 版/首领重新计算；复用立绘的首领加金冠 `drawCrown`、脚底彩色光环 `BOSS_AURA` 与名牌区分；`js/battle.js` | 截图 `07-boss-fangla.jpg`、`18-boss-result.jpg` |
| C-12 | P2 | 已修（部分子项延期） | 横屏恢复 `.ucard .uc-status` 与 `.cmd-info .ci-desc`；修正提示与帮助文案；名册卡片统一用 `heroArt()`（Q 将用 Q 版立绘）；名册详情新增「羁绊合击」列表（激活态/进度）；布阵期可点敌军查看情报与首领机制；战斗命令栏显示我方被动与敌军属性；首领以金冠+光环+名牌区分。**延期**：未新增首领专属立绘（沿用原图 + 冠冕/光环区分）；Emoji 渲染依赖系统字体未单独处理 | 截图 `10-roster.jpg`、`06-battle-player.jpg`、`13-mobile-landscape-battle.jpg` |
| D-01 | P3 | 已修 | 技能 `dmgDealt` 只在 `applyHit` 单点累计；受击帧 `_hitUntil` 到期复位 0；`healFlash` 绿色径向闪光；`killUnit` 清空 `statuses`/受击/闪光；`pointToCell` 修正 `y === Y_BOT` 归属末行；`lastStripSig` 纳入 heroId/level/maxHp；删除 `hoverPreview/audioWanted/updateHpBarsOnly/guardHold/skillTeamMult/lightOnly` 等死代码；悬停寻路 BFS 结果缓存 `_pathKey/_path`；`js/battle.js` | `e2e-campaign` 12 场 0 报错；grep 确认死标识符无残留 |
| D-02 | P3 | 已修（部分子项延期） | `index.html` 移除 `user-scalable=no`；移动端图标按钮 40px、关闭钮 38px、下阵 `✕` 30px、筛选与主要按钮 min-height 36~40px；第 3 章节点重叠由文档流重排解决；命令栏去除孤立 `·`；移除 `ui.js` 重复的 `victory` 延时播放；DOM 头像 `heroImgAttr` 兜底 + 战斗内 canvas 立绘/头像 `onerror` 兜底。**延期**：Emoji 字体回退未单独引入字体资源 | `e2e`、`e2e-extra`、`e2e-p0p1`、`shots-mobile` 通过 |

### 第三批：数值平衡

| 编号 | 级别 | 状态 | 说明 / 修改文件 | 自测 |
|---|---|---|---|---|
| B-15 | P1 | 已修 | 升级费用按品质递增：蓝 80/级 +30、紫 110/级 +36、红 150/级 +42、暗金 200/级 +50（Lv.1→12 共 11 次升级，总价 2,530 / 3,190 / 3,960 / 4,950（蓝 11×80+30×55、紫 11×110+36×55、红 11×150+42×55、暗金 11×200+50×55），蓝紫明显低于红金）；`data/game-data.js`、`tools/build-data.mjs`、`tools/patch-data-round1.mjs` | `e2e` 升级扣费 200（宋江暗金 Lv.1→2）；`e2e-p0p1` 升级刷新通过 |
| B-16 | P1 | 已修 | 定向招募按品质定价：蓝 150 / 紫 350 / 红 800 / 暗金 1,600；初始铜钱 1,800 → 700；酒肆与名册文案同步；`js/state.js`、`js/ui.js` | `e2e`：武松（暗金）定向扣 1,600；新档铜钱 700 |
| B-17 | P1 | 已修 | 20 粮草补 30 军令（上限 100）不再回满；精英奖励倍率 1.65 → 2.6；新增精英首通奖励 = 该章基础铜钱 ×1.0；`js/state.js`、`js/ui.js` | `e2e-extra`：40 军令/120 粮草 → 70 军令/100 粮草；`e2e` 通关奖励到账通过 |
| C-13 | P2 | 已修（核心项） | 第 3 章新增精英押运官（`convoy`，760 血 / 38 攻 / 2 移 / 1 射程，紫色战士），第 3 章普通总血量 ≈1,983（原 995），介于第 2 章 1,780 与第 4 章 2,513 之间；`js/battle.js`。**延期**：未整体上调第 1–3 章其余敌军数值，也未改动初始五虎构成（避免与 B-16 初始铜钱下调叠加导致前期过难，留待第二轮数据复测后决定） | `e2e-campaign`：第 3 章普通 4 回合、精英 5 回合通关，0 报错 |

---

## 三、自测结果

环境：本地 `python3 -m http.server 8765`，Playwright Chromium 无头。全部测试 0 `pageerror`、0 `console error`。

| 脚本 | 结果 | 摘要 |
|---|---|---|
| `node tools/e2e.cjs` | 通过 | 37 项断言全过（新档 700 铜钱、剧情、布阵/互换、羁绊、手动战斗、技能、自动 ×3 通关、奖励 820 铜钱/138 粮草、首通鲁智深、升级、定向招募暗金 1,600、单抽/十连、刷新读档、移动端无溢出） |
| `node tools/e2e-extra.cjs` | 通过 | 帮助弹窗、补给军令 70/100、剧情覆盖层、撤退确认、Lv.3 双技能；仅 2 条音频资源 `requestfailed`（原仓库无 m4a，非脚本报错） |
| `node tools/e2e-campaign.cjs`（MODE=both，暗金队 Lv.10） | 通过 | 6 章 × 普通/精英共 12 场全部胜利，`errs: []` |
| `node tools/shots-mobile.cjs` | 通过 | 390×844 与 844×390 截图，`overflowPortrait {sw:390,cw:390}`，`errs: []` |
| `node tools/e2e-p0p1.cjs`（新增） | 通过 | 16/16：名号 XSS 清洗、脏存档清洗、剧情/确认框 Esc、结算 Esc 不软锁、敌方回合退场、名册升级顶栏铜钱刷新、30 回合判负、方腊普攻半血号令（护盾 234）、史文恭标记走位清除、横屏 16:9 比例 1.7778、横竖屏顶栏不压标题、全程 0 报错 |

## 四、截图更新（`screenshots/`）

桌面端：`01-title`、`02-hub`、`03-journey`、`04-story`、`05-deploy`、`06-battle-player`、`07-boss-fangla`、`08-after-skill`、`09-result`、`10-roster`（含羁绊合击栏）、`11-recruit-ten`、`18-boss-result`。
手机竖屏 390×844：`12-mobile-portrait-journey`、`15-mobile-portrait-battle`、`16-mobile-portrait-roster`、`17-mobile-portrait-journey-card`。
手机横屏 844×390：`13-mobile-landscape-battle`、`14-mobile-landscape-deploy`。

## 五、公开仓库安全边界

- 同步到 `game/` 的内容仅含 `index.html`、`css/`、`js/`、`data/`、`assets/`、`README.md`、`tools/`（脚本）。
- 已剔除 `.claude/`、`tools/evidence/` 截图原图与任何本机绝对路径；`tools/*.cjs` 中 Playwright 引入已清洗为 `process.env.PLAYWRIGHT_MODULE || 'playwright'`。
- 未包含密钥、账号信息或临时大文件（`game/` 约 8.3 MB，`screenshots/` 约 3.9 MB）。
