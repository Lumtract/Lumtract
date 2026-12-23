# 交互反馈与状态指南

> **定位**：Lumtract 交互状态、有效反馈、悬浮详情与标签分型的**唯一执行基准**。旧指南只作摘要与本指南的指针。
>
> **依据**：约束库 [P-004 / P-005 / P-006 / P-007](../../constraints.md#b-时间感知)、[P-010](../../constraints.md#c-运动控制)、[P-016 / P-017 / P-018 / P-021 / P-022](../../constraints.md#d-格式塔与视觉搜索)、[L-003](../../constraints.md#23-内容逻辑约束)、[R-001 / R-005](../../constraints.md#211-渲染约束)、[N-014 / N-021 / N-023](../../constraints-navigation.md)，以及 [ADR-0009](../../adrs/ADR-0009-response-transition-wcag-and-states.md)。
>
> **来源分层**：Apple HIG、Material 3、WCAG 2.1、NN/g 只作 `[ENG]` 参考或合规契约，不批量照搬外部数值，更不冒充 `[PHYS]` 钻石。

---

## 1. 四层优先级（冲突时怎么裁决）

| 层级 | 是什么 | 典型内容 | 冲突裁决 |
| --- | --- | --- | --- |
| **L0 生存 / 可达性** | 生理硬边界 + 上线合规硬门 | P-010 热区、P-001 对比度、P-019 闪烁、WCAG AA | 最高优先级。违反即阻断；生存权（钻石/钢铁）与合规契约（`[ENG]` 陶土）分开记，不混硬度 |
| **L1 识读权 → 反馈权** | 看得懂、知道发生了什么 | 状态可见、变化可感、结构/文本优先于颜色、P-018 变化盲视、R-005 降级 | 高于平台惯例与品味。hover-only 隐藏关键信息在这里就出局 |
| **L2 平台惯例 / 操作直觉** | 用户已经学会的用法 | 按钮按下感、tooltip 语义、焦点顺序、Esc 关闭、标签点击行为 | 与 L1 冲突时让位；遵循平台可预期性（N-017 / P-021）；导出为 `[ENG]` |
| **L3 品味 / 流转权** | 品牌个性与风格选择 | 波纹缓动、圆角形态、微光质感 | 最后考虑；不得覆盖前三级。写进 `taste/principles.json` 做 `candidate`，人类签署才 `active` |

**判断口径**：

- 「这是科学还是品味？」→ 能否用生理/物理边界或合规条款证明？能，进 L0；不能但属于平台惯例/操作直觉，进 L2 并标 `[ENG]`；只剩风格选择，进 L3。
- 「两者冲突听谁的？」→ 按 L0 → L1 → L2 → L3 顺位裁决；L3 永远不能把 L0/L1 拿掉。

---

## 2. IX-01 反馈闭环

每次交互都必须走完同一条链，任何一环不能省：

```
触发（点击 / 键盘 / 悬停 / 触摸）
  → ① 首次可感反馈 ≤100ms（P-004；按下瞬间，不等松开、不等网络）
  → ② 状态变化 200–350ms 内完成（P-005；轻量按下过渡可用 120ms 参考值）
  → ③ 结果确认（成功/失败/进行中；1s 内必须有动静，10s 以上必须有确定性进度，P-007）
```

- **按下即应**：`pointerdown` / `keydown` 立即给视觉状态（状态层、涟漪、按下态），不是等 `click` 或请求返回。
- **结果可辨**：成功、失败、进行中必须是三种可区分的结果，不能都变成“按钮不抖了”。
- **长操作**：≥1s 给 busy 指示；>10s 给确定性进度或剩余时间估算；可撤销操作提供 undo（N-015）。
- **乐观更新边界**：低风险高频操作可乐观更新；高风险操作必须等服务端确认（R-006），禁止先改结果再回滚。

---

## 3. IX-02 响应与时长分栏

| 栏位 | 时间 | 来源 | 用法 |
| --- | --- | --- | --- |
| **响应上限** | ≤100ms 首次可感反馈 | P-004（`[ENG]` 行业实证阈值，待一手文献复核） | 按钮按下、开关切换、标签点击、输入框聚焦，必须立刻有可感变化 |
| **轻量按下过渡** | `--dur-press: 120ms` | `[ENG]` 工程参考（ADR-0009） | 只是按下过渡收尾，**不是** “反馈必须 >100ms 的下限” |
| **状态 / 入场转场** | `--dur-state: 200ms` / `--dur-enter: 260ms`（窗口 200–350ms） | P-005 | 面板展开、遮罩淡入、状态切换；不要拖到 350ms 以上 |
| **波纹 / 引导总时长** | `--wave-dur: 520ms`（≤600ms） | P-006 | 单次波纹、首次引导，≤600ms 避免打断心流 |
| **等待阈值** | 1s / 10s | P-007 | 1s 内要有确认，10s 以上要有确定性进度 |
| **降级** | `prefers-reduced-motion: reduce` | R-005 | 停用位移、缩放、波纹等空间动效；保留明度/颜色变化与文本确认 |

> **禁止**：写“反馈必须 >100ms”这类旧口径。它是把“同时事件合并”误推成“反馈存在性下限”，已在 ADR-0009 撤回。

---

## 4. IX-03 状态模型（瞬时意图与持久语义分层）

### 4.1 瞬时意图：同一时刻只有一个 `data-state`

交互过程中的瞬时意图由逻辑层裁决，只输出一个确定状态，CSS 只消费这个状态，禁止多伪类 Alpha 叠加（R-001 / L-003）。

| 优先级 | 状态 | 触发 | 视觉通道（至少一个，不靠颜色单通道） |
| --- | --- | --- | --- |
| 1 | `focus` | 键盘聚焦（`:focus-visible`） | 2px 外环 + offset；永不 `outline: none` 且无替代（N-021） |
| 2 | `active` | 按下（鼠标/触摸/Enter/Space） | 状态层/明度变化 + 轻量缩放或波纹 |
| 3 | `hover` | 悬停设备上的指针悬停 | 明度/描边/下划线；只在 `@media (hover: hover)` 下生效 |
| 4 | `default` | 无交互 | 基础态 |

```tsx
// 逻辑层：单一状态栈（与 logic/state-management.md 一致）
const state = disabled
  ? 'disabled'
  : focus
    ? 'focus'
    : active
      ? 'active'
      : hover
        ? 'hover'
        : 'default';

<button data-state={state} aria-disabled={disabled || undefined} />
```

**硬规则**：

- `disabled` / `busy` 不参与瞬时状态栈：它们是语义属性（`disabled` / `aria-disabled` / `aria-busy`），同时决定是否还能触发。
- 禁止 `hover + focus` 两个状态层同时叠加；`selected` 等持久状态覆盖背景时，瞬时 `hover` 必须被阻断（参考 `lumtact.css` 的 `:not([aria-selected='true'])`）。
- 禁用状态如果要解释“为什么不能点”，用可见文本或可发现的说明（Apple HIG Feedback 原则），不要只靠变灰。

### 4.2 持久语义状态：与瞬时态正交

`selected` / `expanded` / `error` / `busy` / `checked` 等持久状态不是“更高级的 hover”，必须走可访问性属性，并且与瞬时态分层：

| 持久状态 | 语义属性 | 视觉编码（至少两种） | 禁止 |
| --- | --- | --- | --- |
| 选中 | `aria-selected="true"` / `aria-pressed="true"` | 背景梯度 + 左侧竖条/勾选图标 | 只改颜色；用持久辉光表达重要度（L-004） |
| 展开 | `aria-expanded="true"` + `aria-controls` | 箭头旋转 + 内容出现 | 内容出现但 `aria-expanded` 不更新 |
| 错误 | `aria-invalid="true"` + 错误文本（`aria-describedby`） | 边框 + 图标 + 文本说明 | 只用红色边框 |
| 忙碌 | `aria-busy="true"` + `aria-disabled` 或阻止重复提交 | spinner/进度 + 文案 | 只转圈却不阻止重复提交；`busy` 导致键盘焦点丢失 |

> **迁移状态（2026-12-20 走查后）**：`WaveButton` 已迁入 `data-state`（参考实现 `src/design/useInteractionState.ts`，优先级 `focus > active > hover > default`）；`LumtractButton` 保持 legacy，迁入 `data-state` 仍记为 `TODO: [DEBT]`。`lumtact.css` 的输入框/表格与 `lumtact-sessions.css` 仍以 `:hover` / `:focus-visible` 伪类作降级 fallback（带 `TODO: [DEBT]`），补齐非 hover 入口、热区与 reduced-motion；新增组件必须消费 `data-state`，不得再新增伪类叠加。

---

## 5. IX-04 hover 不是唯一入口

**硬门**：WCAG 2.1 SC 1.4.13（Content on Hover or Focus）要求悬停/聚焦出现的内容必须 **可清除（Esc）**、**可悬停（指针能移入内容本身）**、**持久（直到移开/取消/失效）**；WCAG 2.1.1 要求键盘可操作。`[ENG]` 合规契约，项目内阻断上线。

执行清单：

- 悬停样式包进 `@media (hover: hover) and (pointer: fine)`；不要假设触摸设备有 hover。
- 悬停才出现的操作区，必须同时有 `:focus-within` / 选中态 / 常驻入口；触摸设备（`@media (hover: none)`、`pointer: coarse`）默认常驻显示。
- 所有悬停触发的信息，键盘聚焦时必须同样出现；不能只在 `:hover` 上挂 `display: block`。
- 悬停出现的可点击区必须满足 44px 热区（P-010）；视觉图标可以小，透明热区不能小。
- 操作按钮必须有可访问名称（`aria-label` 或可见文本）；不要用 `title` 当唯一说明。

---

## 6. IX-05 反馈通道与降级

按“可感知的确定性”从强到弱选通道：

| 优先级 | 通道 | 适合表达 | 降级/注意 |
| --- | --- | --- | --- |
| 1 | **结构 / 文本 / 布局变化** | 成功/失败结果、状态切换、表单错误 | 最可靠；错误必须带文本，不只变色 |
| 2 | **明度 / 描边 / 状态层** | hover、focus、active、选中 | 用预计算的不透明令牌，不在多层上叠 Alpha（R-001） |
| 3 | **动效 / 波纹** | 确认按下、因果起点、引导 | `prefers-reduced-motion` 时停下位移/缩放，改用明度变化（R-005） |
| 4 | **声音 / 触觉** | Web 上作为补充（如 `navigator.vibrate`） | 不可作为唯一反馈通道 |

- **颜色不是唯一通道**：状态、错误、选中、图表系列都必须加形状/图标/文字/纹理之一（WCAG 1.4.1 + P-001）。
- **动效降级示例**：正常态按下有缩放/波纹；reduced-motion 下只保留背景明度或边框变化，且 `transition: none`。
- **动效不抢焦点**：状态切换不做大幅位移导致焦点脱离视口；超过 600ms 的显著动效视为打断（P-006）。

---

## 7. IX-06 点击三段式

| 段 | 何时发生 | 必须发生什么 | 常见错误 |
| --- | --- | --- | --- |
| **① 按下即应** | `pointerdown` / `keydown` | 立即出现按下态或波纹起点 | 等 `click` / 等请求返回才有反馈 |
| **② 释放提交** | `pointerup` / `keyup` | 执行动作；焦点样式保留 | 一按下就提交，无法取消 |
| **③ 结果反馈** | 提交后 | 1s 内确认；>10s 确定性进度；失败给原因与下一步 | 成功后界面无变化；busy 时还能重复点 |

- **busy 防重入**：长操作组件必须阻止重复触发（`aria-busy` 之外还要 guard `onClick` / 提交逻辑），但不要用原生 `disabled` 把键盘焦点踢走；用 `aria-disabled` + 禁止触发。
- **破坏性操作**：优先可撤销（N-015），不可逆才确认，并说明后果（N-016）；不要用“确定/取消”模糊文案。
- **提交按钮的位置稳定**：忙碌态不要改变按钮宽高导致布局跳动。

---

## 8. IX-07 标签四型（先问“它能被点吗”）

| 类型 | 语义 | HTML / ARIA | 交互与样式 | 禁止 |
| --- | --- | --- | --- | --- |
| **A 静态标签** | 状态、分类、元数据（只读） | `<span>` | 无 hover 态、无 `cursor: pointer`、无 `tabindex` | 看起来像按钮却点不动；给静态标签加点击态 |
| **B 可切换标签** | 筛选/开关（有开/关状态） | `<button type="button" aria-pressed>` 或 checkbox | 双重编码（背景 + 勾/边框/字重）；`focus-visible` 外环；44px 热区 | 只用颜色区分选中；用 `div` 冒充按钮 |
| **C 动作/跳转标签** | 点击后执行动作或跳转 | `<button>` / `<a href>` | 明确可点信号（hover/focus/active）；44px 热区；键盘可达 | `<span onClick>`；无 href 的“链接” |
| **D 可移除标签** | 已选值可删掉 | 容器 + 独立 `<button aria-label="移除 <名称>">` | 移除按钮独立可聚焦、44px 热区；常驻或聚焦/触摸时可见；悬停全标签只作提示不可作唯一入口 | 整块标签点击就删除；仅 hover 时出现 ×；× 不可键盘聚焦 |

> 标签 hover 可以显示补充说明（见下一节四档），但**标签的主要动作必须靠点击完成**；触屏没有 hover。

---

## 9. IX-08 悬浮详情四档

先判断内容是什么，再决定用哪一档；不要把所有悬浮都做成 tooltip。

| 档位 | 用途 | 触发 | 内容与动作 | 关闭 | 语义/实现要点 | 禁止 |
| --- | --- | --- | --- | --- | --- | --- |
| **① 就地状态反馈** | 告诉用户“它可点 / 已聚焦 / 已按下” | hover / focus / active | 无额外文本，仅状态层、描边、下划线 | 自动恢复 | CSS + `data-state`；不进 DOM 浮层 | 把关键信息藏在这里 |
| **② Plain tooltip** | 图标按钮名称、被截断文本的完整内容 | hover + focus；触摸端用点击/聚焦可达 | 纯文本，无链接无按钮 | Esc / 移开 / 失焦；内容必须可悬停 | `role="tooltip"` + `aria-describedby`；一次只显示一个；不遮触发源；短延迟（实现值实测后入 token，不写无源硬编码） | 把错误、价格、后果、必读说明放这里；不可交互内容做成大卡片 |
| **③ Rich tooltip / Popover** | 预览、简短定义、带 1–2 个文本动作的补充信息（如“查看详情”） | 点击/触摸打开（可持久）；若 hover 触发则必须同时满足可悬停、可聚焦、Esc、可移入内容 | 标题 + 正文 + 最多两个文本动作（M3 参考）；可交互时必须支持键盘到达内部 | Esc 逐层关闭、点外关闭、显式关闭按钮（N-014） | 触发器 `aria-expanded` + `aria-controls`；面板 `role="dialog"`（非模态）或合适语义；不遮触发源；打开时焦点可达内部 | 在按钮上嵌套互斥动作；hover 打开且不可移入；多个浮层同时开；用富提示藏关键信息 |
| **④ 点击固定详情面板** | 图谱节点、列表项的完整详情；高频路径（archive.md：Click 节点 → 展开详情面板） | 点击/键盘激活 | 完整信息与操作；面板独立滚动 | 显式关闭（N-014）+ Esc；焦点返回触发元素 | 侧栏/详情抽屉/行内展开；标题与区域语义；`aria-expanded` 或 `aria-controls` 同步 | 用 hover 替代点击打开详情；关闭后焦点丢失 |

**决策顺序**：内容是否必须可操作？是 → ③/④；否 → 是否只是短名称/补充说明？是 → ②；否则 → ④。关键信息、阻断性错误、危险操作后果永远不藏在 ①/② 里。

**层叠与定位**：见 [布局层级与层叠指南](../layout/hierarchy-and-layers.md#5-lx-04-层叠与遮挡)。

---

## 10. 验收清单（改交互必跑）

- [ ] 按下即有可感反馈（≤100ms），不等松开/网络（P-004）。
- [ ] 状态过渡落在 200–350ms（P-005），波纹/引导 ≤600ms（P-006）。
- [ ] 同一时刻只有 `data-state` 一个瞬时态；`selected`/`focus`/`hover` 不叠 Alpha（R-001 / L-003）。
- [ ] 键盘 Tab 能到达所有操作；焦点外环可见（N-021 / WCAG 2.4.7）。
- [ ] 悬停出现的信息键盘聚焦也出现；Esc 可关；指针能移入内容（WCAG 1.4.13）。
- [ ] 触摸设备没有 hover 也能完成全部操作；热区 ≥44px（P-010）。
- [ ] 颜色之外有第二通道；`prefers-reduced-motion` 下有替代反馈（R-005）。
- [ ] busy 时不能重复触发；>1s 有指示，>10s 有确定性进度（P-007）。
- [ ] 标签按四型选对语义；静态标签无 hover/pointer/tabindex。
- [ ] 悬浮详情用对四档；关键信息不在 hover-only；一次只开一个浮层。

---

## 11. 参考来源与证据强度

| 来源 | 用来支撑什么 | 证据强度 |
| --- | --- | --- |
| Apple HIG: Feedback / Accessibility | 多通道反馈、状态可见、44×44pt 默认控件、颜色外加形状/图标、手势替代 | `[ENG]` 平台指南 |
| Material 3: State layers / Tooltips | 单状态层、rich tooltip 最多两个文本动作、一次只开一个、不遮父元素、persistent rich 由点击打开 | `[ENG]` 平台指南（不照搬 8%/10%/16%/48dp） |
| WCAG 2.1: 1.4.13 / 2.4.3 / 2.4.7 / 1.4.1 | 可清除/可悬停/持久、焦点顺序、焦点可见、颜色非唯一通道 | `[ENG]` 合规契约（L0 上线硬门） |
| NN/g: Response Times: The 3 Important Limits | 0.1s / 1s / 10s 三档交互响应极限 | `[ENG]` 行业综述（转引 Miller 1968 / Card et al. 1991；P-004 的一手文献待复核） |
| 仓库约束 P-005 / P-006 / P-010 / P-018 / P-021 / L-003 / R-001 / R-005 | 本指南的硬数值与降级要求 | 已入约束库（硬度见各条） |

---

`[ALIGN: Lumtract · 水之波光 · 触境] @ v10.7.0（体系版本真相源）`
---

## 12. IX-09 选择控件与展开动效（候选，待人类签署）

> 本节对应 `taste/principles.json` 的 T-009 / T-010 / T-011，均为 **candidate**；人类签署前只作推导参照，不覆盖约束库。来源：Material 3 Checkbox/Radio specs、Carbon Checkbox/Radio usage、Material 3 easing/duration 与 transition patterns、Apple HIG Motion、WCAG 1.4.11。

- **T-009 选中信号 = 控件标记 + 低强度品牌 tint 容器（v11 修订）**：单选/复选/设置选项/历史选项进入持久选中态时，保留控件自身标记（方框+勾、圆环+圆点）；非菜单容器可消费品牌派生的选中容器表面/描边（`selection.container`），文字保持高对比 `text-1`，边框宽度/圆角/内边距不变；**禁止**用中性 `row-sel` 整体压暗或把文字降灰，也**不是**容器完全无变化。菜单单选项保持透明 + ✓。整行即控件的纵向列表/表格行由 T-014 承接。
- **T-014 选中容器形态按方向语义**：横向标签/筛选/分页 = 透明表面 + 短主题色下划线；纵向侧栏/文件/列表 = 整行圆角品牌 tint 容器高亮（Apple sidebar / M3 navigation drawer active indicator），禁止用左侧窄竖条作为唯一选中信号；容器几何不因选中改变。
- **T-010 非文本指示器消费配对 glyph 角色**：勾/点/实心图标使用与填充配对的专用前景（如 `on-brand-glyph`），不复用正文 `brand-fg`；指示器对填充 ≥3:1（WCAG 1.4.11），正文仍走 ≥4.5:1 的正文角色。
- **T-011 展开/收起共享单一 reveal 语义**：披露（新增输入行、侧栏、折叠块）统一用 `grid 0fr↔1fr + opacity + 轻微位移`，状态由同一处同时写 `data-open`/`aria-hidden`/`inert`；禁止 `hidden`/`display:none` 闪出或瞬跳；reduce-motion 压到近零但立即到达终态。`P-005` 的 200–350ms 窗口仍适用。

验收补充：
- [ ] 选中前后选项卡容器几何（border-width/radius/padding）不变、文字保持 `text-1`；非菜单选中项使用品牌派生的低强度 tint 容器，未选中项保持透明；不得使用中性 `row-sel` 压暗。
- [ ] 纵向列表选中项为整行圆角容器高亮且无 `::before` 左竖条；横向标签/筛选保持透明 + 短下划线。
- [ ] 选中容器 `text-1` 对比度 ≥4.5:1；控件标记与填充 ≥3:1（WCAG 1.4.11）。
- [ ] 指示器 glyph 与填充配对且 ≥3:1；不复用正文前景色。
- [ ] 披露展开/收起有中间态且无布局闪跳；reduce-motion 立即到终态且 aria/inert 同步。

---

## 13. IX-10 锚定表面与格位稳定（候选，待人类签署）

> 本节对应 `taste/principles.json` 的 T-012 / T-013，均为 **candidate**；人类签署前只作推导参照，不覆盖约束库。来源：Material 3 Search docked / Text fields、Apple HIG Search fields / Focus rings / Motion、Carbon Search、CSS UI outline、CSS Anchor Positioning / Floating UI 定位职责。

- **T-012 定位与内容解耦**：锚定浮层（搜索弹层、配置菜单、命令面板）固定顶边与 pinned chrome（搜索框/筛选/关闭），内容只改变底边，空间不足由内容视口内部滚动承担；位置只在打开与边界变化时求解，筛选/输入处理器不得重算位置。底边随内容收缩是预期行为。
- **T-013 焦点与支持槽位不改宿主格位**：焦点指示用不参与布局的通道（outline）；辅助提示/错误等支持文本进入预留槽位（可在输入卡外），显隐只切可见性/不透明度，不切 `display`/高度；初始布局不得被壳层过渡污染首帧测量。

验收补充：
- [ ] 锚定浮层打开与筛选/输入期间，顶边与 pinned 输入框矩形 Δ≤0.5px；内容长度变化体现在底边。
- [ ] 定位函数只出现在 open / resize 路径，不出现在筛选/输入处理器。
- [ ] 空态聚焦、首字、清空、失焦期间宿主卡片与输入框几何不变；支持提示槽位常驻布局。
- [ ] 首次加载与 resize 不受布局过渡影响，输入框初始高度按真实宽度测量。

---

## 14. IX-11 外观三态与系统跟随（候选，待人类签署）

> 本节对应 `taste/principles.json` 的 T-015，为 **candidate**；人类签署前只作推导参照，不覆盖约束库。来源：Apple HIG Dark Mode（Auto / Light / Dark）、MDN `prefers-color-scheme` 与 `color-scheme`。

- **T-015 外观三态优先跟随系统**：提供「跟随系统 / 浅色 / 深色」三互斥模式，默认跟随系统；`system` 消费 `prefers-color-scheme` 并监听其变化；显式浅/深色覆盖系统且不被系统变化反转；主题切换只替换调色板（palette），组件结构与推导不变，禁止按组件写 `html[data-theme]` 补丁。

验收补充：
- [ ] 外观设置提供三选且只有一项选中；默认 `system` 的有效主题等于 `prefers-color-scheme` 结果。
- [ ] 模拟系统外观切换时，`system` 模式实时跟随；显式浅/深色不受系统变化影响；切回 `system` 立即解析当前系统外观。
- [ ] 主题切换只改变 palette；recipes/组件层不出现 `html[data-theme]` 组件规则。

---

## 15. IX-12 焦点绘制通道与裁剪容器（候选，待人类签署）

> 来源：WCAG 2.4.7 Focus Visible、WCAG 1.4.11 Non-text Contrast、CSS Overflow `overflow: clip` / `overflow-clip-margin`、Material 3 focus ring（布局外绘制）、Apple HIG Focus rings。生成式求解：`resolveFocusChannel({ ringWidth, ringOffset }) → { reach, clipMarginPx }`。

- **焦点环在布局外绘制，不改宿主几何**：环外扩 `reach = ringWidth + ringOffset`，由 derived token `focus.ring.reach` 表达；禁止用内描边、改变 padding/border/高度或给容器加布局留白来「让环可见」。
- **非滚动裁剪容器必须预留绘制通道**：任何 `overflow: hidden | clip` 且包含可聚焦后代的非滚动容器，都必须用 `overflow: clip; overflow-clip-margin: var(--focus-ring-reach)` 预留环的外扩空间；闭合的 disclosure 仍可保持 `overflow: hidden`，打开后切换到 clip 通道，过渡期间不改变内容几何。
- **滚动容器走内部通道**：滚动容器的裁切边在 padding box，`overflow-clip-margin` 不生效；需要为焦点后代开通道的滚动容器声明 `data-focus-scroll`，由统一规则生成 `padding: var(--focus-ring-reach); margin: calc(var(--focus-ring-reach) * -1); scroll-padding: var(--focus-ring-reach)`，用等量负 margin 保持内容坐标与占位不变（组件可叠加自身既有内边距）。行/项被 sticky 表头等更高绘制层遮住外环时，用行内环层按 derived `width/offset` 复制环的绘制层，只抬环、不抬行内容。
- **结构契约**：需要为焦点后代开通道的容器声明 `data-focus-clip` / `data-focus-scroll`，由 focus/motion 配方统一生成通道规则；结构规则必须位于组件自有 `overflow` 规则之后（同特异性层序），禁止在每个组件上单独写 `padding: 2px` 或 `outline-offset: -2px` 打补丁。
- **检测义务**：测试同时验证计算样式（outline/overflow/clip-margin/scroll-padding）与几何交集（环矩形必须落在祖先 padding box + clip-margin 或滚动通道内），并验证聚焦/失焦前后元素和容器几何不变。

验收补充：
- [ ] derived token 含 `focus.ring.reach`，且等于 `focus.ring.width + focus.ring.offset`；layout 不因焦点出现/消失而变化。
- [ ] 可聚焦元素四边焦点环完整可见（环矩形位于所有非滚动裁剪祖先的通道内），浅色/深色主题一致。
- [ ] 非滚动裁剪容器带 `data-focus-clip` 时生成 `overflow: clip` + `overflow-clip-margin: var(--focus-ring-reach)`；闭合 disclosure 仍裁切且不泄漏。
- [ ] 滚动容器带 `data-focus-scroll` 时生成 derived `padding/margin/scroll-padding` 通道，聚焦滚动后环四边仍在 scrollport 通道内，内容坐标与尺寸不变；sticky 表头等绘制层不遮环。
- [ ] 自动化测试枚举可见可聚焦元素的裁剪祖先并计算几何交集，零违规；包含“其他”展开输入等动态披露场景。

---

## 16. IX-13 可视定位与同地选择（候选，待人类签署）

> 本节对应 `taste/principles.json` 的 T-016，为 **candidate**；人类签署前只作推导参照，不覆盖约束库。依据：P-009 菲茨定律、P-010 热区边界、P-021 识别优于回忆。参考：Material 3 Navigation rail / List、Apple HIG Sidebar、VS Code minimap / overview ruler、Chrome `::scroll-marker` 的可见性与可访问性方向。生成式求解：`resolveAcquisitionIndex({ distancePx, targetWidthPx }) → indexBits`（ID = log2(D/W + 1)，只作同界面比较，不伪造毫秒）。由 `kernel/spec.mjs` 的 `compileSurface` 对声明 traits 的 surface 做消费闭合检查。

- **可见定位面本身是选择入口（同地选择）**：密集信息里的刻度、索引、列表项必须原位可点击/可拖动；禁止只做装饰轨道，把选择推给远处的“目录/概览”按钮再二次定位。指针行程（`resolveAcquisitionIndex`）是 2–3 个方案时的一等比较指标；不得用缩小热区换取视觉密度。
- **热区与视觉尺寸分离**：视觉标记可以窄（如 12–16px 轨道），但命中 strip 必须达到 P-010 热区；按单元序号导航的索引刻度走 IX-14 固定节距阶梯：屏幕边缘方向可用 P-010 的 32px 下限，不把相邻单元合并为 cluster，数量超出时在轨道内部滚动。
- **展开列表贴近 active 锚点**：hover/focus 展开的目录/索引以当前 active 标记或指针附近的轨道为锚，零缝隙贴近锚点；打开后指针从锚点移动到列表项不得穿越大片空白。列表不在打开后重新定位；关闭/宽度变化才重算。
- **双通道可达**：轨道上的每个真实锚点必须是可聚焦按钮（roving tabindex、`aria-current="step"` / 语义化标签），键盘可逐个到达并在列表内同步高亮；hover 展开不是唯一入口（键盘 focus 同样展开，且支持 Esc 收起）。小屏（<900）保留可见的目录入口作为键盘/触摸路径，不强迫精确定位窄轨道。

验收补充：
- [ ] 桌面宽屏下每个可见轨道锚点原地可点击，命中面积 ≥44×44px；点击后内容定位到对应回合，active 状态同步。
- [ ] 索引型刻度按 IX-14 固定节距排列且不合并 cluster；超出一屏时在轨道内部滚动并有边缘渐隐，所有回合仍可逐个定位。
- [ ] hover/focus 在轨道锚点旁零缝隙展开紧凑目录；目录内 active 行高亮；从锚点移动到列表项的路径距离 ≤ 列表高度 + 一个热区，不经过远处入口。
- [ ] 目录打开后内容/视口变化不重算位置；关闭、resize 或展开另一个锚点时才重定位。
- [ ] 轨道锚点为真实可聚焦按钮，支持 Tab/方向键、`aria-current="step"`、Esc 收起；桌面不保留重复的 header 目录入口，小屏保留。
- [ ] 求解/审查报告包含每个声明 `positioned-selection` + `dense-list` 的 surface 的 `resolveAcquisitionIndex` 对比数据与约束消费闭合结果。

---

## 17. IX-14 索引阶梯（候选，待人类签署）

> 本节对应 `taste/principles.json` 的 T-017，为 **candidate**；人类签署前只作推导参照，不覆盖约束库。来源：DSH `TurnNavigator` 源码（fixed-pitch virtual turn rail：10px 节距、band 最大 420px、轨道内滚动、24px 渐隐、pointerInside 时暂停 follow、300×100 预览卡）、ChatGPT / Codex 桌面 prompt rail 截图（紧凑堆叠的 prompt 短横刻度、当前项高亮、hover 预览）、豆包长对话导航公开实现（极简刻度/靠近展开问题目录、当前阅读位置高亮）。生成式求解：`resolveIndexLadder({ count, pitchPx, maxBlockPx, insetPx, availableBlockPx }) → { heightPx, overflow, visibleCount, scrollRangePx, markCentersPx, pointerIndexAt, activeScrollTop }`。

- **阶梯不是小地图**：对话刻度的主意图是按“第 N 回合”快速定位，不是用内容像素比例展示 `scrollHeight`。每个回合占一个固定节距的索引槽，刻度位置只由序号 `i` 决定；`anchorY / scrollHeight` 只能用于计算 active 回合，不得写进 `--turn-y` 或任何刻度坐标。
- **固定节距与有界带**：节距取屏幕边缘方向最小目标 32px（P-010 边缘例外）；轨道最大高度由 `9 × hit-min + 2 × sp-3` 推出（420px），且不得超过所在 stage 可用高度、不侵入 composer。内容高 = `2 × inset + count × pitch`；超过上限时**轨道内部滚动**（隐藏滚动条 + 上下 24px 渐隐），不压缩节距、不合并相邻回合。
- **active 只驱动高亮与 reveal**：active 回合仍按内容滚动判定（最后越过视口底线的回合）；当 active 中心超出轨道无渐隐带时才把轨道滚到居中，指针位于轨道内时暂停自动 reveal，避免刻度在指针下移动。
- **标记语义与命中**：每个回合是一个真实 `button`（宽 44px × 高 32px，屏幕边缘方向按 P-010 放宽到 32px；视觉 tick 10/16×2 居中于 `::before`），`roving tabindex` + `aria-current="step"`；hover/focus/点击共用左侧零缝隙目录 sheet（行高 44px，作为精确/触摸选择面）；小屏（<900）仍保留可见目录入口。
- **禁止**：不得用助手回复长短或 `scrollHeight` 拉伸刻度间距；不得用 cluster 合并回合来掩盖内容坐标映射造成的过密/过疏；不得把轨道做成占满全高、跨过 composer 的 mini-map。

验收补充：
- [ ] 同一会话内改变任一回合内容的长度后，所有刻度中心坐标不变（固定节距）；刻度中心间距恒等于 pitch（误差 ≤0.5px）。
- [ ] `resolveIndexLadder` 返回的 `heightPx / overflow / visibleCount / scrollRangePx / markCentersPx` 与渲染 DOM 几何一致；注入 20+ 回合时轨道高度 ≤ `min(stage 可用高度, 420px)` 且 `scrollHeight > clientHeight` 时出现渐隐。
- [ ] 刻度命中区宽度 ≥44px，屏幕边缘垂直方向 ≥32px；目录行高 ≥44px；真实 `button` + roving tabindex + `aria-current="step"`。
- [ ] 指针在轨道上时滚动正文不会让轨道自动跳动；指针离开后 active 超出可视带时轨道才滚动使 active 可见。
- [ ] hover/focus 目录仍零缝隙贴近当前刻度；点击刻度/目录行跳转到对应回合并同步 active 与 roving tabindex。
- [ ] `lumtract-kernel surface` 对声明 `index-ladder` 的 surface 闭合 P-009 / P-010 / P-021 / P-022，并列出 `resolveIndexLadder` 消费轨迹。
