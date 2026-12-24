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

import { composite, contrastRatio, deltaL, parseHex, toHex } from '../color.mjs';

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
  largeTextContrast: freeze({
    id: 'B-wcag-large-text',
    kind: 'device',
    value: 3,
    unit: ':1',
    constraints: ['P-001'],
    source: 'WCAG 2.1 1.4.3 大字号文字（≥18pt 或 ≥14pt 粗体）/ ADR-0009',
    note: '大字号/粗体内容的较低对比底线；不降低正文要求',
  }),
  nonTextContrastEnhanced: freeze({
    id: 'B-enhanced-non-text',
    kind: 'device',
    value: 4.5,
    unit: ':1',
    constraints: ['P-001'],
    source: '[ENG] ADR-0009 增强对比档工程值',
    note: '用户声明增强对比时，大字号/粗体与非文字控件抬到 4.5:1；是工程陶土，不是生理钻石',
  }),
  disabledContrast: freeze({
    id: 'B-disabled-legibility',
    kind: 'device',
    value: 3,
    unit: ':1',
    constraints: ['P-001'],
    source: '[ENG] 禁用态可读性底线（WCAG 豁免禁用控件，此处只保最低可辨认）',
    note: '禁用态保持可读但不抬高到正文级，避免看起来仍可操作',
  }),
  motionFeedbackMaxMs: freeze({
    id: 'B-motion-feedback',
    kind: 'device',
    value: 100,
    unit: 'ms',
    constraints: ['P-004'],
    source: 'constraints.md P-004 / ADR-0009 首次可感反馈 ≤100ms',
    note: '按压/点击反馈的完成上限，不是所有状态的时长',
  }),
  motionAttentionMinMs: freeze({
    id: 'B-motion-attention-min',
    kind: 'human',
    value: 200,
    unit: 'ms',
    constraints: ['P-005'],
    source: 'constraints.md P-005 注意力切换舒适窗下限',
    note: '状态/进入/退出转场不得低于此值（减少动态与手势跟手除外）',
  }),
  motionAttentionMaxMs: freeze({
    id: 'B-motion-attention-max',
    kind: 'human',
    value: 350,
    unit: 'ms',
    constraints: ['P-005'],
    source: 'constraints.md P-005 注意力切换舒适窗上限',
    note: '外部体系更长的转场默认值不能覆盖此钻石上限',
  }),
  motionInterruptMaxMs: freeze({
    id: 'B-motion-interrupt',
    kind: 'human',
    value: 600,
    unit: 'ms',
    constraints: ['P-006'],
    source: 'constraints.md P-006 600ms 心流打断阈值',
    note: '一次性引导必须在此之前结束，且每会话最多 3 次',
  }),
});

const DEFAULT_CONTEXT = freeze({
  appearance: 'dark',
  contrast: 'standard',
  reducedMotion: false,
  reducedTransparency: false,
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
  if (typeof ctx.reducedTransparency !== 'boolean') {
    throw new Error(`reducedTransparency 必须是 boolean，收到：${ctx.reducedTransparency}`);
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

/** 对比度需求由「内容角色 × 内容尺度 × 用户对比偏好」决定。 */
export function resolveContrastRequirement(role, context = DEFAULT_CONTEXT) {
  const ctx = resolveDesignContext(context);
  let boundary;
  if (role === 'text' || role === 'body') {
    boundary = ctx.contrast === 'more'
      ? BOUNDARIES.textContrastAAA
      : BOUNDARIES.textContrastAA;
  } else if (role === 'largeText' || role === 'boldText') {
    boundary = ctx.contrast === 'more'
      ? BOUNDARIES.nonTextContrastEnhanced
      : BOUNDARIES.largeTextContrast;
  } else if (role === 'nonText') {
    boundary = ctx.contrast === 'more'
      ? BOUNDARIES.nonTextContrastEnhanced
      : BOUNDARIES.nonTextContrast;
  } else if (role === 'disabled') {
    // 禁用态不随增强对比抬到正文级：保持可辨认，同时不伪装成可操作。
    boundary = BOUNDARIES.disabledContrast;
  } else {
    return {
      status: 'unresolved',
      missing: [`未知内容角色：${role}`],
      inputs: { role },
      solverVersion: SOLVER_VERSION,
    };
  }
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
 * 两种命中模式：
 * - per-cell（默认）：每个单元独立承担屏幕边缘目标，节距 >= P-010 边缘下限 32px；
 * - continuousTarget：整条轨道是单一连续命中带（宽 >= 44px、高 >= 边缘下限 32px），
 *   视觉节距可与命中尺寸分离，精确选择由展开目录的 44px 行承担。
 * - 超出 maxBlockPx 时在轨道内部滚动，不压缩节距、不合并相邻单元；
 * - 返回几何、可见容量、滚动范围与 active reveal 目标，供渲染与契约测试共同消费。
 */
export function resolveIndexLadder(args = {}) {
  const count = Number(args.count);
  const pitchPx = args.pitchPx === undefined ? BOUNDARIES.touchTargetEdgeMinPx.value : Number(args.pitchPx);
  const maxBlockPx = Number(args.maxBlockPx);
  const insetPx = args.insetPx === undefined ? 0 : Number(args.insetPx);
  const fadePx = args.fadePx === undefined ? insetPx : Number(args.fadePx);
  const continuousTarget = args.continuousTarget === true;
  const targetWidthPx = args.targetWidthPx === undefined ? null : Number(args.targetWidthPx);
  const availableBlockPx = args.availableBlockPx === undefined || args.availableBlockPx === null
    ? null
    : Number(args.availableBlockPx);
  const baseValid =
    Number.isInteger(count) && count >= 0 &&
    Number.isFinite(pitchPx) && pitchPx > 0 &&
    Number.isFinite(maxBlockPx) && maxBlockPx > 0 &&
    Number.isFinite(insetPx) && insetPx >= 0 &&
    Number.isFinite(fadePx) && fadePx >= 0 &&
    (availableBlockPx === null || (Number.isFinite(availableBlockPx) && availableBlockPx >= 0)) &&
    (!continuousTarget || (Number.isFinite(targetWidthPx) && targetWidthPx > 0));
  if (!baseValid) {
    return {
      status: 'unresolved',
      missing: ['整数 count>=0、正有限 pitchPx/maxBlockPx、非负 insetPx/fadePx，以及可选的非负 availableBlockPx；continuousTarget 时还需正有限 targetWidthPx'],
      inputs: { count: args.count, pitchPx: args.pitchPx, maxBlockPx: args.maxBlockPx, insetPx: args.insetPx, fadePx: args.fadePx, availableBlockPx: args.availableBlockPx, continuousTarget, targetWidthPx: args.targetWidthPx },
      solverVersion: SOLVER_VERSION,
    };
  }
  const edgeMin = BOUNDARIES.touchTargetEdgeMinPx;
  const hitMin = BOUNDARIES.touchTargetMinPx;
  if (!continuousTarget && pitchPx < edgeMin.value) {
    return {
      status: 'unresolved',
      missing: [`pitchPx >= ${edgeMin.value}px（${edgeMin.id} 屏幕边缘方向最小目标，禁止用压缩节距换视觉密度）`],
      inputs: { count, pitchPx, maxBlockPx, insetPx, fadePx, availableBlockPx, continuousTarget, targetWidthPx },
      solverVersion: SOLVER_VERSION,
    };
  }
  if (continuousTarget && targetWidthPx < hitMin.value) {
    return {
      status: 'unresolved',
      missing: [`targetWidthPx >= ${hitMin.value}px（${hitMin.id} 触控最小目标；连续命中带必须达到完整触控宽度）`],
      inputs: { count, pitchPx, maxBlockPx, insetPx, fadePx, availableBlockPx, continuousTarget, targetWidthPx },
      solverVersion: SOLVER_VERSION,
    };
  }
  const availableMax = availableBlockPx === null
    ? maxBlockPx
    : Math.min(maxBlockPx, availableBlockPx);
  const contentHeightPx = count === 0 ? insetPx * 2 : insetPx * 2 + count * pitchPx;
  const heightPx = Math.min(contentHeightPx, availableMax);
  const overflow = contentHeightPx > heightPx + 0.01;
  if (continuousTarget && count >= 2 && heightPx < edgeMin.value) {
    return {
      status: 'unresolved',
      missing: [`连续命中带高度 >= ${edgeMin.value}px（${edgeMin.id} 屏幕边缘方向最小目标）；当前只有 ${round(heightPx, 2)}px`],
      inputs: { count, pitchPx, maxBlockPx, insetPx, fadePx, availableBlockPx, continuousTarget, targetWidthPx },
      solverVersion: SOLVER_VERSION,
    };
  }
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
      target: continuousTarget
        ? { mode: 'continuous', perTurnTarget: false, widthPx: targetWidthPx, heightPx: round(heightPx, 2), minWidthPx: hitMin.value, minHeightPx: edgeMin.value }
        : { mode: 'per-cell', perTurnTarget: true, widthPx: hitMin.value, heightPx: pitchPx, minWidthPx: hitMin.value, minHeightPx: edgeMin.value },
      pointerIndexAt,
      activeScrollTop,
    },
    trace: {
      constraints: ['P-009', 'P-010', 'P-021', 'P-022'],
      boundaries: continuousTarget ? [hitMin.id, edgeMin.id] : [edgeMin.id],
      source: 'constraints.md P-010 触控/屏幕边缘目标；参考实现中的紧凑固定节距轨道 + hover 展开 44px 行目录的索引哲学',
      formula: 'contentHeight = inset*2 + count*pitch; height = min(contentHeight, maxBlock); center[i] = inset + i*pitch + pitch/2; position depends only on i, never contentHeight; continuousTarget checks whole-strip width/height instead of per-cell pitch',
      inputs: { count, pitchPx, maxBlockPx, insetPx, fadePx, availableBlockPx, continuousTarget, targetWidthPx },
      solverVersion: SOLVER_VERSION,
    },
    solverVersion: SOLVER_VERSION,
  };
}

export const MOTION_EASINGS = freeze({
  standard: 'cubic-bezier(.2, 0, 0, 1)',
  enter: 'cubic-bezier(0, 0, .2, 1)',
  exit: 'cubic-bezier(.4, 0, 1, 1)',
  emphasized: 'cubic-bezier(.2, .8, .2, 1)',
});

export const MOTION_ROLE_SPECS = freeze({
  feedback: freeze({ durationMs: 100, easing: MOTION_EASINGS.standard, spatial: false }),
  state: freeze({ durationMs: 200, easing: MOTION_EASINGS.standard, spatial: false }),
  enter: freeze({ durationMs: 320, easing: MOTION_EASINGS.enter, spatial: true }),
  exit: freeze({ durationMs: 220, easing: MOTION_EASINGS.exit, spatial: true }),
  move: freeze({ durationMs: 260, easing: MOTION_EASINGS.enter, spatial: true }),
  guidance: freeze({ durationMs: 520, easing: MOTION_EASINGS.emphasized, spatial: true }),
});

const STATE_LAYER_ALPHAS = freeze({
  hover: 0.08,
  pressed: 0.10,
  focus: 0.10,
  dragged: 0.16,
});

const COLOR_ROLE_KEYS = freeze([
  'canvas',
  'surface',
  'raised',
  'overlay',
  'contentPrimary',
  'contentSecondary',
  'contentTertiary',
  'contentDisabled',
  'accent',
  'accentContent',
  'accentContainer',
  'accentContainerContent',
  'border',
  'borderStrong',
  'scrim',
]);

const TYPE_ROLE_SPECS = freeze({
  body: freeze({ sizePx: 14, lineHeightPx: 22, weight: 400, measure: '68ch' }),
  label: freeze({ sizePx: 12, lineHeightPx: 18, weight: 500, measure: null }),
  title: freeze({ sizePx: 16, lineHeightPx: 24, weight: 600, measure: '48ch' }),
  caption: freeze({ sizePx: 10, lineHeightPx: 15, weight: 500, measure: null }),
});

function rgbaOf(hex, alpha) {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${round(alpha, 3)})`;
}

function contrastOf(a, b) {
  return round(contrastRatio(a, b), 2);
}

/**
 * 语义色角色求解：把「表面容器 ↔ 内容角色」成对验证。
 * - 标准对比：调色板必须自己达标；不静默改色，不达标具名 unresolved。
 * - 增强对比：先解内容色；若该容器色在 sRGB 内无前景可达（如品牌蓝配深字），
 *   再沿亮度方向推容器色，记录 adjustments 供 CSS 覆盖，不隐藏改动。
 */
export function resolveColorRoles({
  palettes,
  palette,
  appearance = 'dark',
  context = DEFAULT_CONTEXT,
} = {}) {
  const ctx = resolveDesignContext({ ...context, appearance });
  const source = palette ?? palettes?.[ctx.appearance];
  if (!source || typeof source !== 'object') {
    return {
      status: 'unresolved',
      missing: [`缺少 ${ctx.appearance} 外观的调色板`],
      inputs: { appearance: ctx.appearance },
      solverVersion: SOLVER_VERSION,
    };
  }
  const missing = [];
  const invalid = [];
  const resolved = {};
  for (const key of COLOR_ROLE_KEYS) {
    if (typeof source[key] !== 'string' || source[key].trim() === '') {
      missing.push(key);
      continue;
    }
    if (key === 'scrim') {
      resolved[key] = source[key];
      continue;
    }
    try {
      parseHex(source[key]);
      resolved[key] = source[key].toUpperCase();
    } catch (e) {
      invalid.push(`${key}: ${e.message}`);
    }
  }
  if (missing.length || invalid.length) {
    return {
      status: 'unresolved',
      missing,
      invalid,
      inputs: { appearance: ctx.appearance },
      solverVersion: SOLVER_VERSION,
    };
  }

  const failures = [];
  const adjustments = [];
  const pairs = [];
  const bodyReq = resolveContrastRequirement('body', ctx).value;
  const disabledReq = resolveContrastRequirement('disabled', ctx).value;
  const neutralSurfaces = ['canvas', 'surface', 'raised'];

  for (const contentKey of ['contentPrimary', 'contentSecondary', 'contentTertiary']) {
    const seed = resolved[contentKey];
    const required = bodyReq;
    if (ctx.contrast === 'more') {
      const worstSurface = neutralSurfaces.reduce((worst, key) =>
        contrastRatio(seed, resolved[key]) < contrastRatio(seed, resolved[worst]) ? key : worst,
      );
      const solved = solveForeground({
        background: resolved[worstSurface],
        seed,
        role: 'body',
        context: ctx,
      });
      if (solved.status !== 'resolved') {
        failures.push({ surface: worstSurface, content: contentKey, required, maxAchievable: solved.inputs?.maxAchievable ?? null });
        continue;
      }
      const candidate = solved.value;
      const stillFailing = neutralSurfaces.filter((surfaceKey) => contrastRatio(candidate, resolved[surfaceKey]) < required);
      if (stillFailing.length) {
        failures.push({ surface: stillFailing[0], content: contentKey, required, actual: contrastOf(candidate, resolved[stillFailing[0]]) });
        continue;
      }
      if (candidate !== seed) {
        adjustments.push({ role: contentKey, from: seed, to: candidate, reason: `enhanced contrast requires ${required}:1` });
        resolved[contentKey] = candidate;
      }
    }
    for (const surfaceKey of neutralSurfaces) {
      const actual = contrastOf(resolved[contentKey], resolved[surfaceKey]);
      const pass = actual >= required;
      pairs.push({ surface: surfaceKey, content: contentKey, contrast: actual, required, pass });
      if (!pass) failures.push({ surface: surfaceKey, content: contentKey, required, actual });
    }
  }

  for (const surfaceKey of neutralSurfaces) {
    const actual = contrastOf(resolved.contentDisabled, resolved[surfaceKey]);
    const pass = actual >= disabledReq;
    pairs.push({ surface: surfaceKey, content: 'contentDisabled', contrast: actual, required: disabledReq, pass });
    if (!pass) failures.push({ surface: surfaceKey, content: 'contentDisabled', required: disabledReq, actual });
  }

  const accentPairs = [
    ['accent', 'accentContent'],
    ['accentContainer', 'accentContainerContent'],
  ];
  for (const [surfaceKey, contentKey] of accentPairs) {
    const required = bodyReq;
    let bg = resolved[surfaceKey];
    let fg = resolved[contentKey];
    let actual = contrastOf(fg, bg);
    if (actual >= required) {
      pairs.push({ surface: surfaceKey, content: contentKey, contrast: actual, required, pass: true });
      continue;
    }
    if (ctx.contrast === 'standard') {
      pairs.push({ surface: surfaceKey, content: contentKey, contrast: actual, required, pass: false });
      failures.push({ surface: surfaceKey, content: contentKey, required, actual });
      continue;
    }
    const fgSolved = solveForeground({ background: bg, seed: fg, role: 'body', context: ctx });
    if (fgSolved.status === 'resolved' && contrastRatio(fgSolved.value, bg) >= required) {
      fg = fgSolved.value;
      resolved[contentKey] = fg;
      actual = contrastOf(fg, bg);
      adjustments.push({ role: contentKey, from: source[contentKey], to: fg, reason: `enhanced contrast requires ${required}:1` });
      pairs.push({ surface: surfaceKey, content: contentKey, contrast: actual, required, pass: true });
      continue;
    }
    // 容器色自身在 sRGB 内没有足够对比的前景：沿亮度方向推容器色，保留内容色。
    const contentIsDark = relativeLuminanceOf(fg) < 0.5;
    const targetBg = contentIsDark ? '#FFFFFF' : '#000000';
    const maxWithContent = contrastRatio(fg, targetBg);
    if (maxWithContent < required) {
      pairs.push({ surface: surfaceKey, content: contentKey, contrast: actual, required, pass: false });
      failures.push({ surface: surfaceKey, content: contentKey, required, actual, maxAchievable: round(maxWithContent, 2) });
      continue;
    }
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 32; i++) {
      const mid = (lo + hi) / 2;
      if (contrastRatio(fg, mixHex(bg, targetBg, mid)) >= required) hi = mid;
      else lo = mid;
    }
    const solvedBg = mixHex(bg, targetBg, hi);
    resolved[surfaceKey] = solvedBg;
    adjustments.push({ role: surfaceKey, from: bg, to: solvedBg, reason: `container hue needed ${required}:1 with seeded content` });
    actual = contrastOf(fg, solvedBg);
    pairs.push({ surface: surfaceKey, content: contentKey, contrast: actual, required, pass: actual >= required });
    if (actual < required) failures.push({ surface: surfaceKey, content: contentKey, required, actual });
  }

  const separations = [];
  const separationChecks = [
    ['surface', 'canvas'],
    ['raised', 'surface'],
    ['border', 'canvas'],
    ['borderStrong', 'canvas'],
  ];
  for (const [a, b] of separationChecks) {
    const delta = round(deltaL(resolved[a], resolved[b]), 2);
    const pass = delta >= 1;
    separations.push({ surface: a, backdrop: b, deltaL: delta, required: 1, pass });
    if (!pass) failures.push({ separation: `${a}/${b}`, required: 1, actual: delta });
  }

  if (failures.length) {
    return {
      status: 'unresolved',
      value: { roles: resolved, pairs, separations, adjustments },
      missing: failures.map((f) => f.separation
        ? `${f.separation} ΔL* ${f.actual} < ${f.required}`
        : `${f.content} on ${f.surface} ${f.actual}${f.actual === undefined ? '' : ':1'} < ${f.required}:1`),
      failures,
      inputs: { appearance: ctx.appearance, contrast: ctx.contrast },
      trace: {
        constraints: ['P-001', 'P-003', 'R-001', 'D-006'],
        formula: '∀ pair: contrast(role.content, role.surface) >= requirement(role, context); ∀ separation: ΔL* >= 1 JND',
        solverVersion: SOLVER_VERSION,
      },
      solverVersion: SOLVER_VERSION,
    };
  }

  return {
    status: 'resolved',
    value: { roles: resolved, pairs, separations, adjustments },
    trace: {
      constraints: ['P-001', 'P-003', 'R-001', 'D-006'],
      formula: '∀ pair: contrast(role.content, role.surface) >= requirement(role, context); ∀ separation: ΔL* >= 1 JND',
      inputs: { appearance: ctx.appearance, contrast: ctx.contrast },
      adjustments: adjustments.length,
      pairs: pairs.length,
      solverVersion: SOLVER_VERSION,
    },
    solverVersion: SOLVER_VERSION,
  };
}

function relativeLuminanceOf(hex) {
  // 只用于决定容器色应向白还是向黑推；不替代 WCAG 相对亮度定义。
  const { r, g, b } = parseHex(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * 表面层级：有限层级映射到角色，并检查与背景的明度差（P-001）。
 * 明度差不足时，只有声明了 border/shadow 等第二通道才放行，且必须写明通道。
 */
export function resolveSurfaceRole({
  roles,
  level = 0,
  backdropRole = 'canvas',
  hasBorder = false,
  hasShadow = false,
} = {}) {
  const levels = ['canvas', 'surface', 'raised', 'overlay'];
  if (!Number.isInteger(level) || level < 0 || level >= levels.length) {
    return {
      status: 'unresolved',
      missing: [`level 必须是 0..${levels.length - 1} 的整数`],
      inputs: { level },
      solverVersion: SOLVER_VERSION,
    };
  }
  if (!roles || typeof roles !== 'object' || typeof roles[levels[level]] !== 'string' || typeof roles[backdropRole] !== 'string') {
    return {
      status: 'unresolved',
      missing: ['缺少已解析的色角色或背景角色'],
      inputs: { level, backdropRole },
      solverVersion: SOLVER_VERSION,
    };
  }
  const surfaceRole = levels[level];
  const color = roles[surfaceRole];
  const backdrop = roles[backdropRole];
  let tone;
  try {
    parseHex(color);
    parseHex(backdrop);
    tone = round(deltaL(color, backdrop), 2);
  } catch (e) {
    return {
      status: 'unresolved',
      missing: [`合法 hex 颜色（${e.message}）`],
      inputs: { level, backdropRole },
      solverVersion: SOLVER_VERSION,
    };
  }
  const separation = tone >= 1 ? 'tone' : hasBorder ? 'border' : hasShadow ? 'shadow' : 'insufficient';
  if (separation === 'insufficient') {
    return {
      status: 'unresolved',
      missing: [`${surfaceRole} 相对 ${backdropRole} 的明度差 ${tone} < 1 JND，且无边界/阴影第二通道`],
      inputs: { level, backdropRole, toneDelta: tone },
      trace: { constraints: ['P-001', 'P-003', 'D-006', 'R-001'], solverVersion: SOLVER_VERSION },
      solverVersion: SOLVER_VERSION,
    };
  }
  return {
    status: 'resolved',
    value: { level, surfaceRole, color, backdropRole, toneDelta: tone, separation },
    trace: {
      constraints: ['P-001', 'P-003', 'D-006', 'R-001'],
      formula: 'toneDelta = ΔL*(surface, backdrop); if toneDelta < 1 JND require border or shadow channel',
      inputs: { level, backdropRole, hasBorder, hasShadow },
      solverVersion: SOLVER_VERSION,
    },
    solverVersion: SOLVER_VERSION,
  };
}

/**
 * 状态层：从内容色派生单一覆盖层，合成后再查可觉差与内容对比度。
 * 默认透明度是主题基因（clay），可覆盖；但无论怎么调，都必须过 ΔL* 与对比门槛。
 */
export function resolveStateLayer({
  background,
  content,
  state = 'hover',
  alpha,
  context = DEFAULT_CONTEXT,
} = {}) {
  const ctx = resolveDesignContext(context);
  if (!(state in STATE_LAYER_ALPHAS)) {
    return {
      status: 'unresolved',
      missing: [`未知状态层：${state}（可用：${Object.keys(STATE_LAYER_ALPHAS).join(' / ')}）`],
      inputs: { state },
      solverVersion: SOLVER_VERSION,
    };
  }
  let bg;
  let fg;
  try {
    parseHex(background);
    parseHex(content);
    bg = background.toUpperCase();
    fg = content.toUpperCase();
  } catch (e) {
    return {
      status: 'unresolved',
      missing: [`合法 hex 颜色（${e.message}）`],
      inputs: { background, content, state },
      solverVersion: SOLVER_VERSION,
    };
  }
  const a = alpha === undefined ? STATE_LAYER_ALPHAS[state] : Number(alpha);
  if (!Number.isFinite(a) || a <= 0 || a >= 1) {
    return {
      status: 'unresolved',
      missing: [`alpha 必须在 (0,1) 内，收到 ${alpha}`],
      inputs: { background, content, state, alpha },
      solverVersion: SOLVER_VERSION,
    };
  }
  const compositeColor = composite(fg, bg, a);
  const delta = round(deltaL(compositeColor, bg), 2);
  const required = resolveContrastRequirement('body', ctx).value;
  const ratio = contrastOf(fg, compositeColor);
  const failures = [];
  if (delta < 1) failures.push(`状态层可觉差 ΔL* ${delta} < 1 JND`);
  if (ratio < required) failures.push(`合成后内容对比 ${ratio}:1 < ${required}:1`);
  const value = {
    state,
    background: bg,
    content: fg,
    alpha: round(a, 3),
    overlay: { css: rgbaOf(fg, a), composite: compositeColor },
    deltaL: delta,
    contrast: ratio,
    required,
  };
  if (failures.length) {
    return {
      status: 'unresolved',
      value,
      missing: failures,
      inputs: { background, content, state, alpha: a },
      trace: { constraints: ['P-001', 'P-003', 'R-001'], solverVersion: SOLVER_VERSION },
      solverVersion: SOLVER_VERSION,
    };
  }
  return {
    status: 'resolved',
    value,
    trace: {
      constraints: ['P-001', 'P-003', 'R-001'],
      formula: 'overlay = content @ alpha over background; ΔL*(composite, background) >= 1 JND; contrast(content, composite) >= requirement(body, context)',
      inputs: { background, content, state, alpha: round(a, 3), contrast: ctx.contrast },
      solverVersion: SOLVER_VERSION,
    },
    solverVersion: SOLVER_VERSION,
  };
}

/**
 * 动效角色：所有时长受既有 P-004/005/006 钻石口径约束。
 * 外部体系的更长转场默认值不在这里生效；手势跟手与减少动态是显式例外分支。
 */
export function resolveMotion({
  role = 'state',
  context = DEFAULT_CONTEXT,
  gesture = false,
} = {}) {
  const ctx = resolveDesignContext(context);
  const spec = MOTION_ROLE_SPECS[role];
  if (!spec) {
    return {
      status: 'unresolved',
      missing: [`未知动效角色：${role}（可用：${Object.keys(MOTION_ROLE_SPECS).join(' / ')}）`],
      inputs: { role, gesture },
      solverVersion: SOLVER_VERSION,
    };
  }
  const inputs = { role, gesture, reducedMotion: ctx.reducedMotion, contrast: ctx.contrast };
  if (gesture) {
    if (role !== 'move') {
      return {
        status: 'unresolved',
        missing: [`gesture 只适用于 move 角色，收到 ${role}`],
        inputs,
        solverVersion: SOLVER_VERSION,
      };
    }
    const reduced = ctx.reducedMotion;
    return {
      status: 'resolved',
      value: {
        role,
        durationMs: 0,
        easing: 'linear',
        spatial: true,
        allowTransform: true,
        channel: 'pointer',
        followsPointer: true,
        settleDurationMs: reduced ? 0 : MOTION_ROLE_SPECS.move.durationMs,
        reducedMotion: reduced,
      },
      trace: {
        constraints: ['P-005', 'R-005'],
        formula: 'gesture-driven motion follows pointer 1:1 (duration 0, linear); settle uses move role unless reducedMotion',
        inputs,
        solverVersion: SOLVER_VERSION,
      },
      solverVersion: SOLVER_VERSION,
    };
  }
  if (ctx.reducedMotion) {
    return {
      status: 'resolved',
      value: {
        role,
        durationMs: 0,
        easing: 'linear',
        spatial: false,
        allowTransform: false,
        channel: 'instant',
        followsPointer: false,
        reducedMotion: true,
      },
      trace: {
        constraints: ['P-004', 'P-005', 'R-005'],
        formula: 'reducedMotion → instant terminal state; no spatial transform; motion is never the only feedback',
        inputs,
        solverVersion: SOLVER_VERSION,
      },
      solverVersion: SOLVER_VERSION,
    };
  }
  const failures = [];
  if (role === 'feedback') {
    if (spec.durationMs <= 0 || spec.durationMs > BOUNDARIES.motionFeedbackMaxMs.value) {
      failures.push(`feedback ${spec.durationMs}ms 超出 (0, ${BOUNDARIES.motionFeedbackMaxMs.value}]`);
    }
  } else if (role === 'guidance') {
    if (spec.durationMs <= 0 || spec.durationMs > BOUNDARIES.motionInterruptMaxMs.value) {
      failures.push(`guidance ${spec.durationMs}ms 超出 (0, ${BOUNDARIES.motionInterruptMaxMs.value}]`);
    }
  } else if (!['state', 'enter', 'exit', 'move'].includes(role)) {
    failures.push(`未登记的动效角色：${role}`);
  } else if (spec.durationMs < BOUNDARIES.motionAttentionMinMs.value || spec.durationMs > BOUNDARIES.motionAttentionMaxMs.value) {
    failures.push(`${role} ${spec.durationMs}ms 超出 P-005 舒适窗 [${BOUNDARIES.motionAttentionMinMs.value}, ${BOUNDARIES.motionAttentionMaxMs.value}]`);
  }
  if (role === 'exit' && spec.durationMs > MOTION_ROLE_SPECS.enter.durationMs) {
    failures.push(`exit ${spec.durationMs}ms 不得长于 enter ${MOTION_ROLE_SPECS.enter.durationMs}ms`);
  }
  if (failures.length) {
    return {
      status: 'unresolved',
      missing: failures,
      inputs,
      trace: { constraints: ['P-004', 'P-005', 'P-006', 'R-005'], solverVersion: SOLVER_VERSION },
      solverVersion: SOLVER_VERSION,
    };
  }
  const value = {
    role,
    durationMs: spec.durationMs,
    easing: spec.easing,
    spatial: spec.spatial,
    allowTransform: spec.spatial,
    channel: spec.spatial ? 'transform+opacity' : 'color+opacity',
    followsPointer: false,
    reducedMotion: false,
  };
  if (role === 'guidance') value.perSessionMax = 3;
  return {
    status: 'resolved',
    value,
    trace: {
      constraints: ['P-004', 'P-005', 'P-006', 'R-005'],
      boundaries: ['B-motion-feedback', 'B-motion-attention-min', 'B-motion-attention-max', 'B-motion-interrupt'],
      formula: role === 'feedback'
        ? '0 < duration <= 100ms (P-004)'
        : role === 'guidance'
          ? '0 < duration <= 600ms and perSessionMax <= 3 (P-006)'
          : role === 'exit'
            ? '200 <= exit <= 350ms and exit <= enter (P-005)'
            : '200 <= duration <= 350ms (P-005)',
      inputs,
      solverVersion: SOLVER_VERSION,
    },
    solverVersion: SOLVER_VERSION,
  };
}

/**
 * 排版角色：少量角色 + 用户字号等比缩放 + 大字号切换重排姿态。
 * 角色尺寸是主题基因（clay），不冒充生理钻石；可读性由对比度矩阵与重排测试承接。
 */
export function resolveTypeScale({
  role = 'body',
  scale,
  context = DEFAULT_CONTEXT,
} = {}) {
  const ctx = resolveDesignContext(context);
  const spec = TYPE_ROLE_SPECS[role];
  if (!spec) {
    return {
      status: 'unresolved',
      missing: [`未知排版角色：${role}（可用：${Object.keys(TYPE_ROLE_SPECS).join(' / ')}）`],
      inputs: { role, scale },
      solverVersion: SOLVER_VERSION,
    };
  }
  const s = scale === undefined ? ctx.textScale : Number(scale);
  if (!Number.isFinite(s) || s <= 0) {
    return {
      status: 'unresolved',
      missing: [`scale 必须是有限正数，收到 ${scale}`],
      inputs: { role, scale },
      solverVersion: SOLVER_VERSION,
    };
  }
  const half = (n) => Math.round(n * 2) / 2;
  const value = {
    role,
    scale: s,
    sizePx: half(spec.sizePx * s),
    lineHeightPx: half(spec.lineHeightPx * s),
    weight: spec.weight,
    measure: spec.measure,
    reflow: s >= 1.5 ? 'stack' : 'inline',
  };
  return {
    status: 'resolved',
    value,
    trace: {
      constraints: ['P-001'],
      source: 'GENE 排版尺度 + 用户字号等比缩放；大字号允许换行/堆叠而非截断',
      formula: 'size = roundHalf(base.size * scale); lineHeight = roundHalf(base.lineHeight * scale); reflow = scale >= 1.5 ? stack : inline',
      inputs: { role, scale: s },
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
  resolveColorRoles: freeze({ constraints: ['P-001', 'P-003', 'R-001', 'D-006'] }),
  resolveSurfaceRole: freeze({ constraints: ['P-001', 'P-003', 'D-006', 'R-001'] }),
  resolveStateLayer: freeze({ constraints: ['P-001', 'P-003', 'R-001'] }),
  resolveMotion: freeze({ constraints: ['P-004', 'P-005', 'P-006', 'R-005'] }),
  resolveTypeScale: freeze({ constraints: ['P-001'] }),
  resolveAcquisitionIndex: freeze({ constraints: ['P-009'] }),
  resolveIndexLadder: freeze({ constraints: ['P-009', 'P-010', 'P-021', 'P-022'] }),
});