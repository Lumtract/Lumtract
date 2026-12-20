#!/usr/bin/env node
/**
 * Lumtract · 推导快照生成 / 刷新（判例库工具）
 *
 * 快照 = 手写裁决（purpose / decisions）+ 机械推导（inputs / tokens）。
 * 本脚本只负责机械部分：从当前文档与 src/design/tokens.ts 重算 inputs 与 tokens，
 * 让「判例」永远与当版本约束库/token 源可对账。
 *
 * 用法：
 *   node scripts/lumtract-derive.mjs --refresh ../../derivations/<snapshot>.json   # 重算 inputs + tokens 并写回
 *   node scripts/lumtract-derive.mjs --check    ../../derivations/<snapshot>.json   # 只检查是否一致（不改文件）
 *
 * 不提供 --new：新主题/新版本快照由人复制上一份快照、改 identity 与 curation 字段后再 --refresh。
 * 旧快照不可变；新推导写新文件，supersedes 指旧 id。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(__dirname, '..');
const REPO = resolve(WEB, '..');
const DOCS = join(WEB, 'public', 'docs');

const SOURCE_FILES = [
  'web-viewer/public/docs/philosophy.md',
  'web-viewer/public/docs/constraints.md',
  'web-viewer/public/docs/constraints-navigation.md',
  'web-viewer/public/docs/derivation.md',
  'web-viewer/public/docs/archive.md',
  'web-viewer/public/docs/whitepaper/index.md',
  'web-viewer/src/design/tokens.ts',
  'web-viewer/src/design/lumtact-tokens.css',
];

const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

/* ── inputs：版本元组取自 archive.md 的绑定声明 + tokens.ts 卷头 ───────────── */

export function buildInputs() {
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

const PX = new Set(['wave.minRadius', 'wave.ringWidth', 'hit.min', 'hit.edgeMin', 'edge.width']);
const MS = new Set(['wave.duration', 'wave.breath', 'dur.press', 'dur.state', 'dur.enter']);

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

const GROUP_ORDER = ['wave', 'hit', 'edge', 'dur', 'tier', 'sp', 'radius'];

export async function buildTokens() {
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

/* ── CLI ─────────────────────────────────────────────────────────────────── */

async function main() {
  const [mode, target] = process.argv.slice(2);
  if (!['--refresh', '--check'].includes(mode) || !target) {
    console.log('用法:');
    console.log('  node scripts/lumtract-derive.mjs --refresh <snapshot.json>   # 重算 inputs + tokens 并写回');
    console.log('  node scripts/lumtract-derive.mjs --check   <snapshot.json>   # 只检查一致性');
    process.exit(mode ? 2 : 0);
  }

  const file = resolve(process.cwd(), target);
  const snap = JSON.parse(readFileSync(file, 'utf-8'));
  const inputs = buildInputs();
  const tokens = await buildTokens();

  const stable = (x) => JSON.stringify(x);
  const sameInputs = stable(snap.inputs) === stable(inputs);
  const sameTokens = stable(snap.tokens) === stable(tokens);

  if (mode === '--check') {
    const ok = sameInputs && sameTokens;
    console.log(`${snap.id}: inputs ${sameInputs ? '✓' : '✗ 漂移'}  tokens ${sameTokens ? '✓' : '✗ 漂移'}`);
    process.exit(ok ? 0 : 1);
  }

  snap.inputs = inputs;
  snap.tokens = tokens;
  writeFileSync(file, JSON.stringify(snap, null, 2) + '\n', 'utf-8');
  const tokenCount = (() => {
    let n = 0;
    const walk = (x) => {
      if (!x || typeof x !== 'object') return;
      if ('$value' in x) return void n++;
      for (const k of Object.keys(x)) if (!k.startsWith('$')) walk(x[k]);
    };
    walk(tokens);
    return n;
  })();
  console.log(
    `${snap.id}: 已刷新 inputs（${SOURCE_FILES.length} 个源文件哈希）与 tokens（${tokenCount} 个 DTCG 令牌）` +
      (sameInputs && sameTokens ? '（无变化）' : ''),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error('ERROR:', e.message);
    process.exit(1);
  });
}