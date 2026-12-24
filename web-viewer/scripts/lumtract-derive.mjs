#!/usr/bin/env node
/**
 * Lumtract · 推导快照工具（判例库）
 *
 * 快照 = 手写裁决（purpose / decisions）+ 机械推导（inputs / tokens）。
 * 本脚本只负责机械部分：从当前文档与 src/design/tokens.ts 重算 inputs 与 tokens，
 * 让「判例」永远与当版本约束库 / token 源可对账。
 *
 * 用法（根目录 npm 入口见 package.json；下方为等价直调）：
 *   node web-viewer/scripts/lumtract-derive.mjs --check [<id|路径>]           # 检查 active 快照是否漂移（历史快照跳过）
 *   node web-viewer/scripts/lumtract-derive.mjs --refresh <id|路径> [--force] # 重算 inputs + tokens 并写回
 *   node web-viewer/scripts/lumtract-derive.mjs --fork <id|路径> --version <x.y.z> --date <YYYY-MM-DD>
 *
 * 规则：
 *   - 旧快照不可变（只允许 status 标 stale / superseded）；版本演进用 --fork。
 *   - 完整快照若已漂移，--refresh 会拒绝（除非 --force）；请 fork 新版本或标 stale。
 *   - 不提供「新主题一键生成」：新主题须自己写 purpose / decisions（复制后改 curation，再把 inputs/tokens 置 {} 后 refresh）。
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(__dirname, '..');
const REPO = resolve(WEB, '..');
const DOCS = join(WEB, 'public', 'docs');
const INDEX_PATH = join(REPO, 'derivations', 'INDEX.json');

const SOURCE_FILES = [
  'web-viewer/public/docs/philosophy.md',
  'web-viewer/public/docs/constraints.md',
  'web-viewer/public/docs/constraints-navigation.md',
  'web-viewer/public/docs/derivation.md',
  'web-viewer/public/docs/archive.md',
  'web-viewer/public/docs/whitepaper/index.md',
  'web-viewer/src/design/tokens.ts',
  'web-viewer/src/design/lumtact-tokens.css',
  'web-viewer/src/design/kernel/solvers.mjs',
  'web-viewer/src/design/kernel/spec.mjs',
  'web-viewer/src/design/kernel/spec/traits.json',
  'web-viewer/src/design/kernel/verifier.mjs',
];
const VERSION_KEYS = ['philosophy', 'constraints', 'constraints_navigation', 'derivation', 'tokens'];

const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const writeJson = (p, obj) => writeFileSync(p, JSON.stringify(obj, null, 2) + '\n', 'utf-8');
const readIndex = () => JSON.parse(readFileSync(INDEX_PATH, 'utf-8'));
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const semverCmp = (a, b) => {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
};

/* ── inputs：版本元组取自 archive.md 的绑定声明 + tokens.ts 卷头 ───────────── */

function buildInputs() {
  const archiveDoc = readFileSync(join(DOCS, 'archive.md'), 'utf-8');
  const tokSrc = readFileSync(join(WEB, 'src', 'design', 'tokens.ts'), 'utf-8');
  const gv = (re, s) => (s.match(re) || [])[1];

  const inputs = {
    philosophy: gv(/哲学:\s*`philosophy\.md`\s*@\s*v([^\s（(]+)/, archiveDoc),
    constraints: gv(/约束库:\s*`constraints\.md`\s*@\s*v([\d.]+)/, archiveDoc),
    constraints_navigation: gv(/\[constraints-navigation\.md\]\(constraints-navigation\.md\)\s*@\s*v([\d.]+)/, archiveDoc),
    derivation: gv(/推导引擎:\s*`derivation\.md`\s*@\s*v([\d.]+)/, archiveDoc),
    tokens: gv(/^\s*\*\s*v([0-9][\w.-]*)\s*$/m, tokSrc),
  };
  for (const [k, v] of Object.entries(inputs)) {
    if (!v) throw new Error(`无法从当前文档提取版本：${k}`);
  }

  const sources_sha256 = {};
  for (const rel of SOURCE_FILES) sources_sha256[rel] = sha256(join(REPO, rel));
  return { ...inputs, sources_sha256 };
}

/* ── tokens：tokens.ts → DTCG 2025.10 + com.lumtract.derivation 扩展 ───────── */

const PX = new Set([
  'wave.minRadius', 'wave.ringWidth', 'hit.min', 'hit.edgeMin', 'edge.width',
  'focus.ring.width', 'focus.ring.offset', 'focus.ring.reach',
  'type.body.size', 'type.body.lineHeight', 'type.label.size', 'type.label.lineHeight',
  'type.title.size', 'type.title.lineHeight', 'type.caption.size', 'type.caption.lineHeight',
]);
const MS = new Set(['wave.duration', 'wave.breath', 'dur.press', 'dur.state', 'dur.enter', 'dur.exit', 'dur.move', 'dur.guidance']);

// tokens.ts 里无 Annotated 元数据的工程刻度：统一记 ENG / clay（新主题可复用，但可重选）
const RAW_META = {
  tier: {
    source: ['ENG'],
    constraints: [],
    hardness: 'clay',
    why: '降级阶梯阈值；滞回带防边界抖动（AUD-005 实测）',
  },
  sp: { source: ['ENG'], constraints: [], hardness: 'clay', why: '空间刻度（4px 网格）' },
  radius: {
    source: ['ENG'],
    constraints: [],
    hardness: 'clay',
    why: '圆角刻度（4px 网格）；节点圆角具体取值见决策 4.1.3',
  },
};

const isAnnotated = (x) =>
  x && typeof x === 'object' && 'value' in x && 'source' in x && 'constraints' in x && 'hardness' in x;

function convertValue(v, path) {
  if (typeof v === 'string' && v.startsWith('cubic-bezier')) {
    const nums = v
      .slice(v.indexOf('(') + 1, v.lastIndexOf(')'))
      .split(',')
      .map((s) => Number(s.trim()));
    return { type: 'cubicBezier', value: nums };
  }
  if (typeof v === 'number') {
    if (PX.has(path) || path.startsWith('sp.') || path.startsWith('radius.')) {
      return { type: 'dimension', value: { value: v, unit: 'px' } };
    }
    if (MS.has(path)) return { type: 'duration', value: { value: v, unit: 'ms' } };
    return { type: 'number', value: v };
  }
  return { type: 'string', value: v };
}

function makeToken(value, type, meta) {
  return {
    $type: type,
    $value: value,
    $description: meta.why,
    $extensions: {
      'com.lumtract.derivation': {
        source: meta.source,
        constraints: meta.constraints,
        hardness: meta.hardness,
        why: meta.why,
        // 纯 GENE 风格令牌不默认继承到新主题；其余视为可继承前提（新主题仍需重推导确认）
        inherit: !(meta.source.length === 1 && meta.source[0] === 'GENE'),
      },
    },
  };
}

const GROUP_ORDER = ['wave', 'hit', 'edge', 'focus', 'dur', 'ease', 'type', 'tier', 'sp', 'radius', 'color', 'colorHighContrast'];

async function buildTokens() {
  const mod = await import(pathToFileURL(join(WEB, 'src', 'design', 'tokens.ts')).href);
  const out = {};

  for (const gname of GROUP_ORDER) {
    const group = mod[gname];
    if (!group) throw new Error(`tokens.ts 缺少导出：${gname}`);
    out[gname] = {};

    for (const [tname, t] of Object.entries(group)) {
      const path = `${gname}.${tname}`;
      if (isAnnotated(t)) {
        const cv = convertValue(t.value, path);
        out[gname][tname] = makeToken(cv.value, cv.type, {
          source: t.source,
          constraints: t.constraints,
          hardness: t.hardness,
          why: t.why,
        });
      } else if (t && typeof t === 'object') {
        // 嵌套分组（wave.easing.calm|brisk|swift）
        out[gname][tname] = {};
        for (const [k, tv] of Object.entries(t)) {
          if (!isAnnotated(tv)) throw new Error(`未知令牌形状：${path}.${k}`);
          const cv = convertValue(tv.value, `${path}.${k}`);
          out[gname][tname][k] = makeToken(cv.value, cv.type, {
            source: tv.source,
            constraints: tv.constraints,
            hardness: tv.hardness,
            why: tv.why,
          });
        }
      } else {
        const meta = RAW_META[gname] ?? {
          source: ['ENG'],
          constraints: [],
          hardness: 'clay',
          why: `${gname}.${tname}`,
        };
        const cv = convertValue(t, path);
        out[gname][tname] = makeToken(cv.value, cv.type, meta);
      }
    }
  }
  return out;
}

function countTokens(tokens) {
  let n = 0;
  const walk = (x) => {
    if (!x || typeof x !== 'object') return;
    if ('$value' in x) return void n++;
    for (const k of Object.keys(x)) if (!k.startsWith('$')) walk(x[k]);
  };
  walk(tokens);
  return n;
}

const inputsTuple = (inputs) => Object.fromEntries(VERSION_KEYS.map((k) => [k, inputs[k]]));

/* ── 目标解析 & 漂移对比 ────────────────────────────────────────────────── */

function resolveSnapshot(target) {
  if (!target) throw new Error('缺少目标快照（可传文件路径或 INDEX 中的 id）');
  const direct = resolve(process.cwd(), target);
  if (existsSync(direct)) return { file: direct, snap: JSON.parse(readFileSync(direct, 'utf-8')) };
  if (existsSync(INDEX_PATH)) {
    const idx = readIndex();
    const hit = idx.snapshots.find((s) => s.id === target);
    if (hit) {
      const p = join(REPO, hit.path);
      return { file: p, snap: JSON.parse(readFileSync(p, 'utf-8')) };
    }
  }
  throw new Error(`找不到快照：${target}（可传文件路径或 INDEX 中的 id）`);
}

function diffSnapshot(snap, inputs, tokens) {
  const diffs = [];
  const oldIn = snap.inputs ?? {};
  for (const k of VERSION_KEYS) {
    if (oldIn[k] !== inputs[k]) diffs.push(`inputs.${k}: 快照 ${oldIn[k] ?? '∅'} ≠ 当前 ${inputs[k]}`);
  }
  const oldHashes = oldIn.sources_sha256 ?? {};
  const files = [...new Set([...Object.keys(oldHashes), ...Object.keys(inputs.sources_sha256)])];
  for (const f of files) {
    if (oldHashes[f] === inputs.sources_sha256[f]) continue;
    const why = !oldHashes[f] ? '快照缺哈希' : !inputs.sources_sha256[f] ? '源文件缺失' : '源文件已变';
    diffs.push(`hash ${f}：${why}`);
  }
  if (JSON.stringify(snap.tokens ?? {}) !== JSON.stringify(tokens)) diffs.push('tokens：与当前 tokens.ts 不一致');
  return diffs;
}

/* ── 三个动作 ───────────────────────────────────────────────────────────── */

async function runCheck(target) {
  const inputs = buildInputs();
  const tokens = await buildTokens();
  let items;
  if (target) {
    const { file, snap } = resolveSnapshot(target);
    items = [{ id: snap.id, snap, file }];
  } else {
    const idx = readIndex();
    items = idx.snapshots.map((e) => {
      const file = join(REPO, e.path);
      return { id: e.id, file, snap: JSON.parse(readFileSync(file, 'utf-8')) };
    });
  }
  let bad = 0;
  for (const { id, snap } of items) {
    // 历史快照（superseded / stale）按设计不可变，输入版本与哈希允许停留在旧值；
    // 当前漂移只要求 active 快照与现状一致（否则版本化快照永远无法通过检查）。
    if (snap.status !== 'active') {
      console.log(`· ${id}  ${snap.status}（历史快照，不参与当前漂移检查）`);
      continue;
    }
    const diffs = diffSnapshot(snap, inputs, tokens);
    if (diffs.length === 0) {
      console.log(`✓ ${id}  与当前文档 / tokens 一致`);
      continue;
    }
    bad++;
    console.log(`✗ ${id}  漂移（${diffs.length} 处）`);
    for (const d of diffs) console.log(`    - ${d}`);
    console.log(`    → 处理：旧快照标 stale，或 npm run derive:fork -- ${id} --version <next> --date <YYYY-MM-DD>`);
  }
  if (bad > 0) process.exit(1);
}

async function runRefresh(target, force) {
  const { file, snap } = resolveSnapshot(target);
  if (snap.status === 'superseded' && !force) {
    throw new Error(`${snap.id} 已 superseded，旧快照不可刷新（确要覆盖加 --force）`);
  }
  const inputs = buildInputs();
  const tokens = await buildTokens();
  const diffs = diffSnapshot(snap, inputs, tokens);
  const isScaffold =
    !snap.inputs || Object.keys(snap.inputs).length === 0 || !snap.tokens || Object.keys(snap.tokens).length === 0;
  if (!isScaffold && diffs.length > 0 && !force) {
    throw new Error(
      `${snap.id} 已完整且已漂移：旧快照不可变，请用 --fork 出新版或标 stale（确要重算机械字段加 --force）`,
    );
  }
  snap.inputs = inputs;
  snap.tokens = tokens;
  writeJson(file, snap);
  console.log(
    `${snap.id}: 已刷新 inputs（${SOURCE_FILES.length} 个源文件哈希）与 tokens（${countTokens(tokens)} 个 DTCG 令牌）` +
      (diffs.length === 0 ? '（无变化）' : ''),
  );
}

async function runFork(fromTarget, { version, date }) {
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error('--version 须为 semver，例如 1.1.0');
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('--date 须为 YYYY-MM-DD');
  const { file: oldFile, snap: old } = resolveSnapshot(fromTarget);
  if (old.status === 'superseded') throw new Error(`${old.id} 已 superseded，请从最新快照 fork`);
  if (semverCmp(version, old.version) <= 0) {
    throw new Error(`新版本 ${version} 必须大于旧版本 ${old.version}`);
  }

  const id = `${old.theme}@${version}+${date}`;
  const outPath = join(REPO, 'derivations', `${id}.json`);
  if (existsSync(outPath)) throw new Error(`目标已存在：derivations/${id}.json`);
  const idx = readIndex();
  if (idx.snapshots.some((s) => s.id === id)) throw new Error(`INDEX 已存在：${id}`);

  const inputs = buildInputs();
  const tokens = await buildTokens();
  const next = {
    ...old,
    id,
    version,
    derived_at: date,
    status: 'active',
    supersedes: old.id,
    parents: [...new Set([...(old.parents ?? []), old.id])],
    inputs,
    tokens,
  };

  writeJson(outPath, next);
  old.status = 'superseded';
  writeJson(oldFile, old);

  const oldEntry = idx.snapshots.find((s) => s.id === old.id);
  if (oldEntry) oldEntry.status = 'superseded';
  idx.snapshots.push({
    id,
    theme: next.theme,
    version,
    derived_at: date,
    status: 'active',
    path: `derivations/${id}.json`,
    inputs: inputsTuple(inputs),
    supersedes: old.id,
  });
  idx.updated_at = date;
  writeJson(INDEX_PATH, idx);

  console.log(`✓ 已派生 ${id}`);
  console.log(`  ${old.id} → superseded；INDEX 已新增条目`);
  console.log('  下一步：按新主题需要改写新快照的 purpose / decisions，然后 npm run derive:refresh -- ' + id + ' && npm run verify');
}

/* ── CLI ─────────────────────────────────────────────────────────────────── */

function usage() {
  console.log('用法（根目录）：');
  console.log('  npm run brief                                    # 新主题设计简报');
  console.log('  npm run taste -- list                            # 原则池一览');
  console.log('  npm run taste -- sign T-001 --by "名字"          # 人类签署 candidate → active');
  console.log('  npm run derive:check [-- <id|路径>]              # 查 active 快照漂移（历史快照跳过）');
  console.log('  npm run derive:refresh -- <id|路径> [--force]    # 重算 inputs + tokens（脚手架/未锁定快照）');
  console.log('  npm run derive:fork -- <id|路径> --version <x.y.z> --date <YYYY-MM-DD>  # 派生下一版并维护 INDEX/supersedes');
  console.log('  npm run verify                                   # 全量校验');
  console.log('指南：derivations/README.md');
}

async function main() {
  const argv = process.argv.slice(2);
  const mode = argv[0];
  const rest = argv.slice(1);
  const opts = { _: [], force: false };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--force') opts.force = true;
    else if (a === '--version' || a === '--date') opts[a.slice(2)] = rest[++i];
    else opts._.push(a);
  }

  if (!mode || mode === '--help' || mode === '-h') {
    usage();
    return;
  }
  if (mode === '--check') return runCheck(opts._[0]);
  if (mode === '--refresh') return runRefresh(opts._[0], opts.force);
  if (mode === '--fork') {
    if (!opts._[0]) throw new Error('--fork 需要源快照 id 或路径');
    return runFork(opts._[0], { version: opts.version, date: opts.date ?? todayStr() });
  }
  usage();
  process.exit(2);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error('ERROR:', e.message);
    process.exit(1);
  });
}