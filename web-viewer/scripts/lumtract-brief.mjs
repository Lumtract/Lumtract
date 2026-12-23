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
 *   npm run brief -- --project "某项目" --preference "冷静、低密度"
 *   npm run brief -- --appearance light --contrast more --text-scale 1.2 --input touch --width 390
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCssVars } from '../src/design/color.mjs';
import {
  loadSpec,
  buildCoverage,
  resolveApplicableConstraints,
  compileSurface,
  KERNEL_VERSION,
} from '../src/design/kernel/spec.mjs';
import {
  resolveDesignContext,
  resolveTargetSize,
  resolveConcentricRadius,
  resolveContrastRequirement,
  solveForeground,
} from '../src/design/kernel/solvers.mjs';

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

function buildContext(opts) {
  const input = {};
  if (opts.appearance !== undefined) input.appearance = opts.appearance;
  if (opts.contrast !== undefined) input.contrast = opts.contrast;
  if (opts.reducedMotion === true) input.reducedMotion = true;
  if (opts.textScale !== undefined) input.textScale = Number(opts.textScale);
  if (opts.input !== undefined) input.inputModality = opts.input;
  if (opts.width !== undefined) input.availableWidth = Number(opts.width);
  return resolveDesignContext(input);
}

function buildIntentRows({ snap, context, themeVars }) {
  const bg = themeVars['--bg-surface'] ?? '';
  const text1 = themeVars['--text-1'] ?? '';
  const text2 = themeVars['--text-2'] ?? '';
  const contrastNeed = resolveContrastRequirement('text', context);
  const solveText = (seed) => {
    if (!bg || !seed) {
      return { status: 'unresolved', missing: ['主题颜色 token'] };
    }
    return solveForeground({ background: bg, seed, role: 'text', context });
  };
  const fmtColor = (seed, result) => {
    if (result.status !== 'resolved') {
      return `unresolved（${result.missing.join('；')}）`;
    }
    const seedUpper = seed.toUpperCase();
    const moved = result.value === seedUpper ? result.value : `${seedUpper}→${result.value}`;
    return `${moved}（${result.achieved}:1）`;
  };
  const first = solveText(text1);
  const second = solveText(text2);
  const target = resolveTargetSize(context);

  const radiusMd = snap.tokens?.radius?.md?.$value?.value;
  const childRadius =
    typeof radiusMd === 'number'
      ? resolveConcentricRadius(radiusMd, 1)
      : { status: 'unresolved', missing: ['快照缺少 radius.md'] };

  return [
    {
      id: 'I-01',
      title: '明暗环境',
      proposal: `${context.appearance}（${context.appearance === 'dark' ? '夜' : '昼'}）`,
      priority: 'P1',
      importance: 'should',
      locked: 'no',
      source: 'D-001 / D-004 / D-006',
      consumer: 'DesignContextRoot → theme vars',
    },
    {
      id: 'I-02',
      title: '对比度',
      proposal: `需 ≥ ${contrastNeed.status === 'resolved' ? contrastNeed.value : 'unresolved'}${contrastNeed.status === 'resolved' ? ':1' : ''}；text-1 ${fmtColor(text1, first)}；text-2 ${fmtColor(text2, second)}`,
      priority: 'P0',
      importance: 'must',
      locked: 'yes',
      source: 'P-001 / WCAG 2.1 / ADR-0009',
      consumer: 'solveForeground → --text-1 / --text-2',
    },
    {
      id: 'I-03',
      title: '触控目标',
      proposal:
        target.status === 'resolved'
          ? `${target.valuePx}px（P-010 边界）`
          : `unresolved（${target.missing.join('；')}）`,
      priority: 'P0',
      importance: 'must',
      locked: target.status === 'resolved' ? 'yes' : 'no',
      source: 'P-010',
      consumer: 'DesignContextRoot → --hit-min',
    },
    {
      id: 'I-04',
      title: '文字尺度',
      proposal: `${context.textScale.toFixed(2)}×（根字号 / CSS 初始基准）`,
      priority: 'P1',
      importance: 'should',
      locked: 'no',
      source: 'CSS Fonts 初始字号 / 角色随上下文缩放',
      consumer: 'DesignContextRoot → --lumtract-text-scale → 组件 CSS',
    },
    {
      id: 'I-05',
      title: '嵌套圆角',
      proposal:
        childRadius.status === 'resolved'
          ? `外 ${radiusMd}px − 1px = ${childRadius.valuePx}px（同心求解）`
          : `unresolved（${childRadius.missing.join('；')}）`,
      priority: 'P1',
      importance: 'should',
      locked: 'no',
      source: 'P-002 / 同心几何（容器圆角 − 内距）',
      consumer: 'EdgeVeilTable → --lumtact-table-child-radius',
    },
    {
      id: 'I-06',
      title: '减少动态',
      proposal: context.reducedMotion
        ? '开启：波熄灭，触碰反馈由亮度通道承载'
        : '关闭：保留动效通道（仍受 R-005 降级约束）',
      priority: 'P0',
      importance: 'must',
      locked: 'yes',
      source: 'R-005 / P-019',
      consumer: 'lumtact.css @media + useTier',
    },
    {
      id: 'I-07',
      title: '瞬时状态',
      proposal: 'focus > active > hover > default；disabled/busy 走语义属性',
      priority: 'P1',
      importance: 'should',
      locked: 'yes',
      source: 'L-003 / R-001',
      consumer: 'useInteractionState → data-state',
    },
  ];
}

function buildIntentSection({ snap, context, project, preference, themeVars }) {
  const L = [];
  const rows = buildIntentRows({ snap, context, themeVars });
  L.push('## 0. 意图确认表（结构生成；只需确认优先级 / 重要度 / 锁定）');
  L.push('');
  L.push(`> 项目：${project || '（未提供，按当前快照）'} ｜ 偏好：${preference || '（未提供，按约束默认）'}`);
  L.push(
    `> 上下文：appearance=${context.appearance} · contrast=${context.contrast} · reducedMotion=${context.reducedMotion} · textScale=${context.textScale} · input=${context.inputModality} · availableWidth=${context.availableWidth ?? 'unresolved'}`,
  );
  L.push('');
  L.push('| ID | 意图点 | 建议（求解） | 优先级 | 重要度 | 锁定 | 依据 | 消费结构 |');
  L.push('|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    L.push(`| ${r.id} | ${r.title} | ${r.proposal} | ${r.priority} | ${r.importance} | ${r.locked} | ${r.source} | ${r.consumer} |`);
  }
  L.push('');
  L.push('> 「建议」列由 `web-viewer/src/design/kernel/solvers.mjs` 从边界/上下文求解，不是手写文案；人只改优先级/重要度/锁定（未锁定项可偏离，锁定项需走例外审批）。');
  L.push('');
  return L;
}

function buildKernelSection(opts = {}) {
  const L = [];
  const spec = loadSpec();
  const cov = buildCoverage(spec);
  L.push(`## 7. 推导内核 v2 · 消费账本（${KERNEL_VERSION}）`);
  L.push('');
  L.push('> 本节由内核自动计算，不手填：约束 registry → solver 目录 → active 原则消费者 → surface consumer closure。');
  L.push('');
  L.push(
    `- 约束 registry：${cov.constraints.total} 条；solver 已消费 ${cov.constraints.solverConsumed} 条（${Object.keys(cov.constraints.solverConsumerMap).join('、') || '—'}）`,
  );
  L.push(
    `- 未被 solver 消费的 gap：${cov.constraints.unconsumed.count} 条 —— 不阻断，但不假装全覆盖；它们必须在具体 surface 通过 trait + 消费者（guide/contract/test/audit）闭合。`,
  );
  L.push(
    `- 品味原则：active ${cov.principles.active} 条（消费未闭合 ${cov.principles.activeUnclosed.length} 条）；带消费者的 candidate：${
      cov.principles.candidatesWithConsumers.map((p) => `${p.id}(${p.consumers.length})`).join('、') || '无'
    }`,
  );
  const traits = (opts.traits ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  if (traits.length > 0) {
    const applicable = resolveApplicableConstraints(traits, spec.traits);
    if (applicable.status === 'resolved') {
      L.push(`- traits \`${traits.join(' + ')}\` → 适用约束：${applicable.constraints.join('、') || '无'}`);
      for (const trace of applicable.traces) {
        L.push(`  - ${trace.trait} → ${trace.constraints.join('、')}`);
      }
    } else {
      L.push(`- traits \`${traits.join(' + ')}\` → **unresolved**：${applicable.reason}`);
    }
  }
  if (opts.surface) {
    const surfacePath = resolve(process.cwd(), opts.surface);
    const surfaceSpec = JSON.parse(readFileSync(surfacePath, 'utf-8'));
    const report = compileSurface(surfaceSpec, {
      spec,
      baseDir: opts.baseDir ? resolve(process.cwd(), opts.baseDir) : process.cwd(),
    });
    L.push(
      `- surface \`${report.surface.id ?? '未知'}\`（${report.surface.version ?? '—'}）→ **${report.status}**；适用 ${report.applicableConstraints.length} 条，已闭合 ${report.consumed.length} 条，缺失 ${report.missingConstraints.length} 条`,
    );
    if (report.missingConstraints.length) L.push(`  - 缺失消费者：${report.missingConstraints.join('、')}`);
    if (report.invalidConsumers.length) {
      L.push(
        `  - 无效消费者：${report.invalidConsumers
          .map((x) => `${x.constraint}/${x.consumer?.kind}:${x.consumer?.ref}（${x.issue}）`)
          .join('；')}`,
      );
    }
    if (report.issues.length) L.push(`  - 其他问题：${report.issues.join('；')}`);
  }
  L.push('');
  return L;
}

function buildBrief({ snap, total, context, project, preference, traits, surface, baseDir }) {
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

  const css = readFileSync(join(__dirname, '..', 'src', 'design', 'lumtact-tokens.css'), 'utf-8');
  const rootVars = parseCssVars(css, ':root {');
  const lightVars = parseCssVars(css, "[data-theme='light']");
  const themeVars = context.appearance === 'light' ? { ...rootVars, ...lightVars } : rootVars;
  L.push(...buildIntentSection({ snap, context, project, preference, themeVars }));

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
  L.push('5. 跨主题成立的新规则 → 以 `candidate` 追加到 `taste/principles.json`（人类签署前须闭合 consumers，签署后才 active）。');
  L.push('');
  L.push(...buildKernelSection({ traits, surface, baseDir }));
  L.push('---');
  L.push(`指南：\`derivations/README.md\` ｜ 数据：\`derivations/${snap.id}.json\`、\`taste/principles.json\``);
  L.push('');
  return L.join('\n');
}

function buildBriefJson({ snap, total, context, project, preference, traits, surface, baseDir }) {
  const css = readFileSync(join(__dirname, '..', 'src', 'design', 'lumtact-tokens.css'), 'utf-8');
  const rootVars = parseCssVars(css, ':root {');
  const lightVars = parseCssVars(css, "[data-theme='light']");
  const themeVars = context.appearance === 'light' ? { ...rootVars, ...lightVars } : rootVars;
  const spec = loadSpec();
  const cov = buildCoverage(spec);
  const data = {
    schema: 'lumtract.brief/1',
    snapshot: { id: snap.id, status: snap.status, derived_at: snap.derived_at, total },
    project: project ?? null,
    preference: preference ?? null,
    context,
    intents: buildIntentRows({ snap, context, themeVars }),
    coverage: {
      kernelVersion: KERNEL_VERSION,
      constraints: {
        total: cov.constraints.total,
        solverConsumed: cov.constraints.solverConsumed,
        unconsumed: cov.constraints.unconsumed.count,
      },
      principles: {
        active: cov.principles.active,
        activeUnclosed: cov.principles.activeUnclosed.length,
        candidatesWithConsumers: cov.principles.candidatesWithConsumers.map((p) => p.id),
      },
    },
  };
  const traitList = (traits ?? '').split(',').map((t) => t.trim()).filter(Boolean);
  if (traitList.length > 0) {
    data.traits = traitList;
    data.applicableConstraints = resolveApplicableConstraints(traitList, spec.traits);
  }
  if (surface) {
    const surfacePath = resolve(process.cwd(), surface);
    const surfaceSpec = JSON.parse(readFileSync(surfacePath, 'utf-8'));
    data.surfaceReport = compileSurface(surfaceSpec, {
      spec,
      baseDir: baseDir ? resolve(process.cwd(), baseDir) : process.cwd(),
    });
  }
  return JSON.stringify(data, null, 2) + '\n';
}

function main() {
  const argv = process.argv.slice(2);
  const opts = {};
  const VALUE_FLAGS = {
    '--out': 'out',
    '--snapshot': 'snapshot',
    '--project': 'project',
    '--preference': 'preference',
    '--appearance': 'appearance',
    '--contrast': 'contrast',
    '--text-scale': 'textScale',
    '--input': 'input',
    '--width': 'width',
    '--traits': 'traits',
    '--surface': 'surface',
    '--base-dir': 'baseDir',
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (VALUE_FLAGS[a]) opts[VALUE_FLAGS[a]] = argv[++i];
    else if (a === '--reduced-motion') opts.reducedMotion = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--help' || a === '-h') {
      console.log('用法：npm run brief [-- --out <file>] [-- --snapshot <id|路径>]');
      console.log('      [-- --project <名称>] [-- --preference <偏好描述>]');
      console.log('      [-- --appearance dark|light] [-- --contrast standard|more]');
      console.log('      [-- --text-scale <1.2>] [-- --input touch|pointer] [-- --width <390>] [-- --reduced-motion]');
      console.log('      [-- --traits positioned-selection,dense-list] [-- --surface <spec.json> --base-dir <dir>] [-- --json]');
      return;
    }
  }
  const picked = pickSnapshot(opts.snapshot);
  const context = buildContext(opts);
  const briefArgs = {
    ...picked,
    context,
    project: opts.project,
    preference: opts.preference,
    traits: opts.traits,
    surface: opts.surface,
    baseDir: opts.baseDir,
  };
  const output = opts.json ? buildBriefJson(briefArgs) : buildBrief(briefArgs);
  if (opts.out) {
    const out = resolve(process.cwd(), opts.out);
    writeFileSync(out, output, 'utf-8');
    console.log(`简报已写入：${out}`);
  } else if (opts.json) {
    process.stdout.write(output);
  } else {
    console.log(output);
  }
}

try {
  main();
} catch (e) {
  console.error('ERROR:', e.message);
  process.exit(1);
}