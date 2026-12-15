# dsh-usage-chart 本地改造：用量行显示项可选，默认只显示成本

2026-12-15。对象是 profile 里从 npm 安装的 `dsh-usage-chart@1.2.0`
（`C:\Users\11063\.dsh\profiles\desktop\node_modules\dsh-usage-chart`），不是另一个
`dsh-account-glance`。已改完并在线重载，当前界面生效。

## 用户怎么用

输入框下方那一行现在默认只有：`▌用量 ▸  成本 ≈¥4.746`（旁边的「2 轮 225 步…」是
另一个皮肤插件 dsh-claude-style 的统计，不属于本插件）。

- 点行首的 **用量 ▸** 打开原有的用量面板。
- 面板最上方新增一节 **「用量行显示项」**，7 个复选框：
  `成本`、`输入 tokens`、`输出 tokens`、`缓存命中率`、`模型`、`上下文压力条`、`余额`。
  勾选即改输入框下方那一行（不用关面板），面板本身的四块详细内容不受影响。
- 默认状态只有 `成本` 勾选；右上角 **「恢复默认（仅成本）」** 可一键回到默认。
- 选择保存在本浏览器 `localStorage` 的 `dsh-usage-chart:indicator-items`，
  刷新/重开都记得；坏数据回退为默认的 `["cost"]`。
- **「用量」按钮始终保留**（空会话 / 数据未就绪 / 7 项都取消勾选时也在），保证随时能
  重新打开面板改显示项；不会把自己锁在外面（UX 复查后把原「空会话隐藏整行」去掉了）。
- 每个已选中的项没有数据时不强行占位（例如未选成本就不显示成本；成本快照未就绪
  时只有「用量」按钮）。

## 改了哪些文件

安装位置（实际生效）与工作副本 `E:\software\DSH\plugins\dsh-usage-chart-custom`：

- `src/client/display.ts`（新增）：显示项类型/默认值/localStorage store/React hook。
  `INDICATOR_ITEMS = ['input','output','cache','cost','model','pressure','balance']`（与显示顺序一致），
  `DEFAULT_INDICATOR_ITEMS = ['cost']`。
- `src/client/UsageIndicator.tsx`：按选择过滤 `parts`、压力条、余额按钮；分隔符按
  实际仍是可见项动态给出；无选择时保留面板入口。
- `src/client/UsagePanel.tsx`：面板顶部新增显示项复选框 + 恢复默认按钮。
- `src/client/i18n.ts`：中英文文案（选项名、说明、重置按钮；「展开用量面板」标题加了
  “可勾选显示项”的提示；说明里注明同行其他插件的统计不受这里控制）。
- `lib/client.js` / `lib/client.js.map`：用 esbuild 0.28.2 按上游 build.mjs 的 client
  配置重新构建（`build-client.mjs` 只做这一半，并补回原产物的 `"use strict";` 行）；
  host 的 `lib/index.js` 未改，也没有新增/修改 host 路由。
- 未改 `package.json` / `cordis.patch.yml` / profile 配置；不需要安装新依赖，插件自身
  仍只 require `react` / `react/jsx-runtime`。
- 原始包备份：`E:\software\DSH\plugins\usage-chart-backup-1.2.0`（整个包）。
- 工作副本里的 `node_modules/`、`build.mjs`、`build-client.mjs`、`verify-display.mjs`
  只是开发用，不需要复制回 profile；生效的只有上面列出的 client 文件。

## 验证

- 在线验收（真实桌面窗口，CUA 截图/点击）：
  - 重载后默认行：`用量 ▸ 成本 ≈¥4.140`（没有输入/输出/缓存/模型/余额/压力条）。
  - 打开面板：顶部「用量行显示项」，仅「成本」勾选。
  - 勾「模型」→ 行变为 `成本 ≈¥4.299 v4.1-flash-1214`。
  - 再勾「输入 tokens」「余额」→ 行变为 `输入 58.2M 成本 ≈¥4.324 v4.1-flash-1214 余额 ¥15.41`
    （顺序仍按固定的 输入→输出→缓存→成本→模型→压力条→余额，分隔符没有多余）。
  - 点「恢复默认（仅成本）」→ 只剩「成本」勾选，行回到 `用量 ▸ 成本 ≈¥4.350`。
  - 最终构建（加了 use strict、避免标识符重名）再次重载后：`用量 ▸ 成本 ≈¥4.746`，
    UI 正常，截图 `final-cost-only.png`，裁切 `final-indicator-crop.png`。
  - UX 复查后的最后小改（按钮常驻、勾选顺序对齐显示顺序、面板说明补充）重载后，
    当前会话底部仍是 `用量 ▸ 成本 ≈¥2.423`，只显示成本。复查结论 SHIP。
  - 经验：测试中点了正文里 README 的链接打开预览分栏，已点标签的 × 关闭，窗口恢复原布局。
- 离线 `node verify-display.mjs`（用 esbuild 打一个 react stub 后直接测 display.ts）：
  默认 `["cost"]`、增删勾选、非法/重复值归一化、持久化、重载后读取、
  坏 JSON 回退默认，全部通过。
- 重建前后对比：仅新增 display 模块/i18n/UI 与 React import 别名顺延，没有业务逻辑改动。
- 注意：当前选中的是「默认仅成本」，已写进浏览器 localStorage（`["cost"]`）。

## 回滚

1. 在「插件」页关闭 `dsh-usage-chart`（或直接替换文件后重载）。
2. 用备份覆盖整个安装目录：
   ```powershell
   Copy-Item 'E:\software\DSH\plugins\usage-chart-backup-1.2.0\*' `
     'C:\Users\11063\.dsh\profiles\desktop\node_modules\dsh-usage-chart' -Recurse -Force
   ```
3. 重新启用/重载插件。若想同时清掉偏好：在页面开发者工具里删掉
   `localStorage['dsh-usage-chart:indicator-items']`（不改也不影响旧版，它不读这个键）。

## 注意

- 这是直接改在 `node_modules` 的本地补丁；以后通过插件页升级/重装 `dsh-usage-chart`
  会覆盖，可拿本目录的工作副本与 `build-client.mjs` 重打。
- 该插件原本没有测试目录随包发布；本次的验证是线上截图点选 + 上面的 display 纯函数脚本。

---

## 2026-12-15 第二轮：价目补全与显示设计

### 1. 内置价表补上 `deepseek-v4.1-flash` 系列

- `src/pricing/source.ts`：新增 `BUILTIN_PRICING['deepseek-v4.1-flash'] = FLASH_PRICING`。
  `matchPricingKey` 是前缀匹配，所以 `deepseek-v4.1-flash-1214`（当前常用）与
  `deepseek-v4.1-flash-1017` 都命中；此前 V4.1 的名字对不上 `deepseek-v4-flash`，落进
  「回退估算 / 未定价模型」。`BUILTIN_VERIFIED_AT` 从 2026-09-10 改为 2026-12-15。
- `lib/index.js` 用 `build-host.mjs` 按上游 esbuild 参数重建（这次 host 确实改了，之前
  「host 未改」的说法仅指第一轮）。构建结果与备份相比只有该 key 与核验日期两行。
- 效果：面板「来源」显示为官方内置价（不再是回退估算），底部指标 `成本 ¥…` 不再带 `≈`；
  价格数字仍是 flash 那一行，没有改动任何倍率。
- 验证：`matchPricingKey(Object.keys(BUILTIN_PRICING), 'deepseek-v4.1-flash-1214')` 返回
  `deepseek-v4.1-flash`；在线面板显示 `来源 官方刊例价 · 核验于 2026-12-15`。

### 2. 显示效果与设计

- `src/client/UsagePanel.tsx`：显示项复选框由内联样式改为 `.duc-display-options` /
   `.duc-display-chip` 胶囊；4 个一行自适应换行，选中项有主题强调色底与边框，未选项
  仍可读；保留原生 checkbox 的可访问语义与 `role="group"` / label。
- `src/client/UsageIndicator.tsx`：成本 `<span>` 加 `duc-cost` class，默认只显示成本时
  文字更重一些（即使估算也不再被 `.duc-est` 压暗）。
- `src/client/styles.ts`：新增 `.duc-cost`、`.duc-display-options`、`.duc-display-chip`
  及其 hover / checked / focus-visible 样式；`prefers-reduced-motion` 下禁用过渡。
- **顺手修了 HMR 后 CSS 不刷新**：`injectPluginCss()` 此前发现旧 `<style>` 就直接
  return，热重载后新样式不生效（这次实测遇到）。改成 `<style>` 内容不同则更新其
  `textContent`，再 reload 就不需整页刷新。该修复已重建进 `lib/client.js`。
- 同步文件：`src/client/{UsagePanel,UsageIndicator}.tsx`、`src/client/styles.ts`、
  `src/pricing/source.ts`、`lib/{client.js,client.js.map,index.js,index.js.map}`。
- 验证：在线重载后打开用量面板，显示项变成胶囊样式（仅“成本”选中）；底部指标
  `用量 ▾ 成本 ¥4.084`；桌面截图 `panel-display-options-zoom.png` 等。

### 3. 本地补丁的维护

- 新增 `apply-to-profile.ps1`：把本工作副本的生效文件（源码 + 两个
  bundle 及其 map）同步回 profile 的 `node_modules\dsh-usage-chart`；已运行验证。
  之后在「插件」页重载 `dsh-usage-chart`（或 `plugin_manager set_plugin`）即可。
- `build-client.mjs` / `build-host.mjs` 可分别用 esbuild 0.28.2 重建两端；
  `verify-display.mjs` 离线验证显示项偏好的存储/默认值。
- 原始包 `..\usage-chart-backup-1.2.0` 仍保留；需要回退时用整个目录覆盖。

---

## 2026-12-15 第三轮：用量面板重构（回应「太丑 / 无用信息太多 / 可读性不强」）

### 新的信息架构

打开面板默认是 **「概览」**，只回答三个问题：

| 概览里的卡片 | 默认显示什么 | 折叠在哪 |
| --- | --- | --- |
| 成本估算（主卡） | 大号金额 `≈¥12.719`（小号 ≈ + 30px 数字） | 「费用构成」：输入/缓存输入/输出分项 + 比例条 |
| 用量构成 | `输入 167M` · `输出 381K` · `缓存命中 99%` 三个指标 + 细构成条 | 不再单独显示「计费输入 / 上下文占用」第四格 |
| 上下文占用 | 占用率 + 进度条（摘要行） | 点开「上下文占用」才见系统/工具/消息构成、压缩记录、启发式说明 |
| 账户余额 | 大号余额 + 充足状态 | 「余额明细」：币种 / 充值 / 赠送 |

- 面板头部：标题「会话用量」+ 模型（v4.1-flash-1214）+ 高峰/空闲徽标（title 里是时段规则）。
- 顶部三个页签 **概览 / 逐轮 / 更多**（`role=tablist` + `aria-selected`）。
- **逐轮**：只保留模式切换（总量/构成/成本）、刷新、一行「每根柱代表一轮提问与回答」、
  图表卡片、图例和历史来源说明。原来的两段解释文字、整块 `duc-chart-explainer`
  取消（模式按钮的 title 仍解释）。**虚线＝本轮耗时**写进说明行。
- **更多**：`用量行显示项`（胶囊 + 恢复默认，说明缩成一句）和 `价格与汇率`（USD/CNY、
  刷新汇率、价格来源/核验日期）。长串刊例价、换算说明、缓存写入说明、来源解释
  全部折叠在「价格口径说明」中；默认完全不占首屏。
- 任何 `<details>` 都保留原生键盘可达性，summary 统一箭头 + focus-visible。

### 改动文件

- `src/client/UsagePanel.tsx`：388 行重排（结构/文案全部重写；原有数据派生、
  `usePricing`/`useDisplayCurrency`/`useIndicatorItems`、`useCurrentTier` 等语义不变）。
- `src/client/i18n.ts`：新增 `panelSections`、`tabOverview` / `tabRounds` / `tabMore`、
  `tokenUsage`、`costBreakdown`、`contextDetails`、`balanceDetails`、`priceSettings`、
  `priceDetails`；`indicatorDisplayNote` 缩成一句。
- `src/client/styles.ts`：追加 `.duc-panel-v2` 系列 CSS（约 270 行）：
  header、tabs、`.duc-card`、`.duc-hero`（30px 主数字 + 浅 accent 渐变）、
  `.duc-metrics`/`.duc-metric`、context 摘要进度条、disclosure、chart tab、
  settings row 等；保留旧 style 给仍复用的 `.duc-grid`、`.duc-context-bar`、
  `.duc-compaction-*`、`.duc-balance-breakdown` 等。
- `src/client/chart/RoundBars.tsx`：从 UX 复查反馈继续修的图表可读性：
  `PAD_TOP 18→28`，值标签先贴柱顶/耗时虚线上方；非当前轮标签做从右到左的宽度碰撞
  检测（估算 `字符数×7px`，保留 8px 间距），密集时隐藏会重叠的标签，仍可 hover/focus
  看 tooltip、aria-label 仍带该轮数值。只有 5 个 13px 字符的标签不再零间距粘连。
- `lib/client.js` / `lib/client.js.map`：重建；`apply-to-profile.ps1` 现在同步 11 个文件
  （新增 `src/client/chart/RoundBars.tsx`）。
- `README.md` / `README_ZH.md` 顶部各加一段本地改造说明（上游原文是旧面板的）。

### 验证（离线可复现）

- 新增 `debug-panel-preview.tsx` + `debug-panel-run.mjs`：
  用真实 `UsagePanel.tsx` + `styles.ts` + `react`/`react-dom` 通过 esbuild 打成预览页，
  Playwright 驱动本机 Edge 无头打开；`/dsh-usage-chart/pricing` 用 built lib 的
  `BUILTIN_PRICING` 生成快照；其它使用示例数据（示例余额、cost、5 轮图表）。
  运行：`node debug-panel-run.mjs`（退出码 0，无 pageerror/console error）。
  `preview-v2-overview.png` / `-panel.png` / `-overview-expanded.png` /
  `-overview-context.png` / `-rounds.png` / `-more.png` 即此次视觉结果。
- 实际 DSH 窗口：重载后通过 UI Automation 能看到 `会话用量详情` 对话框、3 个 TabItem
  （概览/逐轮/更多）及 321×503 的 bounds；DOM 文本与预览一致。**CUA 窗口截图在窗口
  被系统隐藏后恢复时一直返回旧帧**（UIA 能读到新 DOM，但 `getScreenshot`/GDI 截图
  都停留在旧画面），因此视觉验收以离线预览为准；没有把 CUA 旧帧当成 UI 失败或成功。
- 实际窗口的 CUA `窗口标题/尺寸` 操作后系统恢复为正常大小（1282×821），验收结束再最大化
  回 1920×1032；面板已关闭。
- `node verify-display.mjs` 仍通过（显示项偏好的 localStorage 逻辑未改）。
- 复审（ux-review）：**SHIP**；唯一 medium 是 322px 下逐轮图值标签碰撞，已按上面
  `RoundBars.tsx` 修复并重跑预览；截图 `preview-v2-rounds.png` 已更新（40.3M / 31.4M /
  43.2M 分开，虚线有文字说明）。另按它的 low–medium 提醒把「同行其他插件的统计不受
  这里控制」补回显示项说明。

### 取舍

- **没有改** `UsageIndicator` 的一行指标与默认仅成本（用户上一轮刚确认）。
- 第一次打开面板总是概览；页签选择不持久化（这是查看器状态，不是配置）。
- 详情折叠用原生 `<details>`，不引入额外状态；"更多"里的显示项选择仍自动保存并即时改行。
- 旧 CSS（`.duc-section` 等）保留未删，避免误删其他组件在用的样式；体积不是目标。
