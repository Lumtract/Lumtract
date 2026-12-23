# ADR-0009：交互响应与转场分栏、WCAG 合规定位与状态/层级基准

| 字段 | 值 |
| --- | --- |
| **状态** | 已接受 (Accepted) |
| **日期** | 2026-12-20 |
| **决策者** | 人类（项目所有者） |
| **方法论版本** | phyt-DNA v1.0 |
| **体系版本锚点** | 约束库 v10.6.0 → v10.7.0（P-004）；推导引擎 v10.4.0 → v10.5.0（§3.4.2）；令牌 v10.0.0-alpha → v10.0.1-alpha |
| **相关** | P-004 / P-005 / P-006 / P-007 / P-010 / P-021 / L-003 / R-001 / R-005 / ADR-0003 |

> 本 ADR 做三件事：① 把 P-004 从“反馈必须 >100ms”改为“首次可感反馈 ≤100ms 的 [ENG] 响应上限”，并把状态转场时长分栏到 P-005/P-006；② 把 WCAG 从“生存权钻石”拆为独立的 [ENG] 合规契约上线硬门；③ 落地交互状态 × 有效反馈 × 布局/展示层级的执行基准（12 张原则卡）。

---

## 1. 上下文 (Context)

阶段 0 事实核对发现三处体系级口径冲突：

1. **P-004 方向写反**：`constraints.md` 原文称“事件间隔 <100ms 感知为同时发生 → 微交互反馈必须 >100ms”。但 NN/g《Response Times: The 3 Important Limits》等交互设计文献的 0.1s 是“响应须在 0.1s 内才感觉即时”的**上限**。原表述把“人脑合并同时事件”的实验现象，误推成了“反馈存在性的下限”。
2. **证据硬度不实**：NN/g 该文是转引 Miller (1968) 与 Card et al. (1991) 的行业综述，不是一手实验文献；把它写成 `[PHYS] 钻石` 属于“陶土冒充钻石”。
3. **WCAG 定位漂移**：`derivation.md §3.4.2` 把“可访问性：WCAG AA”列在“第一优先：生存权（钻石约束不可妥协）”的子树下；而 ADR-0003 已判定 WCAG 条款是 `[ENG]` 合规契约、不是生理钻石（N-020/N-022 因此降为纯陶土）。
4. **实现层债务**：`state-management.md` 要求 `data-state` 与单状态裁决，但 `web-viewer/src` 对 `data-state` 零命中；`lumtact-sessions.css` 存在仅 hover 出现的操作区与 34px 图标按钮；`LumtractButton` 设 `outline: none`、引用未定义的 `shimmer` keyframes；白皮书对它的描述与实现不一致。

## 2. 决策 (Decision)

### 2.1 P-004 重新定义（响应延迟上限，[ENG] 陶土）

- **新陈述**：交互后首次可感反馈须在 **100ms 内**出现，否则用户感到卡顿或“没有反应”。
- **硬度与来源**：`[ENG]` 陶土（行业实证阈值；NN/g 综述转引 Miller 1968 / Card et al. 1991，**待一手文献复核**）。在本项目内作为 L0 上线门禁执行，但不再声称生理钻石。
- **分栏规则**：
  - **响应延迟**（首次可感反馈）：≤100ms — P-004（`[ENG]`）。
  - **状态转场时长**：`dur.press = 120ms`（工程参考）、`dur.state = 200ms`、`dur.enter = 260ms` — 归 P-005 的 200–350ms 舒适窗口；`dur.press` 只作轻量按下过渡，不声称 “>100ms 下限”。
  - **波纹 / 引导总时长**：≤600ms — P-006。
  - **等待阈值**：1s / 10s — P-007（不变）。
- 相应把 `wave.minRadius` 的令牌来源从 `[PHYS: P-004] diamond` 改为 `[ENG: P-004] clay`（保证起手 100ms 窗内可见的工程下限）。

### 2.2 WCAG 定位（合规契约 ≠ 生理边界）

`derivation.md §3.4.2` 的“第一优先”拆为并列的底线双门，**都可以阻断上线，但硬度与来源分开写**：

- **生存权**：`[PHYS]` 钻石 / `[ENG]` 钢铁的生理与物理边界（对比度、闪烁、热区、工作记忆、预测误差）。
- **合规契约硬门**：`[ENG]` 陶土的 WCAG 2.1 AA 等合规条款（含色觉障碍双重编码）。在 Lumtract 项目内作为上线门禁强制执行，但不得写成“钻石”。

### 2.3 交互状态与层级基准（12 张原则卡）

- 交互侧 `IX-01` ~ `IX-08` 与布局侧 `LX-01` ~ `LX-04` 落进 [交互反馈与状态指南](../engineering-guide/interaction/feedback-and-states.md) 与 [布局层级与层叠指南](../engineering-guide/layout/hierarchy-and-layers.md)。
- 关键执行口径：
  - 瞬时意图状态（hover / focus-visible / active / disabled）同一时刻只输出一个 `data-state`，由逻辑层裁决；持久语义状态（selected / error / busy 等）独立属性，不得与瞬时态 Alpha 叠加（R-001 / L-003）。
  - hover 不得是唯一入口（WCAG 1.4.13 + P-021 识别优于回忆 + P-010 热区）。
  - 悬浮详情四档：就地状态反馈 / plain tooltip / rich tooltip·popover / 点击固定详情；关键信息不藏进 hover-only。
  - 标签四型：静态标签 / 可切换 / 动作跳转 / 可移除，各自有明确语义与命中区。
  - 布局层级：融合 = 同义合组；排除 = 异义 / 高风险 / 焦点外退级；渐进披露默认最少、关键不藏、展开不挪格位；层叠顺序 基础内容 < 常驻控件 < popover/tooltip < 模态，不遮触发源。
- 数值边界：Apple HIG、Material 3、WCAG、NN/g 只作 `[ENG]` 参考，不批量照搬 8%/10%/16%、48dp 等外部数值；显示/隐藏延迟待实测后进 token。

### 2.4 LumtractButton 处置

保留为 Storybook 视觉实验组件（不在 `components/index.ts` 导出，不是公开 API）：修复 `focus-visible` 外环、最小 44px 热区、reduced-motion 降级，移除未定义的 infinite shimmer；白皮书按实现改写并指向 `WaveButton` 为交互状态基准组件。完整迁入 `data-state` 协议记为技术债。

**不做什么 (Non-Goals)**：不把 P-004 直接升级为钻石；不把 Apple HIG / M3 / NN/g 数值写进约束库；不改动 N-系列与 WCAG 条款本体；不为新指南新增运行时依赖。

---

## 3. 后果 (Consequences)

1. `constraints.md` v10.6.0 → **v10.7.0**（仅 P-004 行与修订表）。
2. `derivation.md` v10.4.0 → **v10.5.0**（§3.4.2 与修订表）。
3. `tokens.ts` / `lumtact-tokens.css` v10.0.0-alpha → **v10.0.1-alpha**（元数据与 P-004 标注同步，数值不变）。
4. `lumtract-verify.mjs` 与 `constraints.test.ts` 的 `dur-press > 100 [P-004] diamond` 断言不再成立，改为工程阈值分栏断言；推导资产必须 fork 新快照对齐新绑定。
5. 新增两份工程指南作为唯一执行基准；旧指南 `timing-constraints.md` / `state-management.md` 同步口径并挂指针。

### 风险

| 风险 | 缓解 |
| --- | --- |
| P-004 降为陶土后被误读为“100ms 内无反馈也可以” | 约束原文写明项目内为 L0 上线门禁；verify/test 仍断言 `dur-press` 与 `wave-min-r` 工程范围 |
| 100ms 阈值本身缺一手文献 | ADR 明确标注待一手文献复核；找到一手证据前不提升硬度 |
| 新指南与旧指南口径分叉 | 旧指南只留指针与摘要，唯一口径写在新指南，verify 不再复制 C 端说明 |

---

## 4. 参考 (References)

- 阶段 0–1 事实核对与原则卡报告（2026-12-20 对话内交付，未入库）
- Apple HIG：Feedback / Layout / Accessibility（`[ENG]` 参考）
- Material 3：State layers / Tooltips guidelines（`[ENG]` 参考）
- WCAG 2.1：1.4.13 Content on Hover or Focus、2.4.3 Focus Order、2.4.7 Focus Visible（`[ENG]` 合规契约）
- NN/g：Response Times: The 3 Important Limits（转引 Miller 1968 / Card et al. 1991）
- [ADR-0003](ADR-0003-hardness-source-consistency.md)（WCAG 条款作为 `[ENG]` 合规契约）

---

## 5. 后续行动 (Follow-up)

| # | 行动 | 状态 |
| --- | --- | --- |
| 1 | P-004 / §3.4.2 修订 + 版本绑定 + 新快照 fork | ✅ 本 ADR 随附交付 |
| 2 | 12 张原则卡落成两份工程指南 | ✅ 本 ADR 随附交付 |
| 3 | 组件与样式债务修复（sessions / WaveButton / LumtractButton） | ✅ 本 ADR 随附交付 |
| 4 | P-004 的一手实验文献复核（学龄前/成人反应时研究） | ⏳ 待检索 |
| 5 | 悬浮显示/隐藏延迟实测与 token 化；`LumtractButton` 迁入 `data-state` | ⏳ WaveButton 已迁；LumtractButton 与延迟 token 待做 |
| 6 | Storybook 走查与实现修复（preview 重名、44px 热区被裁、按钮对比度、data-state 参考实现） | ✅ 2026-12-20，快照 `lumtract@1.2.0+2026-12-20` |
| 7 | 真实下游 Cellrix Helix 工作台的浮层/焦点差距同步 | ⏳ 待消费方仓库处理（见 §6.2） |

---

## 6. 走查与下游核对补充（2026-12-20）

### 6.1 Storybook 与实现走查修复

- **Storybook 样式入口失效**：`.storybook/preview.ts` 与 `preview.tsx` 重名，Storybook 优先加载前者（仅引入 Tailwind `globals.css`），所有 Lumtact story 裸样式渲染。已删除 `preview.ts`，统一到 `preview.tsx`（引入 tokens / `lumtact.css` / `lumtact-sessions.css`），补 Dark/Light 主题工具栏与深色画布，并新增会话列表 story 覆盖 `lumtact-sessions.css`。
- **44px 热区被裁掉**：`WaveButton` 的 `::after` 撑出 44px，但外层 `.lumtact-ripple-host { overflow:hidden }` 将其裁回 32/40px（实测 `sm` 按钮上方 5px 命中容器而非按钮）。`LumtactRipple` 新增独立裁剪层 `.lumtact-ripple-clip`，host 改 `overflow: visible`；复验 `sm` 热区真实越界命中，波纹仍被限制在按钮尺寸内。
- **按钮对比度失败（WCAG 2.1 AA 4.5:1）**：浅色主按钮白字 on `#2B8CBE` = 3.75:1；危险按钮暗色 3.02:1、浅色 2.45:1。修复：浅色 `--brand-fg` 改 `#06131A`（5.02:1）；新增 `--danger-on-fill`（暗 `#FFD6D1` on `#A81E17` = 5.52:1；浅 `#FFFFFF` on `#B3261E` = 6.54:1）。`lumtact-tokens.css` / `tokens.ts` → **v10.0.2-alpha**；`constraints.test.ts` 增 4 条按钮对比度 `[ENG: WCAG 2.1 AA]` 断言。
- **`data-state` 参考实现**：新增 `src/design/useInteractionState.ts`（纯函数 `resolveInteractionState` + DOM 事件 hook，优先级 `focus > active > hover > default`，`disabled`/`busy` 固定 `default`）及单测；`WaveButton` 消费 `[data-state]`，CSS 的 hover/focus/active 改消费 `[data-state]`（保留 `:focus-visible` 无 JS fallback）。`LumtractButton`、输入框/表格与 `lumtact-sessions.css` 仍为 legacy/fallback。
- **推导资产**：fork 新快照 `lumtract@1.2.0+2026-12-20`，`1.1.0` 标 superseded。
- **未证/遗留**：tokens 注释声称“auto 跟随系统”，但当前 CSS 只有 `:root` 暗色与显式 `light`/`dark`，没有 `@media (prefers-color-scheme)` 实现；Storybook 工具栏暂只提供 Dark/Light 手动切换。

### 6.2 下游消费方核对（Cellrix Helix 工作台，只读，未跨仓修改）

- 真实消费方位于 `Cellrix/cli/src/serve.rs` 内嵌的 Helix 工作台 WebUI（`anaphase-helix` 的 `up --cockpit` 入口指向该生态工作台）；`Cellrix/docs/PLAN-webui-theme.md` 记录其继承 Lumtract 的空间/圆角/热区与 `data-state` 协议，并做过手动 CDP 验证。
- Cellrix 以复制令牌/内联样式方式使用 Lumtact，不直接 import Lumtract CSS 或 tokens：本轮 Lumtract 令牌修复不会自动流入 Cellrix。
- 静态核对（未运行 Cellrix 页面或读屏实测）发现的待同步差距：
  1. `.memtip` hover/focus 显示，但全局 `Escape` 只关闭 `traceMask`，不关闭 `.memtip`（WCAG 1.4.13 可清除）。
  2. `.memtip` 长文本位于 `<button class="memchip">` 内，且无 `aria-hidden` / `aria-describedby`，可能把最多约 1200 字并入按钮可访问名。
  3. `.memtip` `max-height:40vh; overflow:auto` 且不可聚焦，键盘用户无法独立滚动；依赖点击打开 trace 抽屉看全文。
  4. `serve.rs` 注释写 `focus > active > hover`，实现 `_stActive?'active':_stFocus?'focus'` 实际为 `active > focus`，与本指南优先级不一致。

---

`[ALIGN: Lumtract · 水之波光 · 触境] @ v10.7.0（体系版本真相源）`
---

## 6.3 复发与结构收口（v12，焦点环裁剪通道）

- 2026-12-23 同类缺陷复发：单选「其他」展开输入框的 `outline: 2px + offset: 2px` 被 `[data-disclosure-body]` 的 `overflow: hidden` 裁掉顶/左/右三边，只剩底边可见；单测只检查 computed outline，不检查裁剪几何，所以没有拦住。
- 2026-12-20 的 44px 热区被 `.lumtact-ripple-host { overflow:hidden }` 裁掉是同一类错误（绘制/命中区域超出裁剪祖先），当时以独立 clip layer 做了组件级修复，未抽象为结构规则，因此 3 天后以焦点环裁剪形式复发。
- v12 收口：
  - 生成器 `resolveFocusChannel` 求 `reach = ringWidth + ringOffset`，下游 derived token `focus.ring.reach` 驱动 `overflow-clip-margin`；不再手写魔法值。
  - 指南 `IX-12` 要求非滚动裁剪容器声明 `data-focus-clip`，由 recipe 统一生成 `overflow: clip; overflow-clip-margin: var(--focus-ring-reach)`，禁止内描边/改 padding 打补丁。
  - 测试从样式断言升级为几何交集断言：枚举可聚焦元素与非滚动裁剪祖先，验证环矩形 ⊆ padding box + clip-margin；并验证 focus/blur 前后几何不变。
