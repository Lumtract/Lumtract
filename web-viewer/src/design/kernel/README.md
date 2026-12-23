# Lumtract 推导内核 v2

> 规范在 Markdown / `taste/principles.json`；traits 与 surface 是唯一的消费声明；报告由编译生成，不手填。

## 文件

| 文件 | 运行环境 | 职责 |
| --- | --- | --- |
| `solvers.mjs` | 浏览器 / Node | 硬边界、上下文、全部纯求解器（含 `resolveAcquisitionIndex`）；无 I/O |
| `spec.mjs` | Node | 解析约束表、装载 traits/原则、applicability 路由、`compileSurface`、`buildCoverage`、原则消费校验 |
| `verifier.mjs` | Node | `npm run verify` 实现：设计值断言 + 内核断言 |
| `probes.mjs` | Node + 目标页 Chrome | 探针 V-04（必须过，`R-001` steel 来源：声明 token 来源）与 V-05（可商议，`T-005` 候选：状态家族形状通道矩阵，只显形+排序） |
| `spec/traits.json` | 规范 | trait → 适用约束（只收录有真实 surface/test 的组合） |

兼容入口：`src/design/generative.mjs` 转发 `solvers.mjs`；`scripts/lumtract-verify.mjs` 只 import `verifier.mjs`。

## 命令

```bash
npm run kernel -- spec
npm run kernel -- coverage --out /tmp/coverage.json
npm run kernel -- surface derivation/lumtract-surface.json --base-dir . --out derivation/lumtract-surface-report.json
npm run brief -- --traits positioned-selection,dense-list
npm run kernel -- probe --surface <surface.json> --probe V-04 --target <html-or-url> --out /tmp/v04.json
npm run kernel -- probe --surface <surface.json> --probe V-05 --target <html-or-url> --out /tmp/v05.json
```

- `surface` 退出码：所有适用约束都有可定位消费者 → 0；否则 → 1，并列出 `missingConstraints` / `invalidConsumers`。
- `probe` 是三态加不可测量，报告是 `lumtract.probe-report/1`，`verdict` 是唯一判读字段：`must-pass` = 必须过（当前未过，退出 1）；`negotiable` = 可商议（只有 advisory 建议，**不计入通过数**，退出 0）；`pass` = 通过（退出 0）；`incomplete`（缺 Chrome / 缺 binding / selector 0 命中 / 读取失败 / 非法档位声明或覆盖 / 缺 `tierSource` 或来源不一致）→ 2。不要只看退出码。
- 探针绑定写在 surface JSON 的 `probes.<id>`，档位由 kernel 固定：`V-04.tier = 'must-pass'`，`V-05.tier = 'negotiable'`；surface 可重复同值，但不能把可商议提示改写成 `must-pass`/`diamond`（会被拒绝为 `incomplete`）。`must-pass` 禁止意图/品味裁决覆盖，`decisions` 非空即拒绝。汇总字段：`summary.mustPass.{checks,passed,failed}` 只统计必须过；`summary.advisory.{checks,findings,decisions}` 独立统计 advisory，不混入通过数。
- 档位不是手填标记：每个探针配置必须带 `tierSource`（同时兼容 `tier_source`，但不得两者并存），入口按 ADR-0003 / ADR-0004 校验硬度-来源一致性。`must-pass` 必须声明 `constraint`（在约束 registry 可解析的约束 ID）+ `hardness`（`diamond|steel`）+ `source`（来源指针）；`diamond` 的来源指针须含 `[派生自]` 或 `[新原语: 认知架构]`，`[新原语: 实证发现]` 与未分级 `[新原语: X]` 一律拒绝；`steel` 须含钢铁来源；`clay` 不能背 `must-pass`；缺字段、未知约束、硬度与 registry 不一致、硬度-来源不一致都具名 `incomplete`（退出 2），不会产生绿灯。`negotiable` 必须指向 registry 中 `hardness=clay` 的约束，或指向 `taste/principles.json` 中存在的品味候选 `tasteCandidate: T-xxx`（可带 `source` 指针）；无指向、指向钻石约束、未知品味候选均具名 `incomplete`。真正的 `tierSource` 会出现在报告顶层与 `probe.tierSource`，供盲测核对。
- 口径登记（与 `acceptance.taste` 状态无关，不改代码）：① `decision.basis: 'taste'` 只是人类裁决依据标签，不等于品味轴验收；`acceptance.taste.status` 仍是 `未验收`、校准锚点仍是 `UNASSIGNED`、GAP 段落必留，二者不得互相背书。② 上层消费探针结果必须读 `verdict` / `tier`，不能只读 `summary.mustPass.failed === 0`（V-05 单跑时 `mustPass.checks === 0`）。③ `absorbed` / `declined` 只改裁决字段，不改变建议是否存在；裁决字段需带日落/重审语义（本轮只登记口径，不改 schema），避免同一建议永久重复。
- V-04 只检查匹配到的 CSS 声明中 `background` / `border*` / `box-shadow` 是否只引用声明 token，并给出逐条具名改善项；它是**必须过**档的机械轴探针，不是品味签署，也不修改冻结契约包状态。
- V-05 读「同类状态家族的形状通道一致性」：`probes.V-05.prepare` 可声明进入目标态的点击（如 `#searchEntry`），`families[]` 每个家族声明 `id` / `selectors` / `states` / `shapeChannel: 'border-radius'` / `expectedToken`（例如 `--radius-md`）。探针在真实 Chrome 用 `CSS.forcePseudoState` 与 `data-selection-state` 读 `base` / `hover` / `focus-visible` / `selected` 四态的四角半径矩阵，与 `expectedToken` 解析值比对，输出 `families[].selectors[].matrix`、按状态/覆盖元素数排序的 `ranking` 与独立的 `advisories` / `improvements`（`violations` 恒为空）；它是**可商议**档，只显形+排序，不改目标文件，不计入 `mustPass` 通过数。每条 advisory 带 `decision: { owner: 'human', status: 'pending'|'absorbed'|'declined', basis: 'intent'|'taste'|'unspecified'|null, note, decidedBy?, decidedAt? }`；用户裁决写在 `surface.probes.V-05.decisions.<advisory-id>`，只改字段，不改变建议是否存在。探针源码只读、不代写裁决：`status` 缺省是 `pending`；`absorbed` / `declined` 必须同时带 `decidedBy`（谁）、`decidedAt`（何时，ISO 日期/时间）与 `basis`（依据），缺任一项具名 `incomplete`，不能由 agent 代填让报告变干净。`resolvedDecisions` 只表示历史裁决可追溯，不等于已签署或品味通过。缺 prepare 点击、selector 0 命中或 token 缺失均具名 `incomplete`。`summary.stateCells` 是矩阵读数，`declarationsChecked` 是同值别名。建议被修掉后，surface 里保留的 `absorbed`/`declined` 历史裁决不再阻塞通过，而是移入报告顶层 `resolvedDecisions`；悬空 `pending` 或格式非法的裁决 id 仍返回具名 `incomplete`。

## Surface spec

```json
{
  "schema": "lumtract.surface/1",
  "id": "dsh.intent-workbench",
  "version": "13.0.0",
  "traits": ["positioned-selection", "dense-list", "overlay-pane", "focus-field"],
  "constraints": {
    "P-009": {
      "consumers": [
        { "kind": "solver", "ref": "resolveAcquisitionIndex" },
        { "kind": "contract", "ref": "IX-13" },
        { "kind": "test", "ref": "derivation/tests/pointer-locality.mjs" }
      ]
    }
  }
}
```

消费者 `kind`：`solver` / `guide` / `contract` / `test` / `audit` / `artifact` / `surface`。
`guide` / `contract` 的 `ref` 必须在交互指南文本中可定位（如 `IX-13`）；`test` / `audit` / `artifact` / `contract` 在传入 `--base-dir` 时必须是存在的文件。

## 错误语义

- 未知 trait、空 traits、未知约束 → `unresolved`；
- 适用约束缺少 consumers 或 consumers 为空 → `missingConstraints`；
- consumer 引用不可定位 → `invalidConsumers`；
- active 原则缺少 consumers → verify 阻断，`npm run taste -- sign` 直接拒绝；
- 未被 solver 消费的约束在 `coverage` 中诚实列为 gap，不阻断，但不得在具体 surface 中被跳过。