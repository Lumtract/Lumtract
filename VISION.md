# VISION · Lumtract 的种子

> 我是谁，我在哪，去哪里。只在判断方向性时加载。
> 状态：`active`（2026-12-20 · Accountable 人类签署；Agent 起草，AI 只有提议权）
> 证据等级：每个结论须标 `measured` / `research-backed` / `unverified`；`unverified` 不得写成事实。
>
> **对齐链拆三条**（更正 2026-12-13 · Accountable 人类裁定）：
> · **方向**（长成什么）→ **本文件**。`VISION.md` 是**宿主**的种子（模板根受管文件，adopt 时由宿主写自己的方向），**不改**；
> · **元方法自方向** → `Jasonmilk/phyt-DNA` 的 **`VISION_self.md`**（phyt-DNA 自己是什么：工人手里的水平仪 / 激光网格，**不是考官**、不是第二份 VISION、不判读）；
> · **方法/血统**（怎么长）→ `Jasonmilk/phyt-DNA` 的 **v2** 分支（default；v1 仅历史存档）。
> **生态合拢方向**：phyt-DNA `VISION.md` 指明归生态仓 `helixECO/center` 目录；本仓未登记该锚 ⇒ `unverified`，待人类指定，此处不编造。
>
> **触发信号（什么情况下你应该想起这份种子）**：判断方向性时加载 —— 新增/改动一个设计值前、把某个 [GENE] 形态说成本质前、准备固化阈值或加 hook 前、裁决链冲突或写例外审批前。
> 依据 `VISION_self.md` §7「通用能力的按需可用」：**成立判据不是"被写出来了"，而是"在需要的时刻被消费了"**；**通用 ≠ 被消费**。本文件是**投影 + 指针**，不是第二事实源；删掉指针后若还能独立工作 ⇒ 已违反事实单源。

---

## 序 · 两粒种子，不是两个名字没改全

**Lumtact**：水之波光 · 触境，设计推导法。公理 → 约束库 → 推导方法 → 实例档案；它定义"正确"，无色、无风格，只输出硬边界与推导协议。
**Lumtract**：把目的推导成设计值的机器 —— 图谱生成 / 约束校验 / 审计。它**不产生理念**，只让理念成为可验证、可审计的产物。

水没有光，是虚空；光没有水，是无处落脚的射线。推导器的职责，是让光落在可追溯的位置上。

## 一 · 方向（去哪里）

把「每一个设计值都可以被追溯到一条经过验证的目的、一组被诚实的约束、一次清晰的冲突裁决、一个明确的来源标注」从人的自律，变成机器可读、可质疑、可推翻的结构。

- **意图**：Agent 读到代码，就读到语义。`tokens.ts` 每个值带 `source / constraints / why / hardness`；stories 的 docs 块写版本推翻史。
- **规则而非动效**：「果，从因的那个位置长出」—— 起始 ≤100ms 必须可见（P-004，`[ENG]` 响应上限）、并发有上限（R-001）、闲置时停止（R-003 / D-002）。三条边界缺一即退化为装饰。
- **品味 = 可被领域共识检验的判断力**，不是个人偏好、不是装饰。品味不靠 AI 自行判断，靠人类写下的契约被检查；无 GAP 段落的验收不成立。

## 二 · 边界（不做什么）

| 不做 | 为什么 |
|---|---|
| 把 [GENE] demo 皮肤（暗色、圆角、水蓝、微光、有机形态、深海发光）写成方法本质 | 违反卷一附录 v1.1；方法是无色无风格的 |
| 把工程手段冒充约束 | 11 项工程阈值是达到钻石约束的手段，不是约束本身 |
| 固化未经证实的起点 | 所有 [PURPOSE] 为临时值；`verify.mjs` 明写「尚未固化」；卷一公理四：目的是第一推动 |
| 用「全部通过 123 / 123」当绿侧证据 | 绿集合无 fixture = UNMEASURED；须 `pass + alive`，探针报两个世界 |
| 手打自证 ✅、印会腐烂的快照数字 | 自证行由生成器计算；活读数由命令给出 |
| 默认全量刷新/轮询、平铺 | 按需；层次是功能分组的外部化 |

**删除测试**：删掉任一元素后，意图仍可被外部识别且功能仍完整 → 通过。克制作用于意图与功能已完成判断之后的冗余，不是先验极简。

## 三 · 主流资产与唯一源（事实单源 · 有主 · 变更审批由 Accountable 人类指定）

| 资产 | 事实源 | 它隐藏的变化决策 |
|---|---|---|
| 6 个组件：WaveButton / BreathInput / EdgeVeilTable / Ripple 实验台 / Tier 降级阶梯（`Lumtact` 组 5 个）+ LumtractButton（独立 `Lumtract/Button` 组） | `web-viewer/src/components/**/*.stories.tsx` + `*.tsx` | 每个组件验证一组约束（P-010、P-004、P-019、P-014、帧率探针），不是六个皮肤；LumtractButton 为 Storybook legacy 实验组件，已补 44px 热区、focus-visible 外环与 reduced-motion，迁入 `data-state` 记为 `[DEBT]` |
| 底层基础件：`LumtactRipple.tsx` / `useTier.ts` / `lumtact-tokens.css` / `tokens.ts` / `contrast.ts` / `css-scan.ts` | `web-viewer/src/components/`（`LumtactRipple.tsx` / `useTier.ts`）· `web-viewer/src/design/`（`lumtact-tokens.css` / `tokens.ts` / `contrast.ts` / `css-scan.ts`） | 令牌单一事实源；CSS 与 TS 同源，不得各自漂移 |
| 四卷 + 索引 + 证据 + ADR | `web-viewer/public/docs/` · `adrs/` · `engineering-guide/` | 知识从上往下流，质疑从下往上流；实例永不反向修改公理 |
| 知识图谱数据 | `dag-generator` 扫描 docs → `dag-manifest.json` | 引擎生成，不手抄；路径基于当前工作目录解析 |
| 三道关卡 | `lumtract-verify.mjs`（187 钻石/钢铁阻断 + 11 工程阈值仅警告）· `vitest` · `next build` | 谁都替代不了谁：实测 rowKey 泛型逆变错误只有 build 抓到 |
| 架构层 | Rust `dag-generator` · `api-server` · Next.js 16 `web-viewer` · Storybook 10 | 数据驱动视图；模块边界 ≠ 部署边界 |

跨边界默认**契约复用**；升实现复用需三同（同变化轴、同所有权、同生命周期）齐；状态共享仅单源且经契约。解耦优先于复用；事实单源 ≠ 共享实现。

## 四 · 版本绑定（如实登记，不擅自统一）

`system-summary.md` 要求实例档案声明依赖的体系版本，且约束库升级 ⇒ 依赖实例档案需复审。

版本锚点语义见 `ADR-0000 §2.5 #4`：ALIGN 行 `@ v<版本>` 一律指**体系版本真相源**（spec/code 版本）。各卷文档头另带卷内版本（哲学 / 约束库 / 推导引擎 / tokens.ts 各自声明），与体系版本并存属**已登记漂移**：是否统一、以哪一卷为准，`unverified` 由人类签署者裁定；Agent 不改版本字符串。

读数只印命令、不抄数字（见 §八「活读数」）。

## 五 · 裁决、覆盖与证据

- **链-1**（凭什么信）：实践 > 前沿 > 推演；借鉴 = 来源、差异、缺口，三者缺一不可；推演用则标「未验证」。
- **链-5**：意图 > 克制 > 一致 > 层次 > 精确。**链-2**：运行事实 > 确定性 > 事实单源 > 解耦 > 复用 > 按需 > 极致节能。**链-6**：必要性 > 可靠性 > 体验完整性 > 工程优雅 > 极致节能。
- **覆盖不是改优先级，是走例外审批**：可观测触发条件、人类确认、补偿控制、日落日期、风险接受、回退条件、收窄可自动触发而扩大必须人工批准。记录：被覆盖原则、依据、补偿控制、替代策略、上下文参数、人类签署者、日落日期、回退条件。
- 同构实证（`measured`，来自 phyt-DNA `ADR-20261023-override-must-carry-six-elements` 的 `origin`）：该闸门明确记「吸收 JM-Zen 例外审批六要素」，并拒绝 Agent 自批、拒绝逾期日落、拒绝给自己续期 ⇒ 本哲学与该元方法同源，非新造概念。
- 每个结论标证据等级；`unverified` 不写入 DNA。自证行由生成器捕获自己的输出并 grep 必需段，缺段打印 ✗ 且写在 head 里 —— **缺席必须能说出自己的名字**。完整机制 ≠ 生产验证。

## 六 · 执行（按需 > 极致节能）

- **按需**：加载、计算、渲染仅由显式触发驱动；触发条件显式可验证；不可逆决策延迟到信息足够时。先读 `PLAN.md` 确认当前阶段，其余卷按任务关键词加载，绝不全量。
- **极致节能**：满足可靠性、确定性与体验完整性前提下单位产出资源消耗最小化；每个交付/变更节点有预算且可阻断；强度指标 + 总量趋势**双报告**，总量未降不得声称节能成功；高杠杆优先；空闲/低载消耗成比例下降；降级显式、可配置、可回退。
- 代码是负债，行为是资产；新写前依次问：能否删除 / 外置 / 复用。
- **W0 铁律**：零脚本，先手工做一次真实任务并 log；没有真实数据就写脚本 = 猜哪些闸门值得存在。固化的前提是约束已被充分质疑。

## 七 · 待人类签署（Agent 不得自填）

1. Accountable 人类签署者、命名/模式权威源、变更审批人。
2. 品味契约：允许的变体、必需状态、禁止的组合、可访问性保证、加权命名轴**权重**与**校准锚点**。
3. 精确项的边界阈值（发生概率 × 后果严重性）、加载与资源预算、对齐版本号、`revisit-on`、例外审批日落日期。
4. 生态方向锚（`helixECO/center`）是否登记；`VISION.md` 在 `web-viewer/public/docs/navigation.md` 增设入口的时机。

## 八 · 活读数（印命令，不印数字）

```bash
node web-viewer/scripts/lumtract-verify.mjs   # 三道关卡之一，零依赖
npm run test                                  # vitest
npm run build                                 # next build（唯一抓类型）
# 版本读数（只跑命令，不抄数字）
grep -n 'v10\.' web-viewer/public/docs/philosophy.md web-viewer/public/docs/constraints.md web-viewer/public/docs/derivation.md web-viewer/src/design/tokens.ts
grep -rn '@ v10\.' web-viewer/public/docs/adrs/ README.md | tail -5
# 方法侧（phyt-DNA checkout）
bash tools/validate.sh --index                 # 查重：一行为一 gate，引擎生成
bash tools/validate.sh --probe-all
bash tools/check-pool.sh                      # 全池，补 timing: post 盲区
bash tools/ci-local.sh                        # 重放 CI，不假设
```

Anything you cannot run, you cannot claim. 声明但缺失的步骤是 marked skip（exit 4），不是静默通过。

---

修订：2026-12-20 · 修 4 处事实（§三 组件表补 LumtractButton、路径分列 components/ 与 design/；§四 版本数字表改活读数命令、权威锚改引 ADR-0000 §2.5 #4；§七 `docs/INDEX.md` → `navigation.md`）；状态 proposed → active（人类签署）。