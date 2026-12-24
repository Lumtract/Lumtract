#!/usr/bin/env node
/**
 * Lumtract · 推导内核 v2 · 验证器
 * ────────────────────────────────────────────────────────
 * 用法：node scripts/lumtract-verify.mjs（薄壳，仅 import 本文件）
 *
 * 两层断言：
 *   1. 设计值层（对比度/时间/热区/层级/导航/推导资产/品味原则）；
 *   2. 内核层（约束 registry、traits 路由、求解器目录、active 原则消费闭合）。
 *
 * 颜色数学直接消费 kernel/../color.mjs，不再内联镜像。
 */

import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  contrastRatio as CR,
  composite as over,
  deltaL as dL,
  parseCssVars,
  numOf as num,
} from '../color.mjs';
import * as solversModule from './solvers.mjs';
import {
  loadSpec,
  validateSpec,
  validatePrincipleConsumers,
  buildCoverage,
} from './spec.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CSS = readFileSync(
  join(__dirname, '..', 'lumtact-tokens.css'),
  'utf-8',
);

/* ── CSS 解析 ────────────────────────────────────────── */
const scope = (sel) => parseCssVars(CSS, sel);

const rgbTriple = (v) => {
  const m = v.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (!m) throw new Error('无法解析 rgb 三元组: ' + v);
  return '#' + [1, 2, 3].map((i) => Number(m[i]).toString(16).padStart(2, '0')).join('').toUpperCase();
};

const ROOT = scope(':root {');
const LIGHT = scope("[data-theme='light']");
const DARK = scope("[data-theme='dark']");

/* ── 校验 ────────────────────────────────────────────── */
const results = [];
/**
 * 【硬度分级：为什么校验规则自己也要有来源标注】
 *
 * 卷三：无标注 = 推导无效。校验规则若没有硬度标注，
 * 它就无法被审计、无法被质疑、无法被修正 —— 和被它校验的设计值一样。
 *
 * 更实际的：若把工程阈值当钻石去阻断，就是用机制固化
 * 「陶土冒充钻石」这个错误（卷一公理三）。
 *
 * diamond / steel → 失败即阻断
 * clay            → 失败只警告，退出码仍为 0
 */
const check = (group, name, actual, need, cmp, cid, unit = '', hardness = 'diamond') => {
  const pass = cmp === '>=' ? actual >= need : cmp === '<=' ? actual <= need : actual > need;
  results.push({ group, name, actual, need, cmp, cid, unit, pass, hardness });
};

// 一 · 对比度
for (const [label, T] of [['夜', DARK], ['昼', LIGHT]]) {
  const s = T['--bg-surface'];
  check('对比度', `${label} 正文`, CR(T['--text-1'], s), 4.5, '>=', 'P-001', ':1', 'diamond');
  check('对比度', `${label} 次级`, CR(T['--text-2'], s), 4.5, '>=', 'P-001', ':1', 'diamond');
  check('对比度', `${label} 三级`, CR(T['--text-3'], s), 3.0, '>=', 'P-001', ':1', 'diamond');
}

// 二 · 被遮蔽处
for (const [label, T] of [['夜', DARK], ['昼', LIGHT]]) {
  const veil = rgbTriple(T['--edge-veil']);
  const a = num(T['--edge-a']);
  const bg = over(veil, T['--bg-surface'], a);
  check('被遮蔽处', `${label} 正文`, CR(over(veil, T['--text-1'], a), bg), 4.5, '>=', 'P-001 / P-014', ':1', 'diamond');
  check('被遮蔽处', `${label} 次级`, CR(over(veil, T['--text-2'], a), bg), 4.5, '>=', 'P-001 / P-014', ':1', 'diamond');
}

// 三 · 时间窗口
// [ENG: P-004] 响应上限 ≤100ms 是首次可感反馈的存在性阈值；
// --dur-press 120ms 只是按下过渡工程参考（不声称 >100ms 下限，ADR-0009）。
check('时间窗口', 'dur-press 上限', num(ROOT['--dur-press']), 200, '<=', 'ENG', 'ms', 'clay');
check('时间窗口', 'dur-state 下限', num(ROOT['--dur-state']), 200, '>=', 'P-005', 'ms', 'diamond');
check('时间窗口', 'dur-state 上限', num(ROOT['--dur-state']), 350, '<=', 'P-005', 'ms', 'diamond');
check('时间窗口', 'wave-dur', num(ROOT['--wave-dur']), 600, '<=', 'P-006', 'ms', 'diamond');

// 四 · 光敏
const hz = 1000 / num(ROOT['--wave-breath']);
check('光敏安全', '呼吸频率', hz, 3, '<=', 'P-019', 'Hz', 'diamond');

// 五 · 热区
check('热区', 'hit-min', num(ROOT['--hit-min']), 44, '>=', 'P-010', 'px', 'diamond');

// 六 · 起始半径
check('波纹', 'wave-min-r', num(ROOT['--wave-min-r']), 9, '>=', 'P-004', 'px', 'clay');

// 七 · 遮蔽强度
for (const [label, T] of [['夜', DARK], ['昼', LIGHT]]) {
  const veil = rgbTriple(T['--edge-veil']);
  const a = num(T['--edge-a']);
  const d = dL(over(veil, T['--bg-surface'], a), T['--bg-surface']);
  check('遮蔽强度', `${label} ΔL* 下限`, d, 8, '>=', 'P-001', '', 'clay');
  check('遮蔽强度', `${label} ΔL* 上限`, d, 20, '<=', 'P-016', '', 'clay');
}

// 八 · 层级单调
for (const [label, T] of [['夜', DARK], ['昼', LIGHT]]) {
  const s = T['--bg-surface'];
  const dv = (tok) => {
    const raw = T[tok];
    const a = parseFloat(raw.match(/,\s*([\d.]+)\s*\)/)[1]);
    return dL(over(rgbTriple(raw), s, a), s);
  };
  const z = dv('--row-zebra'), h = dv('--row-hover'), sel = dv('--row-sel');
  check('层级单调', `${label} zebra→hover`, h - z, 1.5, '>', 'L-001', ' ΔL*', 'clay');
  check('层级单调', `${label} hover→sel`, sel - h, 1.5, '>', 'L-001', ' ΔL*', 'clay');
}

/* ── 九 · 导航与流转（N-系列，推导完整性）─────────────────
 *
 * 【工具纪律 · ADR-0002 §2.3 / ADR-0004 §2.1 #1】
 * 本组只校验「推导完整性」，不校验 [ENG] 阈值：
 *   可断言：派生 ID 挂得住、平台行为已登记 §2.6、来源类型非空、
 *           硬度-来源一致（硬度含钻石 → 来源须含 [派生自]/[新原语: 认知架构]）、
 *           新原语已分级（认知架构 / 实证发现）
 *   不可断言：顶级导航 ≤5、undo 5s、可发现性 -50%……
 * 把 [ENG] 陶土写成硬断言 = 用机器把陶土固化成钻石（卷一公理三）。
 */
const DOCS = join(__dirname, '..', '..', '..', 'public', 'docs');
const navDoc = readFileSync(join(DOCS, 'constraints-navigation.md'), 'utf-8');
const consDoc = readFileSync(join(DOCS, 'constraints.md'), 'utf-8');
const philDoc = readFileSync(join(DOCS, 'philosophy.md'), 'utf-8');
const allDocs = navDoc + consDoc + philDoc;

// 既有约束 ID（P/C/L/R/D/N 系列）+ 公理
const knownIds = new Set([...allDocs.matchAll(/\b(?:P|C|L|R|D|N)-\d{3}\b/g)].map((m) => m[0]));
for (const ax of allDocs.matchAll(/公理[一二三]/g)) knownIds.add(ax[0]);

// constraints.md §2.6 平台行为快照
const sec26 = (consDoc.match(/## 2\.6 平台行为快照[\s\S]*?(?=\n## |\n---)/) || [''])[0];

// 来源类型映射表（constraints-navigation.md §2.4.11，校验器输入）
const mapSec = (navDoc.match(/### 2\.4\.11 来源类型映射表[\s\S]*?(?=\n---|\n## )/) || [''])[0];
const rowById = new Map([...mapSec.matchAll(/^\| (N-\d{3}) \| ([^|]+) \| ([^|]+) \|$/gm)].map((m) => [m[1], m]));
const N_ALL = Array.from({ length: 23 }, (_, i) => 'N-' + String(i + 1).padStart(3, '0'));

// 1) 23 条全部登记 + 来源类型非空
for (const id of N_ALL) {
  const r = rowById.get(id);
  check('导航·来源类型', `${id} 已登记`, r ? 1 : 0, 1, '>=', 'N-系列', '', 'diamond');
  if (r) {
    const hasTag = /派生自|新原语|平台行为|ENG/.test(r[2]);
    check('导航·来源类型', `${id} 来源类型非空`, hasTag ? 1 : 0, 1, '>=', 'N-系列', '', 'diamond');
  }
}

// 2) 派生自的约束 ID 必须存在（标「派生自」却查不到生理机制 = 冒充）
for (const [id, r] of rowById) {
  const d = (r[2].match(/派生自\s*([^\]]+)/) || [])[1] ?? '';
  const refs = d.match(/(?:P|C|L|R|D|N)-\d{3}|公理[一二三]/g) ?? [];
  for (const ref of refs) {
    check('导航·来源类型', `${id} 派生锚 ${ref}`, knownIds.has(ref) ? 1 : 0, 1, '>=', 'N-系列', '', 'diamond');
  }
}

// 3) 平台行为必须已在 §2.6 登记（孤儿依赖 = 无版本锚点）
for (const [id, r] of rowById) {
  const p = (r[2].match(/平台行为:\s*([^\]]+)/) || [])[1] ?? '';
  if (!p) continue;
  const frags = p.split('/').map((f) => f.trim()).filter(Boolean);
  const ok = frags.some((f) => sec26.includes(f.split('（')[0].trim()));
  check('导航·来源类型', `${id} 平台登记 §2.6`, ok ? 1 : 0, 1, '>=', 'N-系列', '', 'diamond');
}

// 4) 硬度-来源一致性（ADR-0004 §2.1 #1，修订 ADR-0003）：
//    硬度含「钻石」→ 来源类型必须含 [派生自] 或 [新原语: 认知架构]。
//    [新原语: 实证发现]（实验/观点）非生理不可变边界，不得支撑钻石——判冒充。
//    未分级的 [新原语: X] 判格式违规（阻断），强制标签含金量分级。
//    纯陶土（[ENG]）不适用本规则——机器不得把合规条款升级成生理边界。
for (const [id, r] of rowById) {
  for (const m of r[2].matchAll(/新原语:\s*([^\]\[]+)/g)) {
    const cls = (m[1] || '').trim();
    check('导航·来源类型', `${id} 新原语分级`, /^(认知架构|实证发现)/.test(cls) ? 1 : 0, 1, '>=', 'N-系列', '', 'diamond');
  }
  // 仅认「硬度声明」位置的钻石（行首或 + 后、后随括号/+ /行尾）；
  // 描述性提及（如"原钻石声明撤回"）不算钻石声明。
  const isDiamond = /(?:^|[+、])\s*钻石(?=（|\+|$)/.test(r[3]);
  if (!isDiamond) continue;
  const ok = /派生自|新原语:\s*认知架构/.test(r[2]) ? 1 : 0;
  check('导航·来源类型', `${id} 钻石锚定一致`, ok, 1, '>=', 'N-系列', '', 'diamond');
}

/* ── 十 · 推导资产（判例快照 + 品味原则）─────────────────
 *
 * 判例快照只作参照，不做约束源。
 * 本组校验：结构可解析、引用挂得住、输入版本与现约束一致；
 * 输入文件哈希漂移只警告（clay）—— 那是文档演进的正常信号，
 * 应去把旧快照标 stale 或出新快照，而不是阻断设计。
 */
const REPO = resolve(__dirname, '..', '..', '..', '..');
const sha256File = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const snaps = new Map();

let derivIndex = null;
try {
  derivIndex = JSON.parse(readFileSync(join(REPO, 'derivations', 'INDEX.json'), 'utf-8'));
} catch {}
check('推导资产', 'INDEX.json 可解析', derivIndex ? 1 : 0, 1, '>=', 'derivations/INDEX.json', '', 'diamond');

if (derivIndex) {
  check('推导资产', 'INDEX schema', derivIndex.schema === 'lumtract.derivation-index/1' ? 1 : 0, 1, '>=', 'schema', '', 'diamond');
  const list = Array.isArray(derivIndex.snapshots) ? derivIndex.snapshots : [];
  check('推导资产', '至少 1 份快照', list.length >= 1 ? 1 : 0, 1, '>=', 'INDEX', '', 'diamond');

  const archiveDoc = readFileSync(join(DOCS, 'archive.md'), 'utf-8');
  const tokSrc = readFileSync(join(__dirname, '..', 'tokens.ts'), 'utf-8');
  const gv = (re, s = archiveDoc) => (s.match(re) || [])[1];
  const bound = {
    philosophy: gv(/哲学:\s*`philosophy\.md`\s*@\s*v([^\s（(]+)/),
    constraints: gv(/约束库:\s*`constraints\.md`\s*@\s*v([\d.]+)/),
    constraints_navigation: gv(/\[constraints-navigation\.md\]\(constraints-navigation\.md\)\s*@\s*v([\d.]+)/),
    derivation: gv(/推导引擎:\s*`derivation\.md`\s*@\s*v([\d.]+)/),
    tokens: gv(/^\s*\*\s*v([0-9][\w.-]*)\s*$/m, tokSrc),
  };
  const REQ = ['id', 'theme', 'version', 'derived_at', 'status', 'inputs', 'purpose', 'decisions', 'tokens'];

  for (const entry of list) {
    let snap = null;
    try {
      snap = JSON.parse(readFileSync(join(REPO, entry.path), 'utf-8'));
    } catch {}
    check('推导资产', `${entry.id} 可读`, snap ? 1 : 0, 1, '>=', '快照文件', '', 'diamond');
    if (!snap) continue;
    snaps.set(snap.id, snap);

    check('推导资产', `${entry.id} schema`, snap.schema === 'lumtract.derivation-snapshot/1' ? 1 : 0, 1, '>=', 'schema', '', 'diamond');
    const same =
      snap.id === entry.id &&
      snap.version === entry.version &&
      snap.derived_at === entry.derived_at &&
      snap.status === entry.status &&
      entry.path === `derivations/${entry.id}.json`;
    check('推导资产', `${entry.id} 与 INDEX 一致`, same ? 1 : 0, 1, '>=', 'INDEX', '', 'diamond');
    check('推导资产', `${entry.id} semver`, /^\d+\.\d+\.\d+$/.test(entry.version ?? '') ? 1 : 0, 1, '>=', 'version', '', 'diamond');
    check('推导资产', `${entry.id} 推导日期`, /^\d{4}-\d{2}-\d{2}$/.test(entry.derived_at ?? '') ? 1 : 0, 1, '>=', 'derived_at', '', 'diamond');
    const missing = REQ.filter((k) => !(k in snap));
    check('推导资产', `${entry.id} 必备字段`, missing.length === 0 ? 1 : 0, 1, '>=', '快照', '', 'diamond');

    // 输入版本元组 == 当前 archive.md 绑定声明 + tokens.ts 卷头（硬）
    // 只对 active 快照强制：superseded/stale 是历史判例，输入版本与哈希按设计停留在旧值。
    const isActive = entry.status === 'active';
    if (isActive) {
      for (const [k, v] of Object.entries(bound)) {
        check('推导资产', `${entry.id} 绑定 ${k}`, v && snap.inputs?.[k] === v ? 1 : 0, 1, '>=', '版本绑定', '', 'diamond');
      }
    }
    const idxInputsOk =
      !entry.inputs || Object.entries(entry.inputs).every(([k, v]) => snap.inputs?.[k] === v);
    check('推导资产', `${entry.id} INDEX inputs 一致`, idxInputsOk ? 1 : 0, 1, '>=', 'INDEX', '', 'diamond');

    // 输入哈希漂移检测（只查 active；历史快照不因文档演进反复告警）
    if (isActive) {
      const hashes = snap.inputs?.sources_sha256 ?? {};
      const keys = Object.keys(hashes);
      check('推导资产', `${entry.id} 含输入哈希`, keys.length > 0 ? 1 : 0, 1, '>=', 'sources_sha256', '', 'diamond');
      let hit = 0;
      for (const rel of keys) {
        try {
          if (sha256File(join(REPO, rel)) === hashes[rel]) hit++;
        } catch {}
      }
      check('推导资产', `${entry.id} 输入哈希一致`, hit, keys.length, '>=', '漂移检测', '', 'clay');
    }

    // DTCG 令牌：$extensions 完整、引用的约束 ID 挂得住
    let leaf = 0,
      badExt = 0,
      badRef = 0;
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if ('$value' in node) {
        leaf++;
        const ext = node.$extensions?.['com.lumtract.derivation'];
        if (
          !ext ||
          !Array.isArray(ext.source) ||
          ext.source.length === 0 ||
          !Array.isArray(ext.constraints) ||
          !['diamond', 'steel', 'clay'].includes(ext.hardness)
        ) {
          badExt++;
          return;
        }
        for (const c of ext.constraints) if (!knownIds.has(c)) badRef++;
        return;
      }
      for (const k of Object.keys(node)) if (!k.startsWith('$')) walk(node[k]);
    };
    walk(snap.tokens ?? {});
    check('推导资产', `${entry.id} 令牌数量`, leaf > 0 ? 1 : 0, 1, '>=', 'DTCG', '', 'diamond');
    check('推导资产', `${entry.id} 令牌 $extensions 完整`, badExt, 0, '<=', 'DTCG', '', 'diamond');
    check('推导资产', `${entry.id} 令牌约束可挂靠`, badRef, 0, '<=', '约束 ID', '', 'diamond');

    // QOC 决策完整（有备选、有选中、有来源）
    const ds = Array.isArray(snap.decisions) ? snap.decisions : [];
    const qocOk =
      ds.length > 0 &&
      ds.every((d) => d.id && d.question && d.chosen && Array.isArray(d.options) && d.options.length > 0 && d.source);
    check('推导资产', `${entry.id} 决策 QOC 完整`, qocOk ? 1 : 0, 1, '>=', 'QOC', '', 'diamond');
  }
}

// 品味原则（candidate → active 的闸门：证据可回溯、反例/复审条件齐、active 须人类签署）
let taste = null;
try {
  taste = JSON.parse(readFileSync(join(REPO, 'taste', 'principles.json'), 'utf-8'));
} catch {}
check('品味原则', 'principles.json 可解析', taste ? 1 : 0, 1, '>=', 'taste/principles.json', '', 'diamond');

if (taste) {
  check('品味原则', 'schema', taste.schema === 'lumtract.taste-principles/1' ? 1 : 0, 1, '>=', 'schema', '', 'diamond');
  const ps = Array.isArray(taste.principles) ? taste.principles : [];
  check('品味原则', '至少 1 条候选', ps.length >= 1 ? 1 : 0, 1, '>=', 'principles', '', 'diamond');
  const seen = new Set();
  for (const p of ps) {
    const idOk = /^T-\d{3}$/.test(p.id ?? '') && !seen.has(p.id);
    check('品味原则', `${p.id} 编号合法且唯一`, idOk ? 1 : 0, 1, '>=', 'id', '', 'diamond');
    seen.add(p.id);

    const evSnaps = p.evidence?.snapshots ?? [];
    const evCons = p.evidence?.constraints ?? [];
    const evOk =
      Array.isArray(evSnaps) &&
      evSnaps.length > 0 &&
      evSnaps.every((s) => snaps.has(s)) &&
      Array.isArray(evCons) &&
      evCons.every((c) => knownIds.has(c));
    check('品味原则', `${p.id} 证据可回溯`, evOk ? 1 : 0, 1, '>=', 'evidence', '', 'diamond');
    check('品味原则', `${p.id} 含反例与复审条件`, p.counterexample && p.revisit_on ? 1 : 0, 1, '>=', '闸门', '', 'diamond');
    check('品味原则', `${p.id} 状态合法`, ['candidate', 'active', 'retired'].includes(p.status) ? 1 : 0, 1, '>=', 'status', '', 'diamond');
    // 签署门固定检查：active 必须带人类签署者与日期（candidate/retired 自动通过）
    const signedOk =
      p.status !== 'active' || (Boolean(p.signed_by) && /^\d{4}-\d{2}-\d{2}$/.test(p.signed_at ?? ''));
    check('品味原则', `${p.id} 签署门`, signedOk ? 1 : 0, 1, '>=', '签署门', '', 'diamond');
  }
  const banned = /\b(?:Apple|Google|Material|M3|HIG|Human Interface|iOS|macOS|Android|UIKit|SwiftUI|Jetpack|Compose|Dynamic Type|SF Symbols|WCAG|Fitts|Hicks)\b/i;
  const hits = [];
  for (const p of ps) {
    for (const field of ['rule', 'trigger', 'counterexample', 'revisit_on']) {
      const text = String(p[field] ?? '');
      const match = text.match(banned);
      if (match) hits.push(`${p.id}.${field}: ${match[0]}`);
    }
  }
  check('品味原则', '原则正文无外部品牌/专有名词', hits.length, 0, '<=', 'hygiene', ' 处', 'diamond');
  if (hits.length) results[results.length - 1].detail = hits.join('；');
}

/* ── 十一 · 推导内核（单一源 + traits 路由 + 消费闭合）────── */
let kernelSpec = null;
try {
  kernelSpec = loadSpec();
} catch (err) {
  results.push({
    group: '推导内核',
    name: '规范可解析',
    actual: 0,
    need: 1,
    cmp: '>=',
    cid: 'KERNEL',
    unit: '',
    pass: false,
    hardness: 'diamond',
    detail: err.message,
  });
}
check('推导内核', '规范可解析', kernelSpec ? 1 : 0, 1, '>=', 'KERNEL', '', 'diamond');

if (kernelSpec) {
  const problems = validateSpec(kernelSpec, { solversModule });
  check('推导内核', 'registry / traits / solvers 引用一致', problems.length, 0, '<=', 'KERNEL', ' 项', 'diamond');
  if (problems.length > 0) {
    results[results.length - 1].detail = problems.join('；');
  }

  const totalConstraints = kernelSpec.constraints.length;
  check('推导内核', '约束 registry 条目完整', totalConstraints >= 65 ? 1 : 0, 1, '>=', 'registry', '', 'diamond');
  if (totalConstraints < 65) {
    results[results.length - 1].detail = `当前只解析到 ${totalConstraints} 条约束`;
  }

  const coverage = buildCoverage(kernelSpec);
  check(
    '推导内核',
    'active 原则消费闭合',
    coverage.principles.activeUnclosed.length,
    0,
    '<=',
    'T-*',
    ' 条',
    'diamond',
  );
  if (coverage.principles.activeUnclosed.length > 0) {
    results[results.length - 1].detail = `未闭合：${coverage.principles.activeUnclosed.join(', ')}`;
  }

  for (const p of kernelSpec.principles.filter((x) => x.status === 'active')) {
    const issues = validatePrincipleConsumers(p, kernelSpec);
    check('推导内核', `${p.id} 消费闭合`, issues.length === 0 ? 1 : 0, 1, '>=', 'consumers', '', 'diamond');
    if (issues.length > 0) {
      results[results.length - 1].detail = issues.join('；');
    }
  }
}

/* ── 输出 ────────────────────────────────────────────── */
const C = { g: '\x1b[32m', r: '\x1b[31m', y: '\x1b[33m', d: '\x1b[2m', b: '\x1b[1m', x: '\x1b[0m' };

// 硬度标记。方块=不可妥协，圆圈=可调
const MARK = { diamond: '◆', steel: '▪', clay: '○' };
const NAME = { diamond: '钻石', steel: '钢铁', clay: '工程阈值' };

const groups = [...new Set(results.map((r) => r.group))];

console.log('\n' + C.b + 'Lumtract · 约束校验' + C.x + C.d + '  内核 v2' + C.x + '\n');
console.log(C.d + '  ◆ 钻石/钢铁 = 不可妥协，失败即阻断' + C.x);
console.log(C.d + '  ○ 工程阈值 = 可随上下文调整，失败仅警告' + C.x + '\n');

let hardFail = 0;
let softFail = 0;
for (const g of groups) {
  console.log(C.b + '  ' + g + C.x);
  for (const r of results.filter((x) => x.group === g)) {
    const hard = r.hardness !== 'clay';
    if (!r.pass) hard ? hardFail++ : softFail++;
    const mark = r.pass
      ? C.g + '✓' + C.x
      : hard
        ? C.r + '✗' + C.x
        : C.y + '!' + C.x;
    const val = r.actual.toFixed(2) + r.unit;
    console.log(
      `    ${mark} ${MARK[r.hardness]} ${r.name.padEnd(16)} ${val.padStart(9)}  ` +
        `${C.d}需 ${r.cmp} ${r.need}${r.unit}  [${r.cid}]${C.x}`,
    );
    if (!r.pass && r.detail) console.log(`      ${C.d}${r.detail}${C.x}`);
  }
  console.log('');
}

const total = results.length;
const hardTotal = results.filter((r) => r.hardness !== 'clay').length;
const softTotal = total - hardTotal;

console.log(C.b + '  ── 汇总 ──' + C.x);
console.log(`    钻石/钢铁  ${hardTotal - hardFail}/${hardTotal} 通过` +
  (hardFail ? C.r + `  （${hardFail} 项阻断）` + C.x : C.g + '  ✓' + C.x));
console.log(`    工程阈值  ${softTotal - softFail}/${softTotal} 通过` +
  (softFail ? C.y + `  （${softFail} 项警告，不阻断）` + C.x : C.g + '  ✓' + C.x));
console.log('');

if (hardFail === 0) {
  // 措辞必须准确：有警告时不能说「全部通过」
  const okN = total - softFail;
  console.log(
    softFail > 0
      ? C.g + `  ${okN} / ${total} 通过` + C.y + `，${softFail} 项警告` + C.x
      : C.g + `  全部通过：${total} / ${total}` + C.x,
  );
  if (softFail > 0) {
    console.log(C.y + `  其中 ${softFail} 项为工程阈值警告 —— 可调整，不阻断。` + C.x);
    console.log(C.d + '  若确认要改，连同依据一并更新 tokens.ts 的 why 字段。' + C.x);
  } else {
    console.log(C.d + '  钻石约束无违反。' + C.x);
  }
  console.log(C.d + '  ⚠ 本校验【尚未固化】—— 项目未冻结，阈值仍可质疑。' + C.x + '\n');
  process.exit(0);
} else {
  console.log(C.r + `  钻石/钢铁失败 ${hardFail} 项 —— 阻断` + C.x);
  console.log(C.d + '  这些是碳基生理或硅基物理边界，任何目的不可豁免。' + C.x + '\n');
  process.exit(1);
}

