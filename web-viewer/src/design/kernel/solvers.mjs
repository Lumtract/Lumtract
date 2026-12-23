/**
 * Lumtract · 推导内核 v2 · 纯求解器层
 * ────────────────────────────────────────────────────────
 * 只放可执行、无 I/O 的求解器与边界：
 *   1. BOUNDARIES：三类边界（人类极限 / 设备协议 / 数学域）；
 *   2. resolveDesignContext：上下文入口；
 *   3. solvers：targetSize / concentricRadius / textScale / contrast /
 *      focus channel / acquisition index。
 *
 * 内核规格（约束、原则、traits、surface、覆盖账本）在 spec.mjs 与
 * compiler.mjs 中；浏览器可安全 import 本文件，不读取文件系统。
 *
 * 每个返回值带 trace；未知输入显式 unresolved，不拍默认值。
 */

import { contrastRatio, parseHex, toHex } from '../color.mjs';

export const SOLVER_VERSION = 'lumtract.kernel/2';

const freeze = Object.freeze;

/**
 * 边界注册表：只登记三类常量。
 * - human：人类感知/生理极限
 * - device：设备/平台协议边界（含浏览器协议默认）
 * - math：数学/几何定义域
 */
export const BOUNDARIES = freeze({
  cssInitialFontSizePx: freeze({
    id: 'B-css-initial-font-size',
    kind: 'device',
    value: 16,
    unit: 'px',
    constraints: [],
    source: 'CSS Fonts 初始 medium 字号；HTML 根字号基准',
    note: '只用于把浏览器根字号换算为用户文字尺度，不是设计字号表',
  }),
  touchTargetMinPx: freeze({
    id: 'B-touch-target-min',
    kind: 'human',
    value: 44,
    unit: 'px',
    constraints: ['P-010'],
    source: 'constraints.md §2.2.1 C · 成人食指接触面积 8–10mm（约 44–56px @1x）',
    note: '触控输入的最小目标；不是跨平台通用真理',
  }),
  touchTargetEdgeMinPx: freeze({
    id: 'B-touch-target-edge',
    kind: 'human',
    value: 32,
    unit: 'px',
    constraints: ['P-010'],
    source: 'constraints.md §2.2.1 C · 屏幕边缘目标无限大效应',
    note: '仅屏幕边缘方向可放宽',
  }),
  textContrastAA: freeze({
    id: 'B-wcag-text-aa',
    kind: 'device',
    value: 4.5,
    unit: ':1',
    constraints: ['P-001'],
    source: 'WCAG 2.1 AA / ADR-0009（[ENG] 合规硬门，非生理钻石）',
    note: '正文级文字的对比要求',
  }),
  textContrastAAA: freeze({
    id: 'B-wcag-text-aaa',
    kind: 'device',
    value: 7,
    unit: ':1',
    constraints: ['P-001'],
    source: 'WCAG 2.1 AAA / ADR-0009',
    note: '用户声明「增强对比」时的文字目标',
  }),
  nonTextContrast: freeze({
    id: 'B-wcag-non-text',
    kind: 'device',
    value: 3,
    unit: ':1',
    constraints: ['P-001'],
    source: 'WCAG 2.1 1.4.11 非文字对比 / ADR-0009',
    note: '边界、焦点环等非文字信息的对比要求',
  }),
});

const DEFAULT_CONTEXT = freeze({
  appearance: 'dark',
  contrast: 'standard',
  reducedMotion: false,
  textScale: 1,
  inputModality: 'touch',
  availableWidth: null,
});

function round(n, digits = 2) {
  const p = 10 ** digits;
  return Math.round(n * p) / p;
}

/** 统一上下文入口；非法值直接报错，不静默修正。 */
export function resolveDesignContext(input = {}) {
  const ctx = { ...DEFAULT_CONTEXT, ...input };
  if (!['light', 'dark'].includes(ctx.appearance)) {
    throw new Error(`appearance 只能是 light | dark，收到：${ctx.appearance}`);
  }
  if (!['standard', 'more'].includes(ctx.contrast)) {
    throw new Error(`contrast 只能是 standard | more，收到：${ctx.contrast}`);
  }
  if (!['touch', 'pointer'].includes(ctx.inputModality)) {
    throw new Error(`inputModality 只能是 touch | pointer，收到：${ctx.inputModality}`);
  }
  if (typeof ctx.reducedMotion !== 'boolean') {
    throw new Error(`reducedMotion 必须是 boolean，收到：${ctx.reducedMotion}`);
  }
  if (typeof ctx.textScale !== 'number' || !Number.isFinite(ctx.textScale) || ctx.textScale <= 0) {
    throw new Error(`textScale 必须是有限正数，收到：${ctx.textScale}`);
  }
  if (ctx.availableWidth !== null) {
    if (typeof ctx.availableWidth !== 'number' || !Number.isFinite(ctx.availableWidth) || ctx.availableWidth < 0) {
      throw new Error(`availableWidth 必须是 null 或非负有限数，收到：${ctx.availableWidth}`);
    }
  }
  return ctx;
}

/** 浏览器根字号 → 用户文字尺度（相对 CSS 初始 16px）。 */
export function resolveTextScale(rootFontSizePx) {
  const n = Number(rootFontSizePx);
  if (!Number.isFinite(n) || n <= 0) {
    return {
      status: 'unresolved',
      missing: ['有效的根字号 rootFontSizePx'],
      inputs: { rootFontSizePx },
      solverVersion: SOLVER_VERSION,
    };
  }
  const boundary = BOUNDARIES.cssInitialFontSizePx;
  return {
    status: 'resolved',
    value: round(n / boundary.value, 4),
    trace: {
      boundary: boundary.id,
      inputs: { rootFontSizePx: n },
      formula: 'rootFontSizePx / cssInitialFontSizePx',
      solverVersion: SOLVER_VERSION,
    },
  };
}

/** 目标尺寸：触控通道用 P-010 边界；无对应 profile 时显式 unresolved。 */
export function resolveTargetSize(context = DEFAULT_CONTEXT, options = {}) {
  const ctx = resolveDesignContext(context);
  if (ctx.inputModality !== 'touch') {
    return {
      status: 'unresolved',
      missing: [`${ctx.inputModality} 输入通道的目标尺寸边界`],
      inputs: { inputModality: ctx.inputModality, edge: Boolean(options.edge) },
      solverVersion: SOLVER_VERSION,
    };
  }
  const boundary = options.edge
    ? BOUNDARIES.touchTargetEdgeMinPx
    : BOUNDARIES.touchTargetMinPx;
  return {
    status: 'resolved',
    valuePx: boundary.value,
    trace: {
      boundary: boundary.id,
      constraints: boundary.constraints,
      source: boundary.source,
      inputs: { inputModality: ctx.inputModality, edge: Boolean(options.edge) },
      solverVersion: SOLVER_VERSION,
    },
  };
}

/** 同心几何：子圆角 = max(0, 容器圆角 − 子角到容器角的距离)。 */
export function resolveConcentricRadius(containerRadiusPx, insetPx) {
  const r = Number(containerRadiusPx);
  const d = Number(insetPx);
  if (!Number.isFinite(r) || r < 0 || !Number.isFinite(d) || d < 0) {
    return {
      status: 'unresolved',
      missing: ['非负有限的 containerRadiusPx 与 insetPx'],
      inputs: { containerRadiusPx, insetPx },
      solverVersion: SOLVER_VERSION,
    };
  }
  return {
    status: 'resolved',
    valuePx: round(Math.max(0, r - d), 3),
    trace: {
      formula: 'max(0, containerRadiusPx - insetPx)',
      inputs: { containerRadiusPx: r, insetPx: d },
      solverVersion: SOLVER_VERSION,
    },
  };
}

/** 焦点绘制通道：焦点环外扩 = 环宽 + 偏移；非滚动裁剪容器必须预留同等 clip-margin。 */
function parsePx(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string') {
    const m = value.trim().match(/^(-?\d+(?:\.\d+)?)px$/);
    return m ? Number(m[1]) : NaN;
  }
  return NaN;
}

export function resolveFocusChannel(args = {}) {
  const width = parsePx(args.ringWidth);
  const offset = parsePx(args.ringOffset);
  if (!Number.isFinite(width) || width < 0 || !Number.isFinite(offset) || offset < 0) {
    return {
      status: 'unresolved',
      missing: ['非负有限的 ringWidth 与 ringOffset（px 数值或 px 字符串）'],
      inputs: { ringWidth: args.ringWidth, ringOffset: args.ringOffset },
      solverVersion: SOLVER_VERSION,
    };
  }
  const reach = round(width + offset, 3);
  return {
    status: 'resolved',
    valuePx: reach,
    clipMarginPx: reach,
    ringWidthPx: width,
    ringOffsetPx: offset,
    trace: {
      constraints: ['P-001'],
      source: 'WCAG 2.4.7 / WCAG 1.4.11 / IX-12：焦点环绘制在布局外，裁剪容器必须用 clip-margin 让出绘制通道',
      formula: 'reach = ringWidth + ringOffset; clipMargin = reach',
      inputs: { ringWidth: width, ringOffset: offset },
      solverVersion: SOLVER_VERSION,
    },
  };
}

/** 对比度需求由「内容角色 × 用户对比偏好」决定。 */
export function resolveContrastRequirement(role, context = DEFAULT_CONTEXT) {
  const ctx = resolveDesignContext(context);
  if (role === 'text') {
    const boundary = ctx.contrast === 'more'
      ? BOUNDARIES.textContrastAAA
      : BOUNDARIES.textContrastAA;
    return {
      status: 'resolved',
      value: boundary.value,
      trace: {
        boundary: boundary.id,
        constraints: boundary.constraints,
        source: boundary.source,
        inputs: { role, contrast: ctx.contrast },
        solverVersion: SOLVER_VERSION,
      },
    };
  }
  if (role === 'nonText') {
    const boundary = BOUNDARIES.nonTextContrast;
    return {
      status: 'resolved',
      value: boundary.value,
      trace: {
        boundary: boundary.id,
        constraints: boundary.constraints,
        source: boundary.source,
        inputs: { role, contrast: ctx.contrast },
        solverVersion: SOLVER_VERSION,
      },
    };
  }
  return {
    status: 'unresolved',
    missing: [`未知内容角色：${role}`],
    inputs: { role },
    solverVersion: SOLVER_VERSION,
  };
}

function mixHex(from, to, t) {
  const a = parseHex(from);
  const b = parseHex(to);
  return toHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t,
  );
}

/**
 * 前景求解：给定背景、候选前景与对比要求，沿可读方向求最近满足解。
 * - 已满足 → 原样返回（steps: 0），不为了「求解」而改色；
 * - 不满足 → 在候选色与黑/白之间二分求最小移动量；
 * - 不可达 → unresolved，不假装通过。
 */
export function solveForeground({
  background,
  seed,
  role = 'text',
  context = DEFAULT_CONTEXT,
} = {}) {
  const inputs = { background, seed, role };
  let bg;
  let fg;
  try {
    parseHex(background);
    parseHex(seed);
    bg = background;
    fg = seed;
  } catch (e) {
    return {
      status: 'unresolved',
      missing: [`合法 hex 颜色（${e.message}）`],
      inputs,
      solverVersion: SOLVER_VERSION,
    };
  }

  const req = resolveContrastRequirement(role, context);
  if (req.status !== 'resolved') return { ...req, inputs };
  const required = req.value;
  const initial = contrastRatio(fg, bg);
  if (initial >= required) {
    return {
      status: 'resolved',
      value: fg.toUpperCase(),
      achieved: round(initial, 2),
      required,
      steps: 0,
      trace: {
        ...req.trace,
        inputs: { ...inputs, required, achieved: round(initial, 2) },
        formula: 'contrast(fg,bg) >= required → unchanged',
      },
      solverVersion: SOLVER_VERSION,
    };
  }

  const white = '#FFFFFF';
  const black = '#000000';
  const whiteRatio = contrastRatio(white, bg);
  const blackRatio = contrastRatio(black, bg);
  const target = whiteRatio >= blackRatio ? white : black;
  const maxRatio = Math.max(whiteRatio, blackRatio);
  if (maxRatio < required) {
    return {
      status: 'unresolved',
      missing: [`背景 ${bg} 上不存在达到 ${required}:1 的 sRGB 前景`],
      inputs: { ...inputs, required, maxAchievable: round(maxRatio, 2) },
      solverVersion: SOLVER_VERSION,
    };
  }

  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2;
    if (contrastRatio(mixHex(fg, target, mid), bg) >= required) hi = mid;
    else lo = mid;
  }
  let solved = mixHex(fg, target, hi);
  let achieved = contrastRatio(solved, bg);
  if (achieved < required) {
    solved = target;
    achieved = maxRatio;
  }
  return {
    status: 'resolved',
    value: solved,
    achieved: round(achieved, 2),
    required,
    steps: 32,
    trace: {
      ...req.trace,
      inputs: { ...inputs, required, achieved: round(achieved, 2) },
      formula: 'min t ∈ [0,1]: contrast(mix(seed, extreme, t), bg) >= required',
    },
    solverVersion: SOLVER_VERSION,
  };
}

/**
 * P-009 菲茨定律的可比较指标：仅返回无量纲 ID（bits），不伪造毫秒。
 * 公式：ID = log2(D / W + 1)。D = 目标中心到指针/起点的距离，W = 目标宽度。
 * 几何缺失或非法 → unresolved；D = 0 是合法输入（成本为 0 bits）。
 */
export function resolveAcquisitionIndex(args = {}) {
  const d = Number(args.distancePx);
  const w = Number(args.targetWidthPx);
  const valid = Number.isFinite(d) && d >= 0 && Number.isFinite(w) && w > 0;
  if (!valid) {
    return {
      status: 'unresolved',
      missing: ['非负有限的 distancePx 与正有限的 targetWidthPx'],
      inputs: { distancePx: args.distancePx, targetWidthPx: args.targetWidthPx },
      solverVersion: SOLVER_VERSION,
    };
  }
  return {
    status: 'resolved',
    indexBits: round(Math.log2(d / w + 1), 4),
    trace: {
      constraints: ['P-009'],
      source: 'constraints.md P-009 菲茨定律：MT = a + b × log2(D/W + 1)',
      formula: 'ID = log2(D/W + 1)',
      inputs: { distancePx: d, targetWidthPx: w },
      solverVersion: SOLVER_VERSION,
    },
    solverVersion: SOLVER_VERSION,
  };
}

/**
 * 索引阶梯（index ladder）：按单元序号等距排布的可导航刻度。
 * 与内容比例尺（minimap）相反：单元位置只由序号与固定节距决定，内容高度只用于 active 判定。
 * - 固定节距是屏幕边缘目标：P-010 边缘方向最小 32px（B-touch-target-edge）；
 * - 超出 maxBlockPx 时在轨道内部滚动，不压缩节距、不合并相邻单元；
 * - 返回几何、可见容量、滚动范围与 active reveal 目标，供渲染与契约测试共同消费。
 */
export function resolveIndexLadder(args = {}) {
  const count = Number(args.count);
  const pitchPx = args.pitchPx === undefined ? BOUNDARIES.touchTargetEdgeMinPx.value : Number(args.pitchPx);
  const maxBlockPx = Number(args.maxBlockPx);
  const insetPx = args.insetPx === undefined ? 0 : Number(args.insetPx);
  const fadePx = args.fadePx === undefined ? insetPx : Number(args.fadePx);
  const availableBlockPx = args.availableBlockPx === undefined || args.availableBlockPx === null
    ? null
    : Number(args.availableBlockPx);
  const baseValid =
    Number.isInteger(count) && count >= 0 &&
    Number.isFinite(pitchPx) && pitchPx > 0 &&
    Number.isFinite(maxBlockPx) && maxBlockPx > 0 &&
    Number.isFinite(insetPx) && insetPx >= 0 &&
    Number.isFinite(fadePx) && fadePx >= 0 &&
    (availableBlockPx === null || (Number.isFinite(availableBlockPx) && availableBlockPx >= 0));
  if (!baseValid) {
    return {
      status: 'unresolved',
      missing: ['整数 count>=0、正有限 pitchPx/maxBlockPx、非负 insetPx/fadePx，以及可选的非负 availableBlockPx'],
      inputs: { count: args.count, pitchPx: args.pitchPx, maxBlockPx: args.maxBlockPx, insetPx: args.insetPx, fadePx: args.fadePx, availableBlockPx: args.availableBlockPx },
      solverVersion: SOLVER_VERSION,
    };
  }
  const edgeMin = BOUNDARIES.touchTargetEdgeMinPx;
  if (pitchPx < edgeMin.value) {
    return {
      status: 'unresolved',
      missing: [`pitchPx >= ${edgeMin.value}px（${edgeMin.id} 屏幕边缘方向最小目标，禁止用压缩节距换视觉密度）`],
      inputs: { count, pitchPx, maxBlockPx, insetPx, fadePx, availableBlockPx },
      solverVersion: SOLVER_VERSION,
    };
  }
  const availableMax = availableBlockPx === null
    ? maxBlockPx
    : Math.min(maxBlockPx, availableBlockPx);
  const contentHeightPx = count === 0 ? insetPx * 2 : insetPx * 2 + count * pitchPx;
  const heightPx = Math.min(contentHeightPx, availableMax);
  const overflow = contentHeightPx > heightPx + 0.01;
  const visibleCount = Math.max(0, Math.floor((heightPx - insetPx * 2 + 0.01) / pitchPx));
  const scrollRangePx = Math.max(0, contentHeightPx - heightPx);
  const markCentersPx = Array.from({ length: count }, (_, i) => round(insetPx + i * pitchPx + pitchPx / 2, 2));
  const pointerIndexAt = (offsetY, scrollTop = 0) => {
    if (count === 0) return -1;
    const local = Number(offsetY) + Number(scrollTop) - insetPx;
    if (!Number.isFinite(local)) return -1;
    return Math.max(0, Math.min(count - 1, Math.floor(local / pitchPx)));
  };
  const activeScrollTop = (index, currentScrollTop = 0) => {
    if (count === 0 || index < 0 || index >= count || !overflow) return 0;
    const center = markCentersPx[index];
    const top = Number(currentScrollTop) || 0;
    const fade = Math.min(fadePx, Math.max(0, (heightPx - pitchPx) / 2));
    const visibleTop = top + fade;
    const visibleBottom = top + heightPx - fade;
    if (center >= visibleTop && center <= visibleBottom) return round(top, 2);
    return round(Math.max(0, Math.min(scrollRangePx, center - heightPx / 2)), 2);
  };
  return {
    status: 'resolved',
    value: {
      pitchPx,
      heightPx: round(heightPx, 2),
      contentHeightPx: round(contentHeightPx, 2),
      maxBlockPx: round(availableMax, 2),
      overflow,
      visibleCount,
      scrollRangePx: round(scrollRangePx, 2),
      markCentersPx,
      pointerIndexAt,
      activeScrollTop,
    },
    trace: {
      constraints: ['P-009', 'P-010', 'P-021', 'P-022'],
      boundaries: [edgeMin.id],
      source: 'constraints.md P-010 屏幕边缘方向 32px 目标；DSH TurnNavigator 固定节距回合阶梯（10px）与 ChatGPT prompt rail 紧凑索引哲学',
      formula: 'contentHeight = inset*2 + count*pitch; height = min(contentHeight, maxBlock); center[i] = inset + i*pitch + pitch/2; position depends only on i, never contentHeight',
      inputs: { count, pitchPx, maxBlockPx, insetPx, fadePx, availableBlockPx },
      solverVersion: SOLVER_VERSION,
    },
    solverVersion: SOLVER_VERSION,
  };
}

/**
 * 求解器目录是“原则消费”的第一类结构化证据：
 * 内核据此判断哪些约束已有可执行消费者，不靠另写一份手填账本。
 * 只登记真正由 solver 消费的约束；没有 solver 的约束保持 gap，等待契约/测试承接。
 */
export const SOLVER_CATALOG = freeze({
  resolveDesignContext: freeze({ constraints: [] }),
  resolveTextScale: freeze({ constraints: [] }),
  resolveTargetSize: freeze({ constraints: ['P-010'] }),
  resolveConcentricRadius: freeze({ constraints: [] }),
  resolveFocusChannel: freeze({ constraints: ['P-001', 'N-021'] }),
  resolveContrastRequirement: freeze({ constraints: ['P-001'] }),
  solveForeground: freeze({ constraints: ['P-001'] }),
  resolveAcquisitionIndex: freeze({ constraints: ['P-009'] }),
  resolveIndexLadder: freeze({ constraints: ['P-009', 'P-010', 'P-021', 'P-022'] }),
});