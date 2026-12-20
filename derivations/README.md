# derivations · 推导快照（判例库）

> 约束库是法条；推导快照是判例；`taste/principles.json` 是要旨。
> 快照只作参照（precedent），**不是**约束源。新主题永远从当前约束库重新推导。

## 文件

- `INDEX.json` — 快照索引（id / 主题 / semver / 推导日期 / 状态 / 输入版本 / 路径）
- `<theme>@<version>+<date>.json` — 判例快照（schema: `lumtract.derivation-snapshot/1`）

## 快照结构

| 区块 | 内容 |
|---|---|
| 身份 | `id` `theme` `version`（semver）`derived_at`（YYYY-MM-DD）`status`（active / stale / superseded）`supersedes` `parents` |
| `inputs` | 绑定的内核版本（philosophy / constraints / constraints_navigation / derivation / tokens）+ `sources_sha256`（文件哈希，用于漂移检测） |
| `purpose` | 目的档案与权重 |
| `decisions` | QOC：question / context / criteria / options（含被否方案）/ chosen / rationale / debt / source |
| `tokens` | DTCG 2025.10 令牌：`$type` `$value` `$description` `$extensions.com.lumtract.derivation`（source / constraints / hardness / why / inherit） |

## 命令

- 生成或刷新快照（用当前 `tokens.ts` 与文档重算 `inputs` + `tokens`，保留手写 curation）：
  `node web-viewer/scripts/lumtract-derive.mjs --refresh derivations/<file>.json`
- 一致性检查（不改文件）：
  `node web-viewer/scripts/lumtract-derive.mjs --check derivations/<file>.json`
- 全量校验（含快照结构与引用断言）：
  `node web-viewer/scripts/lumtract-verify.mjs`

## 规则

- **旧快照不可变**：新推导写新文件，`supersedes` 指旧 id；输入漂移时在 INDEX 与该快照 `status` 标 `stale`，或出新快照。
- **新主题设计流程（4R）**：读 `taste/principles.json` + 相关快照作参照（Retrieve）→ 从当前约束库重新推导（Reuse）→ 按新目的修正（Revise）→ 产出新快照并把跨案例成立的规则写进 `taste/principles.json`（Retain）。
- **晋升门槛**：品味原则先进 `candidate`；有钻石/钢铁依据或在 ≥2 份真实快照成立、经历一次外部证伪、人类签署后才 `active`。AI 只有提议权。
- `inherit: false` 的令牌（纯 GENE 风格，如水蓝三档缓动）不默认带入新主题。