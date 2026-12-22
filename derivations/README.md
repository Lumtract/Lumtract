# 推导资产指南 · 判例快照与品味原则

> 约束库是法条，推导快照是判例，品味原则是裁判要旨。
> 快照与原则**只作新主题设计的参照（precedent），不是约束源**；约束库（`constraints.md`）仍是唯一事实源。
> 本文件是 `derivations/` 与 `taste/` 的**唯一使用指南**；Agent 协作约定见根目录 `AGENTS.md`。

## 目录

| 路径 | 是什么 |
|---|---|
| `derivations/INDEX.json` | 快照索引（id / 主题 / semver / 推导日期 / 状态 / 输入版本 / 路径） |
| `derivations/<theme>@<version>+<date>.json` | 判例快照（schema `lumtract.derivation-snapshot/1`） |
| `taste/principles.json` | 品味原则池（schema `lumtract.taste-principles/1`，含 policy） |
| `web-viewer/scripts/lumtract-{derive,brief,taste,verify}.mjs` | 工具脚本（零依赖） |

## 常用命令（根目录执行）

| 目的 | 命令 |
|---|---|
| 开新主题前看「设计简报」 | `npm run brief`（默认 stdout，可 `-- --out <路径>` 另存；`-- --snapshot <id>` 指定快照；`-- --project … --preference …` 生成意图确认表上下文，`-- --appearance light --contrast more --text-scale 1.2` 指定求解上下文） |
| 看原则池 | `npm run taste -- list` |
| 人类签署原则（candidate → active） | `npm run taste -- sign T-001 --by "你的名字"` |
| 查快照是否漂移 | `npm run derive:check`（检查 active；superseded/stale 跳过）或 `npm run derive:check -- <id\|路径>` |
| 刷新快照机械部分 | `npm run derive:refresh -- <id\|路径>`（仅脚手架/无漂移快照；完整且漂移需 `--force`） |
| 派生下一版快照 | `npm run derive:fork -- <id> --version 1.1.0 --date YYYY-MM-DD`（自动维护 INDEX / supersedes） |
| 全量校验 | `npm run verify`（另两道关卡：`npm test`、`npm run build`） |

## 场景 1：开始设计新主题（4R）

1. **Retrieve**：`npm run brief`。先看 §0「意图确认表」——建议列由 `web-viewer/src/design/generative.mjs` 的边界/上下文/求解器算出，人只确认优先级、重要度、锁定；再看原则（active 优先，candidate 仅参考）、可继承令牌、QOC 裁决摘要（含被否方案与负债）。
2. **Reuse**：`inherit: true` 的令牌可作起点（仍需按新主题重新确认）；`inherit: false` 的 GENE 风格不默认带入。
3. **Revise**：从当前约束库重新推导，不把旧快照当约束源。
4. **Retain**：产新快照：
   - 复制最新快照为 `derivations/<新主题>@1.0.0+<日期>.json`
   - 改 `id` / `theme` / `version` / `derived_at` / `supersedes` / `parents` / `purpose` / `decisions` / `revisit_on`；`inputs` 和 `tokens` 留 `{}`
   - `npm run derive:refresh -- <新快照>`（自动填写版本元组、源文件哈希、DTCG 令牌）
   - 在 `derivations/INDEX.json` 的 `snapshots` 加一条（`inputs` 填 5 个版本字段）
   - `npm run verify`
   - 跨主题成立的新规则 → 以 `candidate` 追加到 `taste/principles.json`

## 场景 2：审阅与签署品味原则

- 查看：`npm run taste -- list`
- 签署（必须由人类作出）：`npm run taste -- sign T-001 --by "你的名字"`；脚本写 `status: active`、`signed_by`、`signed_at` 并自动跑 verify。
- 晋升门槛（policy 已写入 JSON）：有钻石/钢铁依据，或在 ≥2 份真实快照成立；经历一次外部证伪/反例检验；人类签署。
- **AI 只有提议权：AI 不得自行把 candidate 改为 active，也不得代填 `signed_by` / `signed_at`。**
- 失效原则不改删原文：`status: retired`，并在 `revisit_on` 写原因。

## 场景 3：约束或 tokens 变更后

- `npm run derive:check` 会列出漂移的字段与文件，并给处理建议；历史快照（`superseded` / `stale`）按设计不可变，不参与当前漂移检查。
- 处理：旧快照标 `status: "stale"`（INDEX 同步），或派生新快照 `npm run derive:fork -- <id> --version <next> --date <date>`（旧快照自动标 `superseded`）。
- `npm run verify` 的「输入哈希一致」是 clay 警告：不阻断，但必须处理。
- 快照 `tokens` 由 `npm run derive:refresh` 从 `tokens.ts` 生成，不手改。

## 快照结构速查

| 区块 | 要点 |
|---|---|
| 身份 | `id` `theme` `version`（semver）`derived_at`（YYYY-MM-DD）`status`（active / stale / superseded）`supersedes` `parents` |
| `inputs` | 版本元组（philosophy / constraints / constraints_navigation / derivation / tokens）+ `sources_sha256`（8 个源文件） |
| `purpose` | 目的档案与权重 |
| `decisions` | QOC：question / context / criteria / options（含被否方案）/ chosen / rationale / debt / source |
| `tokens` | DTCG 2025.10：`$type` `$value` `$description` `$extensions.com.lumtract.derivation`（source / constraints / hardness / why / inherit） |

- `inherit`：纯 GENE 风格 → `false`；其余 → `true`（可作起点，仍需新主题确认）。
- `hardness`：diamond / steel / clay，语义与约束库一致。
- 旧快照不可变（只允许改 `status`）；新版本用 `supersedes` 串联；`superseded` 快照 `--refresh` 会被拒绝。