# ADR-0010：推导内核 v2 —— 从“文档旁路脚本”改为“规范装载 + 适用性路由 + 消费闭合”

| 字段 | 值 |
| --- | --- |
| **状态** | 已接受 (Accepted) |
| **日期** | 2026-12-23 |
| **决策者** | 人类（项目所有者）；AI 提议 |
| **方法论版本** | phyt-DNA v1.0（基线 → 规范 → 迁移 parity → 单次切换） |
| **体系版本锚点** | 约束库 v10.7.0 / 导航约束 v10.4.0 / 推导引擎 v10.5.0 / 令牌 v10.0.2-alpha（本轮不改版本号，仅替换推导实现） |
| **相关** | P-001 / P-009 / P-010 / P-021 / N-014 / N-021；T-016；IX-13；ADR-0009 |

## 1. 上下文

上一轮 v12 暴露出反复“打补丁”的结构性原因：约束与品味原则写进了文档，却没有成为可执行消费者。具体事实：

- `P-009`（菲茨定律）只有文字，没有 solver / verify / audit 消费者；
- `taste/principles.json` 全部是 `candidate`，候选原则按政策不能约束结构，`entries` 也没有消费者字段；
- DSH 的 `derivation/` 是本地手写 tokens/recipes/audit，每轮人工补 `intent-confirmation.md`、`derived.json` 与测试，audit 只能检查“已经写过的 intent 有没有消费者”，无法自动发现“新表面漏问 P-009”；
- 旧 `lumtract-brief` 只打印原则文本，不回答“哪些约束适用、消费者是谁、哪里还是 gap”；
- 旧 `lumtract-verify.mjs` 内联了一份颜色数学镜像，与 `color.mjs` 有漂移风险；
- 若再加一层手填 `consumer-map`，会出现第四本并行账本，仍然靠人记得更新。

大厂/前沿的共同点不是再加一个文档，而是把约束变成编译器可消费的输入：Material 3 的 color system 用角色与求解生成令牌；Adobe Spectrum 把 token 作为可被组件消费的单一源；Salesforce SLDS 2 用 style hook 让主题替换不碰组件；Shopify Polaris 用 stylelint 规则把“建议”变可执行检查；DTCG Resolver 2025.10 把 token 解析定义为可组合、可覆写的求解链。Lumtract 需要同构的内核：**规范是源，traits 决定适用约束，surface 声明消费者，编译器自动闭合，缺口显式失败/标 gap**。

## 2. 决策

### 2.1 内核分层（`web-viewer/src/design/kernel/`）

1. **`solvers.mjs`（浏览器安全，无 I/O）**：三类硬边界 `BOUNDARIES`、上下文求解、`resolveTargetSize` / `resolveConcentricRadius` / `resolveTextScale` / `resolveContrastRequirement` / `solveForeground` / `resolveFocusChannel`，以及新增 `resolveAcquisitionIndex({distancePx, targetWidthPx}) → indexBits`（ID = log2(D/W + 1)，只作同界面比较，不伪造毫秒）。每个返回值带 `trace`；未知输入显式 `unresolved`。
2. **`spec.mjs`（Node-only）**：
   - 直接解析原 `constraints.md` 与 `constraints-navigation.md` 的表格行，生成 65 条结构化约束 registry（不复制内容，不建第二账本）；
   - 装载 `kernel/spec/traits.json` 与 `taste/principles.json`；
   - `resolveApplicableConstraints(traits)`：traits → 适用约束集合；未知 trait 显式 unresolved；
   - `compileSurface(surfaceSpec, {baseDir})`：surface 声明 traits 与每个适用约束的消费者（solver/guide/contract/test/audit/surface），缺失/空/不可定位 → unresolved 并列出 `missingConstraints` / `invalidConsumers`；
   - `validatePrincipleConsumers`：active 原则（以及带 consumers 的 candidate）必须有真实消费者；`taste sign` 在签署前调用同一闸门；
   - `buildCoverage()`：自动生成 solver 消费、gap、active/candidate 原则消费账本。
3. **`verifier.mjs`（Node-only）**：原 `lumtract-verify.mjs` 的实现迁入内核，颜色数学改为直接 import `../color.mjs`；保留全部既有设计值/导航/推导资产/品味原则断言，并新增内核组（规范可解析、registry/traits/solvers 引用一致、65 条约束完整、active 原则消费闭合）。用户脚本 `scripts/lumtract-verify.mjs` 变为一行薄壳。
4. **兼容适配器**：`generative.mjs` 改为 `export * from './kernel/solvers.mjs'`，既有 TS/组件 import 不动；`lumtract-brief.mjs` 改从 `kernel/solvers.mjs` 取 solver，并新增“§7 推导内核 v2 · 消费账本”，可带 `--traits` 与 `--surface/--base-dir` 打印适用约束与闭合结果；`lumtract-kernel.mjs` 提供 `spec / coverage / surface` CLI。
5. **新原则与契约**：
   - `T-016` 同地选择与指针行程优先（candidate），已声明 4 个消费者：solver `resolveAcquisitionIndex`、contract `IX-13`、surface `dsh.intent-workbench`、test `derivation/tests/pointer-locality.mjs`；
   - 交互指南新增 `IX-13 可视定位与同地选择`，写明可点击轨道、44px hit strip、cluster、贴近 active 锚点、双通道可达与验收项；
   - traits 只收录 5 个有真实组合的组合（`positioned-selection` / `dense-list` / `overlay-pane` / `focus-field` / `disclosure`），新 trait 必须同时新增 surface 声明与验证义务。

### 2.2 错误与覆盖语义

- **不静默通过**：surface 有适用约束却无消费者 → `unresolved`，CLI 退出码 1；原则签署时 consumers 未闭合 → 拒绝签署。
- **不假装全覆盖**：没有 solver 的约束在覆盖账本里诚实计入 61 条 gap；具体表面通过 trait + guide/contract/test/audit 消费者闭合，而不是给全部约束编造 solver。
- **单一事实源**：约束正文仍在 Markdown；原则仍在 `taste/principles.json`；traits 在 `kernel/spec/traits.json`；surface spec 是消费声明而非规范副本；报告由编译产生，不手填。

### 2.3 迁移与切换（一次批量完成，符合 phyt-DNA 执行纪律）

1. R0 冻结基线：verify 266/266、vitest 86/86、DSH audit 91/91；DSH 全量浏览器测试发现 1 项既有的主题切换断言失败（待单独归因，不归因 v13）。
2. R1 定义内核规范：traits / surface schema / consumer closure / 错误语义 / T-016 / IX-13。
3. R2 实现内核并迁移：新增 kernel 文件与测试；旧 `generative.mjs` 与 `lumtract-verify.mjs` 改薄壳；brief/taste 接入；全部一次性切换，不保留两套并行的消费检查。
4. R3 用新内核落地 DSH v13：DSH `derivation/lumtract-surface.json` 声明 `positioned-selection + dense-list + overlay-pane + focus-field`；`compileSurface` 报告写入 `derivation/lumtract-surface-report.json` 并由 `audit.mjs` 读取；v13 轨道与面板实现同时作为第一张验收 fixture。
5. R4 快照与交付：源哈希清单纳入内核规范文件后 fork `lumtract@1.5.0+2026-12-23`，重生成文档索引，更新测试报告与证据，提交 Lumtract；DSH v13 本地构建交付，不发布线上。

**不做什么**：不推倒 Next/Storybook 运行时；不删除约束原文；不把 Apple/Material 的具体数值搬进约束库；不新增手填 consumer-map；不为了 v13 修改 DSH 业务内容。

## 3. 后果

1. `web-viewer/src/design/kernel/` 成为推导内核唯一实现；旧脚本保留路径但只做兼容/编排。
2. verify 断言的“设计值层 + 内核层”合计增加；`npm test` 新增 `kernel.test.ts` 与 P-009 solver 测试。
3. 未签署原则仍为 candidate；`sign` 命令现在会先检查 consumers，未闭合直接拒绝（人类闸门 + 消费闸门）。
4. 后续新增表面/主题若声明了 traits 却没有消费适用约束，编译/审查会在产物层失败，而不是等用户点名。
5. 快照 1.4.0 的输入哈希会因内核文件加入源清单而漂移，R4 通过 fork 1.5.0 对齐；历史快照保持 superseded/stale，不改写历史。

### 风险

| 风险 | 缓解 |
| --- | --- |
| traits 映射过粗，变成新的“万能标签” | 只收录有真实表面与测试的组合；新 trait 必须在 surface spec 中闭合，并在 kernel 测试/审计中引用 |
| consumer 声明变成形式主义（随便填 ref） | `guide/contract` 校验交互指南中存在；`test/audit` 在 `--base-dir` 下校验文件存在；DSH audit 进一步校验报告 resolved 与测试运行 |
| 61 条 gap 造成“怎么这么多未消费”的观感 | 简报诚实列出 gap 数量并说明不阻断；具体表面按 traits 只承担真正适用的约束，避免为凑数造 solver |
| 旧快照绑定的输入哈希变化 | R4 fork 最新快照并更新 DSH provenance，不手改旧快照 |

## 4. 参考

- Material 3 color system: https://m3.material.io/styles/color/system/how-the-system-works
- Adobe Spectrum design tokens: https://spectrum.adobe.com/page/design-tokens/ ；https://opensource.adobe.com/spectrum-design-data/articles/understanding-spectrum-tokens/
- Salesforce SLDS 2 style hooks: https://developer.salesforce.com/docs/platform/lwc/guide/create-components-css-slds1-slds2.html
- Shopify Polaris stylelint: https://polaris.shopify.com/tools/stylelint-polaris
- DTCG Resolver 2025.10: https://www.designtokens.org/tr/2025.10/resolver/
- phyt-DNA VISION / PLAN / EXECUTION-DISCIPLINE（本仓方法论来源）