/**
 * Lumtract · 推导内核 v2 · 规范装载与消费闭合
 * ────────────────────────────────────────────────────────
 * Node-only。单一事实源仍然是已有的 Markdown 约束库与 taste/principles.json；
 * 本文件不复制它们的内容，只做：
 *   1. 解析约束表 → 结构化 registry（ID / 硬度 / 边界 / 要求）；
 *   2. 校验原则、traits、求解器目录的引用完整性；
 *   3. traits → 适用约束（resolveApplicableConstraints）；
 *   4. surface spec → consumer closure 报告（compileSurface）；
 *   5. 全局覆盖账本（buildCoverage）：自动算，不手填。
 *
 * 错误语义：未知/缺失/空消费者一律显式 unresolved，不静默通过。
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOLVER_CATALOG } from './solvers.mjs';

export const KERNEL_VERSION = 'lumtract.kernel/2';
export const SURFACE_SCHEMA = 'lumtract.surface/1';
export const SURFACE_REPORT_SCHEMA = 'lumtract.surface-report/1';

const KERNEL_DIR = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(KERNEL_DIR, '../../../..');
const TRAITS_PATH = join(KERNEL_DIR, 'spec', 'traits.json');

const CONSTRAINT_ROW = /^\|\s*\*\*([PCLRDN]-\d{3})\*\*\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|$/;
const ALLOWED_STATUS = new Set(['candidate', 'active', 'retired']);
export const CONSUMER_KINDS = new Set([
  'solver',
  'guide',
  'contract',
  'test',
  'audit',
  'artifact',
  'surface',
]);

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function parseHardness(label) {
  if (/钻石/.test(label)) return 'diamond';
  if (/钢铁/.test(label)) return 'steel';
  return 'clay';
}

/** 解析 constraints*.md 的表格行；只认五列约束行，其他内容不碰。 */
export function parseConstraintsMarkdown(markdown, source = 'constraints.md') {
  const rows = [];
  for (const line of markdown.split('\n')) {
    const m = line.match(CONSTRAINT_ROW);
    if (!m) continue;
    const [, id, statement, hardnessLabel, boundaryType, requirement] = m;
    rows.push({
      id,
      statement,
      hardnessLabel,
      hardness: parseHardness(hardnessLabel),
      boundaryType,
      requirement,
      source,
    });
  }
  return rows;
}

export function loadSpec(options = {}) {
  const root = options.root ?? REPO_ROOT;
  const docs = join(root, 'web-viewer', 'public', 'docs');
  const main = parseConstraintsMarkdown(
    readFileSync(join(docs, 'constraints.md'), 'utf8'),
    'web-viewer/public/docs/constraints.md',
  );
  const nav = parseConstraintsMarkdown(
    readFileSync(join(docs, 'constraints-navigation.md'), 'utf8'),
    'web-viewer/public/docs/constraints-navigation.md',
  );
  const constraints = [...main, ...nav];
  const constraintById = Object.fromEntries(constraints.map((c) => [c.id, c]));

  const traitsFile = readJson(TRAITS_PATH);
  const principlesFile = readJson(join(root, 'taste', 'principles.json'));
  const guideText = readFileSync(
    join(docs, 'engineering-guide', 'interaction', 'feedback-and-states.md'),
    'utf8',
  );

  return {
    kernelVersion: KERNEL_VERSION,
    root,
    constraints,
    constraintById,
    traits: traitsFile.traits,
    traitsMeta: { schema: traitsFile.schema, version: traitsFile.version },
    principles: principlesFile.principles,
    principlesMeta: {
      schema: principlesFile.schema,
      updatedAt: principlesFile.updated_at,
    },
    guideText,
    solverCatalog: SOLVER_CATALOG,
  };
}

export function validateConsumerRef(consumer, spec, options = {}) {
  const issues = [];
  if (!consumer || typeof consumer !== 'object') {
    return ['consumer 必须是对象'];
  }
  if (!CONSUMER_KINDS.has(consumer.kind)) {
    issues.push(`未知 consumer.kind: ${String(consumer.kind)}`);
  }
  if (typeof consumer.ref !== 'string' || !consumer.ref.trim()) {
    issues.push('consumer.ref 必须是非空字符串');
    return issues;
  }
  if (consumer.kind === 'guide' || consumer.kind === 'contract') {
    if (!spec.guideText.includes(consumer.ref)) {
      issues.push(`guide/contract 引用在交互指南中不存在: ${consumer.ref}`);
    }
  }
  if (consumer.kind === 'solver') {
    const solverName = consumer.ref.split(/[.#(]/)[0];
    if (spec.solverCatalog && !Object.hasOwn(spec.solverCatalog, solverName)) {
      issues.push(`solver consumer 未在 SOLVER_CATALOG 注册: ${consumer.ref}`);
    }
  }
  if (
    options.baseDir &&
    ['test', 'audit', 'artifact'].includes(consumer.kind)
  ) {
    const path = join(options.baseDir, consumer.ref);
    if (!existsSync(path)) {
      issues.push(`consumer 文件不存在（baseDir=${options.baseDir}）: ${consumer.ref}`);
    }
  }
  return issues;
}

export function validatePrincipleConsumers(principle, spec, options = {}) {
  const issues = [];
  if (!principle || typeof principle !== 'object') return ['原则必须是对象'];
  if (!Array.isArray(principle.consumers)) {
    issues.push('缺少 consumers 数组');
    return issues;
  }
  if (principle.consumers.length === 0) {
    issues.push('consumers 不能为空（至少一个真实消费者）');
  }
  principle.consumers.forEach((consumer, index) => {
    for (const issue of validateConsumerRef(consumer, spec, options)) {
      issues.push(`consumers[${index}]: ${issue}`);
    }
  });
  return issues;
}

/** 校验 registry 的引用完整性；返回问题列表（空数组=通过）。 */
export function validateSpec(spec, options = {}) {
  const problems = [];
  if (!spec?.constraints?.length) problems.push('约束库为空');
  const seen = new Set();
  for (const c of spec.constraints) {
    if (seen.has(c.id)) problems.push(`重复约束 ID: ${c.id}`);
    seen.add(c.id);
    if (!c.requirement) problems.push(`约束 ${c.id} 缺少要求列`);
  }
  const known = (id) => Object.hasOwn(spec.constraintById, id);

  if (!spec.traits || typeof spec.traits !== 'object') {
    problems.push('traits 规格缺失');
  } else {
    const traitEntries = Object.entries(spec.traits);
    if (traitEntries.length === 0) problems.push('traits 规格为空');
    for (const [name, trait] of traitEntries) {
      if (!Array.isArray(trait.constraints) || trait.constraints.length === 0) {
        problems.push(`trait ${name} 未声明 constraints`);
        continue;
      }
      for (const cid of trait.constraints) {
        if (!known(cid)) problems.push(`trait ${name} 引用未知约束 ${cid}`);
      }
    }
  }

  const solversModule = options.solversModule;
  for (const [solverName, entry] of Object.entries(spec.solverCatalog ?? {})) {
    if (solversModule && typeof solversModule[solverName] !== 'function') {
      problems.push(`solver 目录登记了不存在的导出: ${solverName}`);
    }
    for (const cid of entry.constraints ?? []) {
      if (!known(cid)) problems.push(`solver ${solverName} 引用未知约束 ${cid}`);
    }
  }

  const pids = new Set();
  for (const p of spec.principles ?? []) {
    if (!p.id) {
      problems.push('存在缺少 id 的原则');
      continue;
    }
    if (pids.has(p.id)) problems.push(`重复原则 ID: ${p.id}`);
    pids.add(p.id);
    if (!ALLOWED_STATUS.has(p.status)) problems.push(`原则 ${p.id} 状态非法: ${p.status}`);
    for (const cid of p.evidence?.constraints ?? []) {
      if (!known(cid)) problems.push(`原则 ${p.id} 引用未知约束 ${cid}`);
    }
    if (p.status === 'active') {
      if (!p.signed_by) problems.push(`active 原则 ${p.id} 缺少 signed_by`);
      for (const issue of validatePrincipleConsumers(p, spec, options)) {
        problems.push(`active 原则 ${p.id} 消费未闭合: ${issue}`);
      }
    } else if (p.consumers !== undefined) {
      for (const issue of validatePrincipleConsumers(p, spec, options)) {
        problems.push(`原则 ${p.id} consumers 非法: ${issue}`);
      }
    }
  }
  return problems;
}

/** traits → 适用约束；未知 trait 显式 unresolved。 */
export function resolveApplicableConstraints(traits, traitMap) {
  if (!Array.isArray(traits) || traits.length === 0) {
    return {
      status: 'unresolved',
      reason: 'traits 必须是非空数组',
      traits: traits ?? null,
      constraints: [],
      unknownTraits: [],
    };
  }
  if (!traitMap || typeof traitMap !== 'object') {
    return {
      status: 'unresolved',
      reason: 'trait 规格未加载',
      traits,
      constraints: [],
      unknownTraits: [],
    };
  }
  const unknownTraits = [...new Set(traits.filter((t) => !traitMap[t]))];
  if (unknownTraits.length > 0) {
    return {
      status: 'unresolved',
      reason: `未知 trait: ${unknownTraits.join(', ')}`,
      traits,
      constraints: [],
      unknownTraits,
    };
  }
  const constraints = new Set();
  const traces = [];
  for (const trait of traits) {
    const list = traitMap[trait].constraints ?? [];
    list.forEach((cid) => constraints.add(cid));
    traces.push({ trait, constraints: [...list] });
  }
  return {
    status: 'resolved',
    traits: [...new Set(traits)],
    constraints: [...constraints].sort(),
    traces,
    unknownTraits: [],
  };
}

/**
 * Surface spec → consumer closure。
 * surface spec 声明 traits 与每个适用约束的真实消费者；这里不补猜消费者。
 */
export function compileSurface(surfaceSpec, options = {}) {
  const spec = options.spec ?? loadSpec(options);
  const issues = [];
  const base = {
    schema: SURFACE_REPORT_SCHEMA,
    kernelVersion: KERNEL_VERSION,
    surface: {
      id: surfaceSpec?.id ?? null,
      title: surfaceSpec?.title ?? null,
      version: surfaceSpec?.version ?? null,
    },
    traits: Array.isArray(surfaceSpec?.traits) ? surfaceSpec.traits : [],
    applicableConstraints: [],
    consumed: [],
    missingConstraints: [],
    invalidConsumers: [],
    extraConstraints: [],
    issues,
  };

  if (surfaceSpec?.schema !== SURFACE_SCHEMA) {
    issues.push(`surface.schema 必须是 ${SURFACE_SCHEMA}`);
  }
  if (typeof surfaceSpec?.id !== 'string' || !surfaceSpec.id.trim()) {
    issues.push('surface.id 必须是非空字符串');
  }
  if (surfaceSpec && typeof surfaceSpec.constraints !== 'object') {
    issues.push('surface.constraints 必须是对象');
  }

  const applicable = resolveApplicableConstraints(surfaceSpec?.traits, spec.traits);
  if (applicable.status !== 'resolved') {
    issues.push(applicable.reason ?? 'traits 无法求解适用约束');
    return {
      ...base,
      status: 'unresolved',
      unknownTraits: applicable.unknownTraits ?? [],
      issues: [...issues],
    };
  }
  base.applicableConstraints = applicable.constraints;
  base.traitTraces = applicable.traces;

  const declared = surfaceSpec.constraints ?? {};
  for (const cid of Object.keys(declared)) {
    if (!Object.hasOwn(spec.constraintById, cid)) {
      issues.push(`surface 引用了未知约束 ${cid}`);
    }
  }

  for (const cid of applicable.constraints) {
    const entry = declared[cid];
    const consumers = Array.isArray(entry?.consumers) ? entry.consumers : [];
    if (consumers.length === 0) {
      base.missingConstraints.push(cid);
      continue;
    }
    let ok = true;
    consumers.forEach((consumer, index) => {
      for (const issue of validateConsumerRef(consumer, spec, options)) {
        ok = false;
        base.invalidConsumers.push({ constraint: cid, index, consumer, issue });
      }
    });
    if (ok) base.consumed.push({ constraint: cid, consumers });
  }

  for (const cid of Object.keys(declared)) {
    if (applicable.constraints.includes(cid)) continue;
    base.extraConstraints.push(cid);
    const consumers = Array.isArray(declared[cid]?.consumers) ? declared[cid].consumers : [];
    consumers.forEach((consumer, index) => {
      for (const issue of validateConsumerRef(consumer, spec, options)) {
        base.invalidConsumers.push({ constraint: cid, index, consumer, issue });
      }
    });
  }

  const complete = base.missingConstraints.length === 0 && base.invalidConsumers.length === 0 && issues.length === 0;
  return {
    ...base,
    status: complete ? 'resolved' : 'unresolved',
  };
}

/** 全局覆盖账本：只统计真实、可定位的消费者；没有 solver 的约束诚实标 gap。 */
export function buildCoverage(spec = loadSpec()) {
  const solverConsumers = {};
  for (const [solver, entry] of Object.entries(spec.solverCatalog ?? {})) {
    for (const cid of entry.constraints ?? []) {
      (solverConsumers[cid] ??= []).push({ kind: 'solver', ref: solver });
    }
  }
  const constraintIds = spec.constraints.map((c) => c.id);
  const unconsumed = constraintIds.filter((cid) => !solverConsumers[cid]?.length);
  const active = spec.principles.filter((p) => p.status === 'active');
  const candidatesWithConsumers = spec.principles.filter(
    (p) => p.status === 'candidate' && Array.isArray(p.consumers) && p.consumers.length > 0,
  );
  const activeUnclosed = active.filter(
    (p) => validatePrincipleConsumers(p, spec).length > 0,
  );
  return {
    kernelVersion: KERNEL_VERSION,
    constraints: {
      total: constraintIds.length,
      solverConsumed: Object.keys(solverConsumers).length,
      solverConsumerMap: solverConsumers,
      unconsumed: { count: unconsumed.length, ids: unconsumed },
    },
    principles: {
      total: spec.principles.length,
      active: active.length,
      activeUnclosed: activeUnclosed.map((p) => p.id),
      candidatesWithConsumers: candidatesWithConsumers.map((p) => ({
        id: p.id,
        consumers: p.consumers,
      })),
    },
    solvers: Object.keys(spec.solverCatalog ?? {}),
    generatedFrom: 'loadSpec(SOLVER_CATALOG, traits, principles)',
  };
}