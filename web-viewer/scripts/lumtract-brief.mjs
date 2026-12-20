#!/usr/bin/env node
/**
 * Lumtract · 新主题设计简报（4R 的 Retrieve 入口）
 *
 * 把「品味原则 + 最新判例快照 + 状态自检」合成一份 Markdown 简报：
 * 人和 AI 都读这一份即可开始设计新主题，不必翻 3 个 JSON。
 *
 * 用法（根目录）：
 *   npm run brief                              # 输出到 stdout
 *   npm run brief -- --out derivations/BRIEF.md
 *   npm run brief -- --snapshot <id|路径>
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(__dirname, '..', '..');
const INDEX_PATH = join(REPO, 'derivations', 'INDEX.json');
const TASTE_PATH = join(REPO, 'taste', 'principles.json');

const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function pickSnapshot(target) {
  const idx = JSON.parse(readFileSync(INDEX_PATH, 'utf-8'));
  let entry;
  if (target) {
    const direct = resolve(process.cwd(), target);
    if (existsSync(direct)) {
      return { snap: JSON.parse(readFileSync(direct, 'utf-8')), total: idx.snapshots.length };
    }
    entry = idx.snapshots.find((s) => s.id === target);
    if (!entry) throw new Error(`找不到快照：${target}`);
  } else {
    const actives = idx.snapshots
      .filter((s) => s.status === 'active')
      .sort((a, b) => (a.derived_at < b.derived_at ? 1 : a.derived_at > b.derived_at ? -1 : 0));
    entry = actives[0] ?? idx.snapshots[idx.snapshots.length - 1];
    if (!entry) throw new Error('derivations/INDEX.json 里没有快照');
  }
  return { snap: JSON.parse(readFileSync(join(REPO, entry.path), 'utf-8')), total: idx.snapshots.length };
}

function collectTokens(tokens) {
  const leaves = [];
  const walk = (node, path) => {
    if (!node || typeof node !== 'object') return;
    if ('$value' in node) {
      const ext = node.$extensions?.['com.lumtract.derivation'] ?? {};
      leaves.push({ path: path.join('.'), token: node, ext });
      return;
    }
    for (const k of Object.keys(node)) if (!k.startsWith('$')) walk(node[k], [...path, k]);
  };
  walk(tokens ?? {}, []);
  return leaves;
}

function fmtValue(t) {
  const v = t.$value;
  if (t.$type === 'dimension' || t.$type === 'duration') return `${v.value}${v.unit}`;
  if (t.$type === 'cubicBezier') return `cubic-bezier(${v.join(', ')})`;
  return String(v);
}

function buildBrief({ snap, total }) {
  const L = [];
  const today = todayStr();
  const taste = JSON.parse(readFileSync(TASTE_PATH, 'utf-8'));
  const ps = taste.principles ?? [];
  const active = ps.filter((p) => p.status === 'active');
  const candidates = ps.filter((p) => p.status === 'candidate');

  L.push('# Lumtract · 新主题设计简报');
  L.push('');
  L.push(`> 生成日期：${today} ｜ 判例快照：\`${snap.id}\`（${snap.status}，推导于 ${snap.derived_at}）`);
  L.push('> 约束库是法条，快照是判例，品味原则是裁判要旨 —— **快照与原则只作参照，不是约束源**。');
  L.push('');

  // 1. 品味原则
  L.push(`## 1. 品味原则（active ${active.length} / candidate ${candidates.length}）`);
  L.push('');
  if (active.length === 0) {
    L.push('> 暂无 active 原则：以下 candidate 均未获人类签署，只能作参考，不得当既定规则。');
    L.push('');
  } else {
    L.push('### active（可作依据）');
    L.push('');
    for (const p of active) {
      L.push(`- **${p.id}** ${p.rule}（触发：${p.trigger} ｜ 依据：${(p.evidence?.constraints ?? []).join(', ') || '—'} ｜ 签署：${p.signed_by}${p.signed_at ? ' · ' + p.signed_at : ''}）`);
    }
    L.push('');
  }
  if (candidates.length > 0) {
    L.push('### candidate（仅参考，未签署）');
    L.push('');
    for (const p of candidates) {
      L.push(`- **${p.id}** ${p.rule}（触发：${p.trigger} ｜ 依据：${(p.evidence?.constraints ?? []).join(', ') || '—'} ｜ 快照 ${p.evidence?.snapshots?.length ?? 0} 份）`);
    }
    L.push('');
    L.push('> 签署（人类）：`npm run taste -- sign <T-xxx> --by "你的名字"`');
    L.push('');
  }

  // 2/3. 令牌
  const leaves = collectTokens(snap.tokens);
  const inherit = leaves.filter((x) => x.ext.inherit === true);
  const notInherit = leaves.filter((x) => x.ext.inherit !== true);
  const hard = inherit.filter((x) => x.ext.hardness !== 'clay');
  const clay = inherit.filter((x) => x.ext.hardness === 'clay');

  L.push(`## 2. 可继承令牌（inherit: true，${inherit.length} 个）`);
  L.push('');
  L.push('### 硬边界（diamond / steel，优先复用）');
  L.push('');
  L.push('| 令牌 | 值 | 硬度 | 约束 |');
  L.push('|---|---|---|---|');
  for (const x of hard) {
    L.push(`| \`${x.path}\` | ${fmtValue(x.token)} | ${x.ext.hardness} | ${(x.ext.constraints ?? []).join(', ') || '—'} |`);
  }
  L.push('');
  L.push('### 陶土（clay，工程刻度，可重选）');
  L.push('');
  L.push('| 令牌 | 值 | 硬度 | 说明 |');
  L.push('|---|---|---|---|');
  for (const x of clay) {
    L.push(`| \`${x.path}\` | ${fmtValue(x.token)} | ${x.ext.hardness} | ${x.token.$description ?? ''} |`);
  }
  L.push('');

  if (notInherit.length > 0) {
    L.push(`## 3. 不默认继承（inherit: false，GENE 风格，${notInherit.length} 个）`);
    L.push('');
    for (const x of notInherit) {
      L.push(`- \`${x.path}\` = ${fmtValue(x.token)} — ${x.token.$description ?? ''}`);
    }
    L.push('');
    L.push('> 这些是上一个主题的风格解，新主题请显式重新选择，不要照搬。');
    L.push('');
  }

  // 4. QOC
  const ds = Array.isArray(snap.decisions) ? snap.decisions : [];
  L.push(`## 4. 裁决摘要（QOC，${ds.length} 条）`);
  L.push('');
  for (const d of ds) {
    L.push(`- **${d.id} ${d.question}** → 选中 \`${d.chosen}\``);
    if (d.rationale) L.push(`  - 依据：${d.rationale}`);
    if (Array.isArray(d.options) && d.options.length > 0) {
      const opts = d.options
        .filter((o) => !String(o.assessment ?? '').startsWith('选中'))
        .map((o) => `${o.option}（${o.assessment}）`)
        .join('；');
      if (opts) L.push(`  - 备选/被否：${opts}`);
    }
    if (d.debt) L.push(`  - 负债：${d.debt}`);
    if (d.source) L.push(`  - 来源：\`${d.source}\``);
  }
  L.push('');

  // 5. 状态
  const hashes = snap.inputs?.sources_sha256 ?? {};
  const files = Object.keys(hashes);
  const drifted = [];
  for (const rel of files) {
    try {
      if (sha256(join(REPO, rel)) !== hashes[rel]) drifted.push(rel);
    } catch {
      drifted.push(`${rel}（缺失）`);
    }
  }
  const versions = ['philosophy', 'constraints', 'constraints_navigation', 'derivation', 'tokens']
    .map((k) => `${k} ${snap.inputs?.[k] ?? '∅'}`)
    .join(' · ');

  L.push('## 5. 当前状态');
  L.push('');
  L.push(`- 输入版本：${versions}`);
  L.push(
    drifted.length === 0
      ? `- 输入哈希：${files.length}/${files.length} 一致（未漂移）`
      : `- 输入哈希：${files.length - drifted.length}/${files.length} 一致；**漂移 ${drifted.length} 个**：${drifted.join('、')} —— 请标 stale 或 fork 新快照`,
  );
  L.push(`- 快照状态：${snap.status}；INDEX 共 ${total} 份快照`);
  if (snap.purpose?.statement) L.push(`- 目的陈述（参照，需按新主题重写）：${snap.purpose.statement}`);
  L.push('');

  // 6. 4R
  L.push('## 6. 新主题 4R 下一步');
  L.push('');
  L.push('1. **Retrieve**：读完本简报；需细节时读快照 `decisions[].options` 与 `purpose`。');
  L.push('2. **Reuse**：从 §2 可继承令牌起步；§3 的 GENE 令牌请重选。');
  L.push('3. **Revise**：用当前约束库重新推导，不把本快照当约束源。');
  L.push(`4. **Retain**：复制 \`derivations/${snap.id}.json\` → 改 \`id/theme/version/derived_at/purpose/decisions\`，\`inputs\`/\`tokens\` 置 \`{}\` → \`npm run derive:refresh -- <新快照>\` → 在 \`derivations/INDEX.json\` 登记 → \`npm run verify\`。`);
  L.push('5. 跨主题成立的新规则 → 以 `candidate` 追加到 `taste/principles.json`（人类签署后才 active）。');
  L.push('');
  L.push('---');
  L.push(`指南：\`derivations/README.md\` ｜ 数据：\`derivations/${snap.id}.json\`、\`taste/principles.json\``);
  L.push('');
  return L.join('\n');
}

function main() {
  const argv = process.argv.slice(2);
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out' || a === '--snapshot') opts[a.slice(2)] = argv[++i];
    else if (a === '--help' || a === '-h') {
      console.log('用法：npm run brief [-- --out <file>] [-- --snapshot <id|路径>]');
      return;
    }
  }
  const picked = pickSnapshot(opts.snapshot);
  const md = buildBrief(picked);
  if (opts.out) {
    const out = resolve(process.cwd(), opts.out);
    writeFileSync(out, md, 'utf-8');
    console.log(`简报已写入：${out}`);
  } else {
    console.log(md);
  }
}

try {
  main();
} catch (e) {
  console.error('ERROR:', e.message);
  process.exit(1);
}