# Lumtract 推导内核 v2

> 规范在 Markdown / `taste/principles.json`；traits 与 surface 是唯一的消费声明；报告由编译生成，不手填。

## 文件

| 文件 | 运行环境 | 职责 |
| --- | --- | --- |
| `solvers.mjs` | 浏览器 / Node | 硬边界、上下文、全部纯求解器（含 `resolveAcquisitionIndex`）；无 I/O |
| `spec.mjs` | Node | 解析约束表、装载 traits/原则、applicability 路由、`compileSurface`、`buildCoverage`、原则消费校验 |
| `verifier.mjs` | Node | `npm run verify` 实现：设计值断言 + 内核断言 |
| `spec/traits.json` | 规范 | trait → 适用约束（只收录有真实 surface/test 的组合） |

兼容入口：`src/design/generative.mjs` 转发 `solvers.mjs`；`scripts/lumtract-verify.mjs` 只 import `verifier.mjs`。

## 命令

```bash
npm run kernel -- spec
npm run kernel -- coverage --out /tmp/coverage.json
npm run kernel -- surface derivation/lumtract-surface.json --base-dir . --out derivation/lumtract-surface-report.json
npm run brief -- --traits positioned-selection,dense-list
```

- `surface` 退出码：所有适用约束都有可定位消费者 → 0；否则 → 1，并列出 `missingConstraints` / `invalidConsumers`。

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