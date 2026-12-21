# AGENTS.md · 给在本仓库工作的 AI Agent

本文件只放**入口与红线**；细节都在唯一事实源里，不要另起炉灶。

## 先读什么（按顺序）

1. `README.md` — 项目地图与三道关卡（verify / vitest / build）
2. `VISION.md` — 当前架构视图（active）
3. `derivations/README.md` — 推导资产（判例快照 + 品味原则）的**唯一使用指南**

## 设计 / 推导任务

- 开始新主题或改设计前：先跑 `npm run brief`，以「品味原则 + 可继承令牌 + QOC 裁决」为养料，再按当前约束库重新推导（4R：Retrieve → Reuse → Revise → Retain）。
- **唯一事实源**：约束在 `web-viewer/public/docs/constraints*.md`；令牌原值在 `web-viewer/src/design/tokens.ts`。快照的 `tokens` 是生成物（`npm run derive:refresh -- <快照>`），不得手改。
- 旧快照不可变：新增推导用 `npm run derive:fork -- <id> --version <next> --date <YYYY-MM-DD>` 或新建快照文件；旧快照只允许改 `status`（stale / superseded）。
- `inherit: false` 的 GENE 令牌不默认带入新主题。

## 交互 / 布局改动（唯一基准）

- 状态、反馈、悬浮四档、标签分型：先读 `web-viewer/public/docs/engineering-guide/interaction/feedback-and-states.md`。
- 融合 / 排除 / 渐进披露 / 层叠遮挡：先读 `web-viewer/public/docs/engineering-guide/layout/hierarchy-and-layers.md`。
- 对话工作台语义角色（link / tag / hashtag / inline code / code block / highlight / status / 墨色 / 表面）：先读 `web-viewer/public/docs/engineering-guide/tokens/conversation-workbench-semantics.md`；token 值在 `lumtact-tokens.css` 与 `tokens.ts#workbench`（`--wb-*`），由 `workbench-tokens.test.ts` 守卫 CSS↔TS 一致与对比度。不要用旧 `--blue` / `--selected` / `--dim` 充当角色；静态 tag 不得加 hover/手型；长度类（33/24/141/22/760/792 等）是 feature-local，不擅自升全局 token；`0.5px/1px` 线宽与 D-003 的冲突未决，不得写成已合规。
- 口径来由：`web-viewer/public/docs/adrs/ADR-0009-response-transition-wcag-and-states.md`（P-004 为 `[ENG]` 响应上限 ≤100ms，不是 >100ms 下限；WCAG 是 `[ENG]` 合规硬门，不叫钻石）。

## 品味原则（人类闸门 · 红线）

- AI 只能提议 `candidate`；**禁止**自行把 `candidate` 改为 `active`，**禁止**代填 `signed_by` / `signed_at`。
- 人类签署：`npm run taste -- sign <T-xxx> --by "<名字>"`。
- 每条原则必须有 `evidence`（真实快照 id + 存在的约束 id）、`counterexample`、`revisit_on`；无证据不提议。

## 改完必跑（根目录）

1. `npm run verify` — 约束 + 推导资产 + 品味原则断言
2. `npm test` — vitest 契约测试
3. `npm run build` — 类型闭合（唯一不可替代）

改了 `web-viewer/public/docs/` 下的文档：`cd dag-generator && cargo run --release` 重生成 `web-viewer/public/dag-manifest.json`。

## 文档纪律

- 推导资产 / 品味原则的说明只写进 `derivations/README.md`（唯一指南）；本文件只放指针与红线。
- 不新增散落的使用说明文档；新指针请挂到 `README.md`「文档图谱」或本文件。