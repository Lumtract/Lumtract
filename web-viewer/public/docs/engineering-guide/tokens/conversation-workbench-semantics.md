# 对话工作台语义层（Link / Tag / Hashtag / Code / Highlight / Status）

> **定位**：为“长时间对话 + 证据查看”补的**语义角色层**（`--wb-*`），只负责“这个视觉角色是什么、该用什么 token”。
> **状态**：`candidate`（2026-12-22，Agent 起草，待人类签署；不修改 VISION / DNA / 默认主题 / `--brand`；不接入 Cellrix）。
> **单一事实源**：值在 `web-viewer/src/design/lumtact-tokens.css` 与 `tokens.ts` 的 `workbench` 导出；本文件是指南与审计记录，不替代测试。
> **既有覆盖优先**：状态机 / 标签四型 / hover 四档 / 44px 热区 / focus-visible / reduced-motion / 渐进披露见 [`feedback-and-states.md`](../interaction/feedback-and-states.md)；本层只补**视觉角色与 token**，不改 HTML/ARIA 与点击边界。
> **边界**：不改 Cellrix 布局；不照搬 DSH / 元宝 WebChat 的配色、字体、圆角与间距数值；不新增色相。

---

## 1. 来源、参考与冲突裁决

### 1.1 约束与来源

| 来源 | 用来支撑什么 | 证据等级 / 说明 |
| --- | --- | --- |
| `VISION.md` | 4R（Retrieve → Reuse → Revise → Retain）；目的→约束→冲突裁决→值；Agent 只有提议权 | 已签署 active |
| [`constraints.md`](../../constraints.md) `P-001` / `P-010` / `P-014` / `P-016` / `L-001` / `L-002` / `L-003` / `R-001` / `R-005` / `N-021` / `D-003` | 对比度、热区、层级单调、语义色相、状态互斥、焦点可见、子像素边界 | 按各条硬度执行；WCAG 2.1 AA 是 `[ENG]` 合规硬门，不冒充 `[PHYS]` 钻石 |
| [`ADR-0006`](../../adrs/ADR-0006-luminous-semantics-constraint.md)（`L-004`） | 辉光只表达瞬时状态，不表达持久重要度、不撑开格位 | 本层不使用持久 glow 表达“选中/重要”；highlight 用底色 tint，不是发光 |
| [`feedback-and-states.md`](../interaction/feedback-and-states.md) §IX-07 | 标签四型先问“它能被点吗”：静态 / 可切换 / 动作跳转 / 可移除 | 本层不改变四型；静态标签必须无 hover / 手型 / `tabindex` |
| `lumtact-tokens.css` / `tokens.ts` | 现有 base/surface、text-1/2/3、brand、success/warn/danger、row-state、radius/spacing/hit/motion | 复用与别名优先；不重命名现有 token |
| DSH `TurnProcessNodeView.module.css`（本机备份） | 过程行 33px、disclosure 24px、左侧 chevron、0.5px 底部内容线、100ms 状态过渡、`prefers-reduced-motion` 降级 | 只作 `[ENG]` 结构参照；其 `--dsw-alias-*` 配色不照搬 |
| `dsh-claude-style` 文档 / 变更记录 | 结构、安静行、状态机；约 <10% 可见 chrome 的 accent 面积观察 | `[ENG]` 平台惯例观察，不是 `[PHYS]` 钻石；数值预算未采纳（见 §5） |
| 元宝 WebChat（人类补充，2026-12-22） | 全高左栏、整块 composer、人话过程摘要 | 只作 `[ENG]` 结构参照；颜色/字体/圆角/间距未采样、未复制；缺口是缺少 Lumtact 下的测量 |
| Cellrix `cli/src/serve.rs` / `docs/PLAN-webui-theme.md` | 当前消费面与旧别名现状 | 只作迁移来源；**本轮不修改 Cellrix** |

### 1.2 冲突裁决（先裁决，再落值）

1. **语义 vs 审美**：同一颜色在对话中有多种意图时，不在旧别名上“调个色”解决，而是拆成角色（link / tag / status / focus / selection）；语义色相服从内容逻辑 [`L-002`](../../constraints.md)。
2. **对比度优先于品牌习惯**：文字 ≥ 4.5:1（WCAG AA `[ENG]` 硬门 + [`P-001`](../../constraints.md)）；focus ring ≥ 3:1 非文字对比。浅色 `--success-fill #4CAF50` 上白字仅 2.78:1，因此 `--wb-success-on-fill` 浅色改用深墨 `#1A1A1A`（6.26:1）；不修改原 `--success-fill`。
3. **状态互斥优先于多层 alpha**：`row-hover / row-active / row-selected` 只别名现有 `--row-hover` / `--row-sel`，不新增第二套 alpha；[`L-003`](../../constraints.md) / [`R-001`](../../constraints.md)。文本 `::selection` 与选中轮次分开 token。
4. **静态标签不得伪装成链接**：tag / hashtag 静态形态不借用 `link` 色与 hover；可点击类型才消费 `link-hover` / `focus-ring`，并保持四型语义与 44px 热区。
5. **不引入新色相**：新值只做中性灰明度或既有品牌/语义色相的 tint/shade；deep hashtag 用中性深块，不占品牌 accent。
6. **宽度不硬升全局 token**：`0.5px` 内容线 / `1px` 结构边与 [`D-003`](../../constraints.md)（分割线 ≥2px，或改用无色相亮度差）存在冲突；本轮只落**颜色角色** `--wb-border-hairline` / `--wb-border-structural`，宽度留在 feature-local 并列入待人类签署（§6）。不把冲突包装成已解决。

---

## 2. 语义角色清单

**测量口径**：WCAG 2.1 相对亮度公式，工具 `web-viewer/src/design/contrast.ts` 的 `contrastRatio()`；下表为实测值（保留两位小数），完整断言在 `web-viewer/src/design/__tests__/workbench-tokens.test.ts`。`浅/深` 顺序均为 light / dark；`on composer` 是最严表面（浅 #F2F2F2 / 深 #262626）。

```text
sRGB 线性化：c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ^ 2.4
相对亮度：L = 0.2126 R + 0.7152 G + 0.0722 B（R/G/B 为线性分量）
对比度：CR = (max(L1,L2) + 0.05) / (min(L1,L2) + 0.05)
```

> 文字角色门槛 ≥ 4.5:1（`[ENG: WCAG 2.1 AA]` + [`P-001`](../../constraints.md)）；focus ring 非文字门槛 ≥ 3:1；status/focus 不允许只靠颜色单通道（`P-021` / IX-05）。

### 2.1 表面、墨色、边界与状态底

| 角色 | 建议 token | light / dark 值 | 用于 | 明确不用于 | 对比度实测 | 来源 / 约束 / 裁决 |
| --- | --- | --- | --- | --- | --- | --- |
| canvas | `--wb-surface-canvas` | `#FFFFFF` / `#1A1A1A` | 对话画布、页面底 | 卡片/输入块抬升面 | 表面角色（墨色见下） | 别名 `--bg-base`；保持现有中性层级 |
| sidebar | `--wb-surface-sidebar` | `#FAFAFA` / `#1F1F1F` | 左栏、消息区底、上下文内嵌 | 输入卡片、浮层 | 表面角色 | 别名 `--bg-surface` |
| composer / input-card | `--wb-surface-composer` | `#F2F2F2` / `#262626` | 输入卡片、composer 容器、textarea 底 | 正文卡片 | 表面角色 | 别名 `--bg-elevated`；不再把 `--panel` 一值多用 |
| context body | `--wb-surface-context` | `#FAFAFA` / `#1F1F1F` | 过程上下文、折叠详情正文 | 代码块（用 `--wb-code-bg`） | 表面角色 | 别名 `--bg-surface`；与 canvas 有层级差（ΔL* 1.73 / 2.49） |
| overlay surface | `--wb-surface-overlay` | `#F2F2F2` / `#262626` | 菜单、抽屉、浮层面板 | 页面遮罩 scrim（Cellrix 保留局部） | 表面角色 | 别名 `--bg-elevated`；阴影 feature-local |
| user bubble | `--wb-surface-user-bubble` | `#EDF4F8` / `#222B32` | 用户消息气泡底 | assistant 正文、status 底 | 主墨色 vs 气泡：15.66 / 12.29:1 | 品牌色相低占比中性派生；不新增色相 |
| user bubble border | `--wb-border-user-bubble` | `#C3DCE9` / `#37505F` | 用户气泡边界 | 文字/状态边界 | 不承担文字对比 | 低占比品牌色相；非唯一识别通道（气泡位置 + 底） |
| ink primary | `--wb-ink-primary` | `#1A1A1A` / `#EDEDED` | 正文、答复、主标题 | 装饰/disabled | on canvas/sidebar/composer：浅 17.40/16.67/15.55；深 14.87/14.08/12.93 | 别名 `--text-1`；[`P-001`](../../constraints.md) + WCAG AA |
| ink secondary | `--wb-ink-secondary` | `#5A5A5A` / `#A8A8A8` | 元数据、时间戳、过程摘要、可读 caption | 正文主墨色、placeholder | 浅 6.90/6.61/6.16；深 7.32/6.93/6.36 | 别名 `--text-2`；同时作为 `ink-caption` 的可读档 |
| ink tertiary | `--wb-ink-tertiary` | `#666666` / `#949494` | 三级辅助信息（仍需可读的弱化文字） | 正文、状态语义色 | 浅 5.74/5.50/5.13；深 5.74/5.43/4.99 | 现有 `--text-3` 在浅色 composer 仅 3.08:1；中性灰明度派生，仍达 4.5:1 |
| ink caption | `--wb-ink-caption` | `#5A5A5A` / `#A8A8A8` | 图注、小号元信息（可读） | 纯装饰 | 同 `ink-secondary`（最低 6.16 / 6.36） | 别名 `--text-2`；caption 属文字，不降到 3:1 档 |
| ink placeholder | `--wb-ink-placeholder` | `#6E6E6E` / `#8E8E8E` | 输入框 placeholder | 正文、需强强调的说明 | 浅 5.10/4.89/4.55；深 5.31/5.03/4.62 | placeholder 仍属文字（WCAG AA）；比 tertiary 更弱但仍 ≥4.5 |
| ink disabled | `--wb-ink-disabled` | `#8A8A8A` / `#7A7A7A` | `aria-disabled` / disabled 控件文案 | 任何正文、必要说明 | 浅 3.45/3.31/3.08；深 4.05/3.84/3.53（WCAG 豁免） | 别名 `--text-3`；不能用“禁用色”承载正常信息 |
| hairline color | `--wb-border-hairline` | `#E2E2E2` / `#2E2E2E` | 内容分隔线颜色 | 交互控件边界、状态语义 | 颜色角色 | 别名 `--line`；宽度见 §3 / §6（D-003 冲突未定） |
| structural border color | `--wb-border-structural` | `#CFCFCF` / `#3D3D3D` | 卡片/结构边/控件边颜色 | 彩色语义边（用 status border） | 颜色角色 | 别名 `--line-strong`；宽度 feature-local |
| focus ring | `--wb-focus-ring` | `#2B8CBE` / `#2B8CBE` | `:focus-visible` / `[data-state=focus]` 外环 | 选中轮次、链接常态 | 对 canvas/sidebar/composer：浅 3.75/3.59/3.35；深 4.64/4.39/4.03（≥3:1） | 别名 `--brand`；`N-021`；2px 外环 + offset 2px；不得 `outline:none` 无替代 |
| row hover | `--wb-row-hover` | `rgba(0,0,0,.073)` / `rgba(255,255,255,.057)` | 列表/轮次 hover 单层底 | 与 selected/focus 叠加 | 现有 row-state 契约测试覆盖 | 别名 `--row-hover`；单层 `[R-001]` |
| row active | `--wb-row-active` | `rgba(0,0,0,.123)` / `rgba(255,255,255,.099)` | 按下瞬时底 | 持久选中 | 现有 row-state 契约测试覆盖 | 别名 `--row-sel`；无持久竖条 |
| row selected | `--wb-row-selected` | `rgba(0,0,0,.123)` / `rgba(255,255,255,.099)` | 当前选中轮次持久底 | 文本选择、model menu 选中（另用 indicator） | 现有 row-state 契约测试覆盖 | 别名 `--row-sel`；必须配 `row-selected-indicator` + `aria-selected` |
| selected indicator | `--wb-row-selected-indicator` | `#2B8CBE` / `#2B8CBE` | 选中左侧竖条/勾选图标 | 文本选择、链接 hover | 非文字图形；随 surface 检查 | 别名 `--brand`；双重编码 [`L-001`](../../constraints.md) |
| text selection bg / fg | `--wb-selection-bg` / `--wb-selection-fg` | `#CFE7F3` / `#2A566B`；`#06131A` / `#FFFFFF` | 文本 `::selection` | 选中轮次底 | fg/bg：浅 14.68:1；深 7.95:1 | 品牌色相派生；与 `--selected` 彻底分开 |

### 2.2 Link / Tag / Hashtag / Code / Highlight

| 角色 | 建议 token | light / dark 值 | 用于 | 明确不用于 | 对比度实测 | 来源 / 约束 / 裁决 |
| --- | --- | --- | --- | --- | --- | --- |
| link | `--wb-link` | `#1D6F98` / `#6DB7D9` | 外部 URL、来源、可导航到另一轮/节点的真实入口 | 静态强调、静态 label、普通 brand 装饰 | on canvas/sidebar/composer：浅 5.56/5.32/4.96；深 7.81/7.40/6.79 | 品牌色相明度派生；`<a href>` 或 button 语义；键盘可达；下划线/底色可见 |
| link hover | `--wb-link-hover` | `#155878` / `#8CCBE6` | 链接 hover/focus 文字色 | 静态标签 hover、非交互填充 | 浅 7.78/7.45/6.95；深 9.78/9.26/8.50 | 必须同时出现下划线或焦点环，不只靠变色；[`L-003`](../../constraints.md) |
| tag | `--wb-tag-bg` / `--wb-tag-border` / `--wb-tag-fg` | `#F2F2F2` / `#262626`；`#CFCFCF` / `#3D3D3D`；`#5A5A5A` / `#A8A8A8` | `L2`、`L3`、`Citable`、`Crystal`、`candidate`、`v1`、`s1`、`budget-dropped` 等实体/状态/验证层级 | 主题类别（用 hashtag）、可点击导航（用 link / 可切换 button） | fg/bg：浅 6.16:1；深 6.36:1 | 全部别名既有 token；小号、扁平、细边/浅底；非交互无 hover、无手型、无 `tabindex` |
| hashtag | `--wb-hashtag-bg` / `--wb-hashtag-bg-hover` / `--wb-hashtag-border` / `--wb-hashtag-fg` | `#2B2B2B` / `#101010`；`#1F1F1F` / `#1F1F1F`；`#4A4A4A` / `#3D3D3D`；`#F5F5F5` / `#EDEDED` | `#热力学`、`#L2知识库`、主题卡分类、记忆主题 | 普通标签、验证层级、代码标识符 | fg/bg：浅 12.99:1、深 16.25:1；hover：浅 15.12:1、深 14.08:1 | 中性深底块（不占 brand accent）；与 tag 反向极性 + 块状轮廓 + 必带 `#` 前缀；静态无 hover，可点击才用 hover/focus/44px |
| inline code | `--wb-code-bg` / `--wb-code-border` / `--wb-code-fg` | `#F4F4F4` / `#151515`；`#D8D8D8` / `#333333`；`#1A1A1A` / `#EDEDED` | `c1`、`target`、`verify_derivation`、formula、slot id、字段名 | 链接、tag、hashtag | fg/bg：浅 15.82:1；深 15.60:1 | mono 字体 + code surface；与 tag 的区分靠等宽/边框/形状，不只靠底色 |
| code block | `--wb-code-bg` / `--wb-code-border` / `--wb-code-fg` | `#F4F4F4` / `#151515`；`#D8D8D8` / `#333333`；`#1A1A1A` / `#EDEDED` | 多行代码块、公式块、证据片段 | 链接、tag、普通引用段落 | fg/bg：浅 15.82:1；深 15.60:1 | 与 inline code 共享 code surface；块级可另加 padding/圆角（`--radius-md`），不新增表面色 |
| highlight | `--wb-highlight-bg` / `--wb-highlight-fg` | `#D8EDF6` / `#2C4A57`；`#1A1A1A` / `#EDEDED` | 搜索命中、当前引用目标、定位节点；可取消 | 一般“重点句”、持久强调、状态成功 | fg/bg：浅 14.39:1；深 8.06:1 | 品牌色相低占比 tint；不是持久 glow（`L-004`）；取消后恢复原表面 |

### 2.3 Status / Semantic

| 角色 | 建议 token | light / dark 值 | 用于 | 明确不用于 | 对比度实测 | 来源 / 约束 / 裁决 |
| --- | --- | --- | --- | --- | --- | --- |
| success | `--wb-success-bg` / `--wb-success-border` / `--wb-success-fg` / `--wb-success-on-fill` | `#E8F3E9` / `#17261A`；`#A8CFAB` / `#2F5A36`；`#1B5E20` / `#6DCA7A`；`#1A1A1A` / `#EDEDED` | 成功/通过/完成；配图标或文本 | 绿色候选 chip、记忆范围、链接；不得拿 brand 当 success | fg/bg：浅 6.91:1、深 7.81:1；on fill（`--success-fill`）：浅 6.26:1、深 6.72:1 | fg 别名 `--success-fg`；on-fill 浅色用深墨因为白字 on #4CAF50 仅 2.78:1；双重编码 |
| warn | `--wb-warn-bg` / `--wb-warn-border` / `--wb-warn-fg` / `--wb-warn-on-fill` | `#FBF1DC` / `#2A2110`；`#DFC17F` / `#6B4B18`；`#6B4700` / `#E0A83C`；`#1A1A1A` / `#EDEDED` | 警告、可重试、需注意；配图标或文本 | 普通强调、中性提示 | fg/bg：浅 7.41:1、深 7.43:1；on fill（`--warn-fill`）：浅 8.59:1、深 5.91:1 | fg 别名 `--warn-fg`；浅色白字 on #F5A623 仅 2.03:1；双重编码 |
| danger | `--wb-danger-bg` / `--wb-danger-border` / `--wb-danger-fg` / `--wb-danger-on-fill` | `#FBE9E7` / `#2C1715`；`#DDA8A2` / `#6E2E28`；`#8C1D14` / `#F08A80`；`#FFFFFF` / `#FFD6D1` | 失败、错误、破坏性操作；配图标或文本 | 普通未读、装饰、警告 | fg/bg：浅 7.78:1、深 6.97:1；on fill（`--danger-fill`）：浅 6.54:1、深 5.52:1 | fg 别名 `--danger-fg`；on-fill 别名 `--danger-on-fill`；不靠红边单独传达错误 |
| running | `--wb-running-bg` / `--wb-running-border` / `--wb-running-fg` / `--wb-running-on-fill` | `#E6F2F8` / `#13232C`；`#9CC7DD` / `#254A5C`；`#1D6F98` / `#6DB7D9`；`#06131A` / `#06131A` | 运行中、流式输出、进度；配 spinner/文案 | success、static 模型标签 | fg/bg：浅 4.87:1、深 7.23:1；on fill（`--brand-fill`）：5.02:1 / 5.02:1 | fg 别名 `--wb-link`；on-fill 别名 `--brand-fg`；与 success 分属不同色相语义 |

> 所有 status 只表达状态；不可把 chip 的 `green` 文字直接套 `--wb-success-*`（见 §4）。错误/警告/成功必须同时有文本或图标，不允许只换颜色（IX-05 / P-021）。

---

## 3. 形态、层级与 feature-local 边界

### 3.1 提升为全局语义 token 的

- 表面/墨色/边界**颜色角色**（§2）；
- 链接、标签、话题、行内代码、代码块、高亮、状态、焦点、文本选择；
- 复用既有：`--sp-1/2/3/4/6`（4/8/12/16/24）、`--radius-sm/md/lg`（4/8/12）、`--hit-min`（44）、`--dur-press/state/enter`、`--ease-out`。
- 不新增第二套 hover/selected/active alpha；`--wb-row-*` 是既有 `--row-*` 的语义别名。

### 3.2 不提升为全局 token 的（feature-local）

| 项 | 当前候选值 | 归属 | 为何不升 token |
| --- | --- | --- | --- |
| process row / disclosure | 33px / 24px 行高（含 chevron 14px、底部内容线） | Cellrix / 对话工作台组件 | 单一产品的过程块几何，变化轴随排版密度走；DSH 33/24 仅 `[ENG]` 结构参照；不具跨产品同变化轴 |
| context body max | 141px | Cellrix | 过程上下文折叠高度，是内容视口预算，不是跨组件设计不变量 |
| left indent | 22px（过程明细/上下文正文） | Cellrix | 与本地字体、图标槽位、折叠缩进绑定；Lumtact 只给 4px 网格与间距 token |
| composer max | 14 行上限（具体 px 由行高+padding 推导） | Cellrix | 输入框行为策略，随字体/移动端断点变化；不应冻结成全局尺寸 |
| sidebar width | 280px | Cellrix | 布局断点与产品信息架构决定；不是设计系统 token |
| chat column / composer width | 760px / ~792px（composer = chat + 32px） | Cellrix | 来自 DSH 的 `[ENG]` 布局参考，不是 `[PHYS]` 阅读生理常数；需按本产品实际行宽实测后再决定 |
| hit-min | 44px | **已存在** `--hit-min` | 不再造 `--wb-hit-min`；所有可点击角色消费同一 `--hit-min` |
| focus ring 几何 | 2px 外环 + offset 2px | 复用既有规范（N-021 / `feedback-and-states.md`） | 颜色走 `--wb-focus-ring`；宽度属现有实现规范，不在本轮造宽 token |
| overlay shadow / scrim | 局部 `--shadow` / `--overlay` | Cellrix | 阴影是表面深度效果，scrim 影响底层内容；不属于颜色语义角色；`--wb-surface-overlay` 只管浮层面板底 |

> 结论：按 Lumtact 的“同变化轴 / 同所有权 / 同生命周期”标准，上述长度属于对话工作台 feature-local；强行全局化会把 Cellrix 的布局选择固化成跨产品律令。若未来多产品共享同一几何且有实测证据，再走 4R / ADR 提升。

### 3.3 边界宽度与 D-003 的未决冲突

- `--wb-border-hairline` 与 `--wb-border-structural` 只定义**颜色**，不定义 `0.5px` / `1px` 宽度。
- [`D-003`](../../constraints.md)（钢铁）要求分割线最小宽度 ≥2px，或改用无色相亮度差避免 Pentile 彩边；Cellrix/DSH 候选的 `0.5px` 内容线与 `1px` 结构边与该要求冲突。
- 本轮不擅自用例外覆盖 D-003，也不把宽度写进全局 token；标为待人类裁决 / 设备实测项（§6）。在签署前，实现侧不得宣称该宽度已合规。

---

## 4. Cellrix 迁移对照（只给映射，不修改 Cellrix）

| 当前 Cellrix 变量 | 建议目标 role | 处理 | 冲突 / 注意点 |
| --- | --- | --- | --- |
| `--bg` | `--wb-surface-canvas` | 直接映射 | 无；保持 `#FFFFFF` / `#1A1A1A` 不变 |
| `--panel` | 拆：侧栏/消息 → `--wb-surface-sidebar` / `--wb-surface-context`；输入/浮层 → `--wb-surface-composer` / `--wb-surface-overlay` | **拆分，废弃单值多用** | 同一 `--panel` 当前同时做侧栏、气泡、textarea、tooltip 底；语义不同，迁移时必须按上下文选 role |
| `--panel2` | `--wb-surface-sidebar`（侧栏）/ `--wb-surface-context`（轨迹） | 拆分或保留局部 alias | 浅色 `#F2F2F2` 比 `--wb-surface-sidebar` 更深；若保留视觉需说明是局部选择，不冒充全局 role |
| `--line` | `--wb-border-hairline`（内容分隔/表格）/ `--wb-border-structural`（结构边） | 按语义拆分 | 宽度 0.5/1px 仍与 D-003 冲突（§3.3）；先颜色映射，宽度另批 |
| `--line-strong` | `--wb-border-structural` / `--wb-tag-border` | 映射 | 无明显冲突；tag 边用 `--wb-tag-border` |
| `--fg` | `--wb-ink-primary` | 直接映射 | 无 |
| `--dim` | 拆：`--wb-ink-secondary`（元数据）/ `--wb-ink-tertiary`（三级）/ `--wb-ink-placeholder`（placeholder）/ `--wb-ink-disabled`（disabled） | **拆分** | 当前一值同时承担 4 种墨色；浅色 `--dim` 已≥4.5，但 placeholder/tertiary 仍应各自明确；不得拿 disabled 色当正文 |
| `--blue` | 拆：`--wb-link`（链接/来源）、`--wb-focus-ring`（焦点）、`--wb-running-fg`（运行中）；静态 tag 改 `--wb-tag-fg` | **拆分，废弃蓝色万能键** | 当前 `--blue` 同时做品牌字、链接、焦点、cursor blink、tag、live、active 边框；必须按语义拆开，禁止再用 `--blue` 作角色 |
| `--violet` | `--wb-running-fg`（运行中）/ `--wb-ink-secondary` 或 `--wb-tag-fg`（模型标签） | 废弃 | 当前实际值等于 `--blue`；不新增紫色；模型名不是状态，不做高饱和强调 |
| `--green` | 仅成功态 → `--wb-success-fg`；记忆范围/候选 chip → `--wb-tag-fg` | **拆分** | “green 候选/L2 通过/记忆范围”不是 success；不得用绿色文本替代 tag 形状 |
| `--red` | `--wb-danger-fg` | 映射 | 仅错误/失败/破坏性，不做普通未读 |
| `--amber` | `--wb-warn-fg` | 映射 | 可重试/警告；不是普通强调 |
| `--hover` | `--wb-row-hover` | 映射并检查单层使用 | 当前是不透明 `#ECECEC` / `#262626`；Lumtact `--row-hover` 是单层 alpha（浅 .073 / 深 .057），迁移后需验证在 canvas/sidebar 上的合成结果与对比度；不要与 selected 叠加 |
| `--selected` | 选中轮次 → `--wb-row-selected` + `--wb-row-selected-indicator`；文本选择 → `--wb-selection-bg/fg` | **拆分** | 当前 `--selected` 同时用于轮次、model menu、summary active；不可继续混用；选中轮次必须双重编码（底色 + 竖条/`aria-current`） |
| `--user` / `--user-line` | `--wb-surface-user-bubble` / `--wb-border-user-bubble` | 映射 | 与当前值一致（同一品牌色相低占比派生），但角色名固定后不再与 `--panel` 混用 |
| `--live-bg` | `--wb-running-bg` | 映射 | 运行中底，不再与普通消息底混用 |
| `--chip-bg` / `--chip-border` | 静态 tag → `--wb-tag-bg` / `--wb-tag-border`；`.htag` → `--wb-hashtag-*` | **拆分** | `.tag` 与 `.memchip` 共用现在同一 token，但 memchip 是可交互（要有 hover/focus/44px），静态 tag 必须无 hover；`.htag` 当前复用 chip 浅底，迁移后必须换深底 hashtag |
| `--code-bg` / `--code-border` | `--wb-code-bg` / `--wb-code-border` | 映射 | inline code 与 code block 共用 code surface 可以；需配合等宽字体，避免和 tag 混 |
| `--overlay` | 保留为 Cellrix feature-local scrim（不映射到 `--wb-surface-overlay`） | 保留局部 | 这是遮罩 alpha，不是浮层表面；`--wb-surface-overlay` 是表面底；语义不同 |
| `--shadow` | 保留 feature-local（仅浮层） | 保留局部 | 不是设计系统颜色角色；不新增全局 shadow token |
| `--brand` / `--brand-on` | 保留 `--brand`；`--brand-on` → `--brand-fg` | alias | 不改 `--brand`；`--brand-fg` 已存在（深墨 5.02:1），避免白字 3.75:1 |
| `--space-1..5` / `--radius-sm/md/lg` / `--hit-min` | 直接复用 Lumtact `--sp-*` / 同名 `--radius-*` / `--hit-min` | alias / 复用 | 不再造第二套；`--radius` 数值与现有 4/8/12 对齐 |
| `--chat-col` / `--composer-col` | 保留 Cellrix feature-local | 保留局部 | 760 / ~792 是 DSH 参考布局（`[ENG]`），未作 `[PHYS]` 阅读常数；见 §3.2 |

---

## 5. Usage examples（短规则）

1. **什么时候用 link 不用 tag**：能按下去并到达另一个真实 URL / 轮次 / 节点 → `--wb-link`（`<a href>` 或 button，下划线 + focus ring）；只是说明“这是 L2 / Citable / candidate” → `--wb-tag-*`，`<span>` 无 hover/手型。
2. **为什么 `claim_id` 是 inline code 不是 tag**：`claim_id`、`c1`、`target`、`verify_derivation` 是机器标识符/字段名，复制的是精确字符串 → `--wb-code-*` + mono；tag 是给人类快速扫读的分类/验证层级，不保证可复制语义。
3. **`#热力学` 什么时候是 hashtag 不是 tag**：它是**主题类别**，可被筛选/聚焦主题卡时 → `--wb-hashtag-*` 深底块 + `#` 前缀；可点击时才加 hover/focus 与 44px 热区，静态时就是不可点文字块；`L2`、`v1`、`s1` 这类标识不是主题，不用 hashtag。
4. **`green` 候选是 chip 不是 success 绿**：表示“候选/通过/层级”的 `green` 是标签文字，走 `--wb-tag-fg`（或主题色语义明确的 tag 变体）；只有系统真的表达“成功/完成”才用 `--wb-success-*`，且加图标/文本。
5. **什么高亮、什么只加粗**：搜索命中、当前引用、定位节点 → `--wb-highlight-bg`（可取消，取消后恢复原表面）；普通重点句/标题 → 字重/字号/留白（`L-001`），不铺高亮，不用持久 glow（`L-004`）。
6. **什么时候用 focus ring 不用 selected**：键盘聚焦任意可交互对象 → `--wb-focus-ring` 外环（2px + offset）；“当前选中轮次” → `--wb-row-selected` + `--wb-row-selected-indicator` + `aria-selected`；文本拖选 → `--wb-selection-bg/fg`。三者不可互借。
7. **运行中不是成功**：流式输出/工具运行用 `--wb-running-*` + spinner/进度文案；完成才切 `--wb-success-*`；失败 `--wb-danger-*`；可重试 `--wb-warn-*`。
8. **静态标签四型不变**：本节只提供颜色角色；可切换/动作跳转/可移除仍按 `feedback-and-states.md` §IX-07 的 HTML/ARIA 与点击边界，44px 热区与 `prefers-reduced-motion` 照旧。

### 关于 accent 面积（是否采纳 DSH 的 <10%）

- DSH Claude-style 的“约 <10% 可见 chrome 使用 accent”仅是 `[ENG]` 观察，不是 `[PHYS]` 钻石；Lumtact 当前没有 visible-area 自动化测量，故**不采纳为硬性数值预算**（不写进测试、不宣称已达标）。
- 采纳其语义约束：品牌色相只给真实交互（link/focus/selection）、运行中与内容强制状态；静态 tag 保持中性，hashtag 用中性深块，highlight 由检索/引用语义触发。若未来要量化，先建立可测的 visible-chrome 采样再走 ADR。

---

## 6. 验证与未决

### 6.1 验证命令与结果

> 诚实记录：以下为本次真实执行结果；未执行或不可自动验证项在下文标 `unverified`。

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 新语义层契约测试 | `cd web-viewer && npx vitest run src/design/__tests__/workbench-tokens.test.ts` | 10 passed；覆盖 CSS↔TS 一致、元数据完整、对比度门槛、角色覆盖 |
| 约束校验 | `npm run verify`（仓库根） | 208 / 209 通过（钻石/钢铁 198/198；工程阈值 10/11）；唯一警告为推导资产输入哈希漂移 6/8（clay，不阻断） |
| 全量契约测试 | `npm test`（仓库根） | 6 个测试文件、73 passed（含新 workbench 10 条） |
| 类型闭合 | `npm run build`（仓库根） | Next.js 16.2.11 build 成功（Compiled + TypeScript + 5 静态页面） |
| 文档图谱重建 | `cd dag-generator && cargo run --release` | 成功，扫描 30 个文件、生成 30 个节点，写入 `web-viewer/public/dag-manifest.json` |

`unverified` / 非自动项：

- 未在 Pentile OLED 真机上测量 `0.5px` / `1px` 线宽的彩边（D-003 冲突）；仅记录为未决。
- 未在真实 Cellrix 页面做迁移后键盘/读屏/截图验证（本轮不改 Cellrix）。
- 未做 visible-chrome accent 面积采样；<10% 仅参考，不是已验收事实。
- 未验证 DSH / 元宝 WebChat 的字体、圆角、间距在 Lumtact 下的适配——本轮明确不照搬。

### 6.2 未决 / 需人类签署（≤3）

1. **新增中性/语义派生值**：`ink-tertiary`、`ink-placeholder`、hashtag 深底块、status bg/border、user bubble、selection、`success/warn-on-fill` 等是**候选值**（由既有色相明度派生 + 实测 ≥4.5:1），未代签 `active`；请人类决定是否接受这些值以及是否允许进入 Cellrix 迁移。
2. **D-003 与 0.5px/1px 线宽**：Cellrix/DSH 的 hairline 候选与约束库 `D-003`（钢铁，≥2px 或无色相亮度差）冲突；需要人类裁决：走例外审批（六要素）还是要求 Pentile 实机证据 / 改用 2px 或纯亮度差。本轮不把宽度升为 token。
3. **accent 面积与静态 hashtag 占比**：DSH `<10%` 观察不采纳为硬门；若未来一个页面出现大量静态 hashtag 深块，需决定是否加“主题标签最多 N 行/折叠”或换浅底容器，避免深块抢正文（当前仅记语义规则，未定数值）。

---

`[ALIGN: Lumtact · 水之波光 · 触境] @ v10.7.0（体系版本真相源；本文件为 candidate 语义层指南，不改版本字符串）`