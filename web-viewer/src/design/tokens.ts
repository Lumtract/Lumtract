/**
 * Lumtact · 水之波光 · 触境
 * 设计令牌 · TypeScript 单一事实源
 * v10.0.3-alpha
 *
 * 【为什么有 TS 版本】
 * CSS 变量无法被类型检查，也无法在 JS 逻辑里被引用。
 * 波纹的起始半径计算、帧率探针的阈值判定，都需要读令牌。
 * 若 JS 里硬编码 44 / 9 / 0.15，就违反卷三 3.5.4「设计令牌零硬编码」
 * （该条被列为不可降级底线）。
 *
 * 【纪律】本文件的每个值必须与 lumtact-tokens.css 一致。
 * 二者同源，不得各自漂移。
 */

import {
  MOTION_EASINGS,
  resolveColorRoles,
  resolveConcentricRadius,
  resolveDesignContext,
  resolveFocusChannel,
  resolveTargetSize,
} from './generative.mjs';

/** 来源标注标签（卷三 2.4） */
export type Source = 'PHYS' | 'ENG' | 'GENE' | 'PURPOSE';

/**
 * 上下文相关值不在 tokens.ts 重抄边界数字：从 solver 求值。
 * 只取 touch 通道的基准解；其他通道运行时显式 unresolved/回退由 DesignContextRoot 处理。
 */
function resolvedTouchTargetPx(edge = false): number {
  const result = resolveTargetSize(
    resolveDesignContext({ inputModality: 'touch' }),
    { edge },
  );
  if (result.status !== 'resolved' || typeof result.valuePx !== 'number') {
    throw new Error(`touch 目标尺寸应由 P-010 边界求解，收到：${result.status}`);
  }
  return result.valuePx;
}

/**
 * 焦点绘制通道：width / offset 是输入，reach = width + offset 由 solver 派生。
 * 不要把 4px 的通道值手抄到组件或裁剪容器里。
 */
const focusChannel = resolveFocusChannel({ ringWidth: 2, ringOffset: 2 });
if (focusChannel.status !== 'resolved') {
  throw new Error(`焦点绘制通道应由 IX-12 求解，收到：${focusChannel.status}`);
}

export interface Annotated<T> {
  value: T;
  source: Source[];
  /** 支撑该值的约束 ID，如 P-001 / D-003 */
  constraints: string[];
  /** 该约束如何支撑此值 */
  why: string;
  /** 硬度：钻石(碳基) / 钢铁(硅基) / 陶土(约定) */
  hardness: 'diamond' | 'steel' | 'clay';
}

function tok<T>(
  value: T,
  source: Source[],
  constraints: string[],
  why: string,
  hardness: Annotated<T>['hardness'],
): Annotated<T> {
  return { value, source, constraints, why, hardness };
}

/**
 * 波纹核心令牌
 * 规则：果从因的位置长出。
 */
export const wave = {
  /**
   * 起始半径下限。
   * [ENG: P-004] 响应上限 100ms —— 起手必须在响应窗内可见（工程阈值，非生理钻石）。
   *
   * 推导史（AUD-004 修正，保留为诚实履历）：
   * 曾用 scale(0) 起步，50px 小按钮上 ease-in 仅 1.7px、ease-out 仅 5.8px，
   * 均不可见。给起始半径一个工程下限后，两档缓动在小容器上全部达标。
   * 病灶是 scale(0)，不是缓动曲线。
   */
  minRadius: tok(
    9,
    ['ENG'],
    ['P-004', 'P-002'],
    '起始半径下限，保证任何缓动在 100ms 响应窗内可见；不随容器尺寸漂移',
    'clay',
  ),

  /**
   * 缓动曲线。三档可选。
   * [GENE] 这是风格选择，不是生理约束。
   *
   * AUD-003 修正：曾把 ease-in 判为 EXCLUDED，属「基因冒充约束」。
   * 可见性由 minRadius 保证，不由缓动保证。
   */
  easing: {
    calm:  tok('cubic-bezier(.6, 0, 1, 1)',    ['GENE'], [], '柔和起手，尾部收敛；默认', 'clay'),
    brisk: tok('cubic-bezier(.2, 0, 0, 1)',    ['GENE'], [], '果断起手，快速铺开', 'clay'),
    swift: tok('cubic-bezier(.34, 1.2, .64, 1)', ['GENE'], [], '尾部轻微过冲', 'clay'),
  },

  /**
   * 单次波纹时长。
   * [PHYS: P-006] 心流打断阈值 600ms —— 超过即被视为打断。
   */
  duration: tok(
    520,
    ['PHYS'],
    ['P-006'],
    '单次波纹全流程 < 600ms 心流打断线',
    'diamond',
  ),

  /**
   * 输入框光标呼吸周期。
   * [PHYS: P-019] 闪烁 > 3Hz 可能触发光敏性癫痫。
   * 1400ms = 0.71Hz，远低于 3Hz 安全线。
   */
  breath: tok(
    1400,
    ['PHYS'],
    ['P-019', 'C-003'],
    '0.71Hz ≪ 3Hz 光敏安全线；同时满足 C-003 静止暗示完成的焦虑规避',
    'diamond',
  ),

  /**
   * 并发上限。
   * [PHYS: R-001] 多数半透明层叠加不产生可预测颜色。
   * 注意：6 为理论推导值，未做真机验证（诚实清单）。
   */
  maxConcurrent: tok(
    6,
    ['PHYS'],
    ['R-001'],
    'Alpha 叠加不可预测；超限时回收最旧的波。真机未验证',
    'steel',
  ),

  /** 反光不透明度。无彩色，不触发 D-003 子像素借色彩边。 */
  opacity: tok(0.22, ['PHYS'], ['P-001', 'D-003'], 'ΔL* ≈23；白色无彩色避免彩边', 'diamond'),
  ringWidth: tok(1.5, ['PHYS'], ['P-002'], '配合抗锯齿降低高频噪声', 'diamond'),
} as const;

/**
 * 热区。
 * [PHYS: P-010] 成人食指接触面积 8–10mm ≈ 44–56px。
 * 语义必须唯一 —— 不得用它表达「被排除的错误方案」。
 */
export const hit = {
  min: tok(
    resolvedTouchTargetPx(),
    ['PHYS'],
    ['P-010'],
    '热区最小尺寸；屏幕边缘垂直方向可降至 32px（边缘目标无限大效应）',
    'diamond',
  ),
  edgeMin: tok(
    resolvedTouchTargetPx(true),
    ['PHYS'],
    ['P-010'],
    '屏幕边缘方向的放宽值',
    'diamond',
  ),
} as const;

/**
 * 边缘截断提示。
 * 语义：容器边缘这道唇在 content 上投下的影。
 * 位置：圆角之内（遮挡发生在被遮物一侧）。
 */
export const edge = {
  width: tok(
    24,
    ['ENG'],
    [],
    '= 2 × 单元格内边距，与 padding 同源，非任意值',
    'clay',
  ),
  /** 昼：叠黑（白底无上升空间） */
  alphaLight: tok(0.15, ['PHYS'], ['D-001', 'P-001'], 'ΔL* 13.39；被遮处正文 CR 12.78:1', 'diamond'),
  /** 夜：叠白（近黑仅剩 26 级下降空间） */
  alphaDark: tok(0.12, ['PHYS'], ['D-001', 'P-001'], 'ΔL* 13.12；被遮处正文 CR 10.61:1', 'diamond'),
} as const;

/**
 * 焦点绘制通道 [IX-12 候选契约]
 * 几何量与颜色角色分开：--wb-focus-ring 是颜色，本组是宽度/间距/外扩通道。
 * 环绘制在布局外；裁剪容器按 reach 预留通道，不靠 padding 或负 outline-offset 打补丁。
 */
export const focus = {
  ring: {
    width: tok(
      focusChannel.ringWidthPx,
      ['ENG'],
      ['N-021'],
      '焦点外环宽度；外扩绘制不占布局，由 resolveFocusChannel 校验输入',
      'clay',
    ),
    offset: tok(
      focusChannel.ringOffsetPx,
      ['ENG'],
      ['N-021'],
      '焦点环与控件边界的间距；外扩绘制不改变宿主几何',
      'clay',
    ),
    reach: tok(
      focusChannel.valuePx,
      ['ENG'],
      ['N-021', 'P-001'],
      '焦点环外扩通道 = 环宽 2 + 间距 2 = 4px，由 resolveFocusChannel 求得；裁剪容器按此留通道',
      'clay',
    ),
  },
} as const;

/**
 * 降级阶梯阈值。
 * [ENG] 滞回区间 —— 单一阈值必然在边界抖动（AUD-005 实测）。
 */
export const tier = {
  /** 降档阈值 */
  dropToT1: 46,
  dropToT2: 28,
  /** 升档阈值（高于降档，形成 8fps 滞回带） */
  riseToT1: 36,
  riseToT0: 54,
  /** 探针最小采样帧数 —— 低于此不判定，避免首帧抖动误判 */
  minSamples: 8,
  /** 探针最长测量时长 */
  maxProbeMs: 1500,
} as const;

export type Tier = 'T0' | 'T1' | 'T2' | 'T3';

/** 时间令牌：每个角色受既有 P-004/005/006 窗口约束。 */
export const dur = {
  press: tok(100, ['ENG'], ['P-004'], '按压/点击反馈：首次可感反馈 ≤100ms（P-004）；不再用 120ms 收尾掩盖响应窗', 'clay'),
  state: tok(200, ['PHYS'], ['P-005'], '状态切换：200–350ms 注意力切换舒适区', 'diamond'),
  enter: tok(320, ['PHYS'], ['P-005'], '进入：200–350ms 窗口上半区，缓停', 'diamond'),
  exit: tok(220, ['PHYS'], ['P-005'], '退出：200–350ms 窗口下半区，且不长于进入', 'diamond'),
  move: tok(260, ['PHYS'], ['P-005'], '手势松手回落/位置连续变化', 'diamond'),
  guidance: tok(520, ['PHYS'], ['P-006'], '一次性引导：≤600ms 心流打断线，每会话最多 3 次', 'clay'),
} as const;

/** 动效缓动角色：GENE 曲线，不冒充生理钻石。 */
export const ease = {
  standard: tok(MOTION_EASINGS.standard, ['GENE'], [], '状态/反馈常规缓动；起手果断、尾部平滑', 'clay'),
  enter: tok(MOTION_EASINGS.enter, ['GENE'], [], '进入/回落减速缓动', 'clay'),
  exit: tok(MOTION_EASINGS.exit, ['GENE'], [], '退出加速缓动；与更快时长配合', 'clay'),
  emphasized: tok(MOTION_EASINGS.emphasized, ['GENE'], [], '强调/引导的柔和强调曲线', 'clay'),
} as const;

/** 排版角色：少量稳定角色，随用户字号等比缩放（solver 负责重排姿态）。 */
export const type = {
  body: {
    size: tok(14, ['GENE'], ['P-001'], '正文基础字号；随用户字号缩放', 'clay'),
    lineHeight: tok(22, ['GENE'], ['P-001'], '正文行高 ≈1.57', 'clay'),
    weight: tok(400, ['GENE'], [], '正文不使用纤细体', 'clay'),
    measure: tok('68ch', ['GENE'], [], '正文行宽上限；避免长行丢行', 'clay'),
  },
  label: {
    size: tok(12, ['GENE'], [], '标签/控件文字', 'clay'),
    lineHeight: tok(18, ['GENE'], [], '标签行高 1.5', 'clay'),
    weight: tok(500, ['GENE'], [], '标签中等字重', 'clay'),
    measure: tok('none', ['GENE'], [], '标签不设行宽上限', 'clay'),
  },
  title: {
    size: tok(16, ['GENE'], [], '标题层级', 'clay'),
    lineHeight: tok(24, ['GENE'], [], '标题行高 1.5', 'clay'),
    weight: tok(600, ['GENE'], [], '标题半粗体', 'clay'),
    measure: tok('48ch', ['GENE'], [], '标题行宽上限', 'clay'),
  },
  caption: {
    size: tok(10, ['GENE'], [], '说明/元信息小字', 'clay'),
    lineHeight: tok(15, ['GENE'], [], '说明行高 1.5', 'clay'),
    weight: tok(500, ['GENE'], [], '小字用中等字重补偿可读性', 'clay'),
    measure: tok('none', ['GENE'], [], '说明不设行宽上限', 'clay'),
  },
} as const;

/** 主题调色板种子：只提供色相/明度引用，成对关系由 resolveColorRoles 求解。 */
const COLOR_PALETTE_SEEDS = {
  light: {
    canvas: '#FFFFFF',
    surface: '#FAFAFA',
    raised: '#F2F2F2',
    overlay: '#F2F2F2',
    contentPrimary: '#1A1A1A',
    contentSecondary: '#5A5A5A',
    contentTertiary: '#666666',
    contentDisabled: '#8A8A8A',
    accent: '#2B8CBE',
    accentContent: '#06131A',
    accentContainer: '#D9EAF4',
    accentContainerContent: '#1A1A1A',
    border: '#E2E2E2',
    borderStrong: '#CFCFCF',
    scrim: 'rgba(0, 0, 0, .32)',
  },
  dark: {
    canvas: '#1A1A1A',
    surface: '#1F1F1F',
    raised: '#262626',
    overlay: '#262626',
    contentPrimary: '#EDEDED',
    contentSecondary: '#A8A8A8',
    contentTertiary: '#949494',
    contentDisabled: '#7A7A7A',
    accent: '#2B8CBE',
    accentContent: '#06131A',
    accentContainer: '#223743',
    accentContainerContent: '#EDEDED',
    border: '#2E2E2E',
    borderStrong: '#3D3D3D',
    scrim: 'rgba(0, 0, 0, .55)',
  },
} as const;

const COLOR_ROLE_KEYS = [
  'canvas', 'surface', 'raised', 'overlay',
  'contentPrimary', 'contentSecondary', 'contentTertiary', 'contentDisabled',
  'accent', 'accentContent', 'accentContainer', 'accentContainerContent',
  'border', 'borderStrong', 'scrim',
] as const;

function resolvedColorGroup(contrast: 'standard' | 'more') {
  const out: Record<'light' | 'dark', Record<string, Annotated<string>>> = { light: {}, dark: {} };
  for (const appearance of ['light', 'dark'] as const) {
    const solved = resolveColorRoles({
      palettes: COLOR_PALETTE_SEEDS,
      appearance,
      context: { appearance, contrast },
    });
    if (solved.status !== 'resolved') {
      throw new Error(`色角色应由 resolveColorRoles 成对求解，收到 ${solved.status}：${solved.missing?.join('; ')}`);
    }
    for (const key of COLOR_ROLE_KEYS) {
      const value = solved.value.roles[key] as string;
      out[appearance][key] = tok(
        value,
        ['GENE', 'ENG'],
        ['P-001', 'P-003', 'D-006'],
        `resolveColorRoles 成对求解（${appearance}/${contrast}）：${key}；${solved.value.pairs.length} 对全部通过`,
        'clay',
      );
    }
  }
  return out;
}

export const color = resolvedColorGroup('standard');
export const colorHighContrast = resolvedColorGroup('more');

/** 空间令牌（4px 网格） */
export const sp = { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24 } as const;

/** 圆角基值；同心子圆角不在组件里重算，统一由 solver 派生后进令牌。 */
const radiusBase = { sm: 4, md: 8, lg: 12 } as const;

/** 圆角 */
export const radius = {
  ...radiusBase,
  tableChild: tok(
    (() => {
      const result = resolveConcentricRadius(radiusBase.md, 1);
      if (result.status !== 'resolved' || typeof result.valuePx !== 'number') {
        throw new Error(`同心圆角应由 P-002 几何求解，收到：${result.status}`);
      }
      return result.valuePx;
    })(),
    ['ENG'],
    ['P-002'],
    '同心圆角：容器圆角 8px − 1px 内距 = 7px，由 resolveConcentricRadius 求得',
    'clay',
  ),
} as const;

/**
 * 对话工作台语义角色层（Workbench roles）
 * ────────────────────────────────────────────────────────
 * 只把既有中性/品牌/语义色相映射为可判定角色，不引入新色相；
 * 键名即 CSS 变量后缀：`workbench['link'].light.value` ↔ `--wb-link`。
 * 实测对比度、用途边界、冲突裁决：
 * docs/engineering-guide/tokens/conversation-workbench-semantics.md
 *
 * 状态互斥 [L-003] / 单层状态 [R-001]：row-* 只引用现有 row-state，不另叠 alpha。
 * 精确明度派生属 [ENG]/[GENE] 陶土候选；对比度门槛 [P-001] 由契约测试守卫。
 */
function pair(
  light: string,
  dark: string,
  source: Source[],
  constraints: string[],
  why: string,
  hardness: Annotated<string>['hardness'] = 'clay',
): { light: Annotated<string>; dark: Annotated<string> } {
  return {
    light: tok(light, source, constraints, why, hardness),
    dark: tok(dark, source, constraints, why, hardness),
  };
}

export const workbench = {
  'surface-canvas': pair('#FFFFFF', '#1A1A1A', ['GENE', 'PHYS'], ['D-001', 'P-001', 'L-001'], '别名 --bg-base；昼夜共用的画布基底，不另立颜色', 'clay'),
  'surface-sidebar': pair('#FAFAFA', '#1F1F1F', ['GENE', 'PHYS'], ['P-001', 'L-001'], '别名 --bg-surface；侧栏与内容面板的抬升一级', 'clay'),
  'surface-composer': pair('#F2F2F2', '#262626', ['GENE', 'PHYS'], ['P-001', 'L-001'], '别名 --bg-elevated；输入卡片/悬浮面板的抬升一级', 'clay'),
  'surface-context': pair('#FAFAFA', '#1F1F1F', ['GENE', 'PHYS'], ['P-001', 'L-001'], '别名 --bg-surface；过程上下文正文的内嵌表面', 'clay'),
  'surface-overlay': pair('#F2F2F2', '#262626', ['GENE', 'PHYS'], ['P-001', 'L-001'], '别名 --bg-elevated；浮层菜单/抽屉表面，阴影留给 feature-local', 'clay'),
  'surface-user-bubble': pair('#EDF4F8', '#222B32', ['GENE', 'ENG'], ['L-001', 'P-001'], '品牌色相低占比中性派生；用户气泡表面，不靠新色相区分，正文对比 15.66/12.29:1', 'clay'),

  'ink-primary': pair('#1A1A1A', '#EDEDED', ['ENG', 'GENE'], ['P-001'], '别名 --text-1；正文/答复主墨色；最低 15.55/12.93:1（on composer）', 'clay'),
  'ink-secondary': pair('#5A5A5A', '#A8A8A8', ['ENG', 'GENE'], ['P-001'], '别名 --text-2；元数据/时间戳/过程标签；最低 6.16/6.36:1（on composer）', 'clay'),
  'ink-tertiary': pair('#666666', '#949494', ['ENG'], ['P-001'], '既有 --text-3 在浅色 composer 仅 3.08:1；中性明度派生，最低 5.13/4.99:1，仍可读', 'clay'),
  'ink-caption': pair('#5A5A5A', '#A8A8A8', ['ENG', 'GENE'], ['P-001'], '别名 --text-2；caption 属可读文字，不降级到 3:1 档', 'clay'),
  'ink-placeholder': pair('#6E6E6E', '#8E8E8E', ['ENG'], ['P-001'], '占位符仍属文字（WCAG AA）；浅色 #666 过强，取 #6E6E6E/#8E8E8E，最低 4.55/4.62:1', 'clay'),
  'ink-disabled': pair('#8A8A8A', '#7A7A7A', ['ENG', 'GENE'], ['P-001'], '别名 --text-3；仅 disabled 控件/禁用文案，WCAG 豁免不代表可用于正文', 'clay'),

  'border-hairline': pair('#E2E2E2', '#2E2E2E', ['GENE', 'PHYS'], ['D-003', 'L-001'], '别名 --line；仅颜色角色，0.5px 宽度与 D-003 冲突见文档，未提升为宽度 token', 'clay'),
  'border-structural': pair('#CFCFCF', '#3D3D3D', ['GENE', 'PHYS'], ['D-003', 'L-001'], '别名 --line-strong；结构边/控件边颜色角色，宽度 feature-local', 'clay'),
  'border-user-bubble': pair('#C3DCE9', '#37505F', ['GENE', 'ENG'], ['L-001'], '用户气泡边界；低占比品牌色相，不承担正文对比', 'clay'),
  'focus-ring': pair('#2B8CBE', '#2B8CBE', ['GENE', 'ENG'], ['N-021', 'P-001'], '别名 --brand；focus-visible 外环 2px + offset 2px；对三表面最低 3.35/4.03:1（非文字 ≥3:1）', 'clay'),
  'row-hover': pair('rgba(0, 0, 0, .073)', 'rgba(255, 255, 255, .057)', ['PHYS'], ['L-001', 'L-003', 'R-001'], '别名 --row-hover；单层状态，不与 focus/selected 叠 alpha', 'steel'),
  'row-active': pair('rgba(0, 0, 0, .123)', 'rgba(255, 255, 255, .099)', ['PHYS'], ['L-001', 'L-003', 'R-001'], '别名 --row-sel；仅按下瞬时层，无持久指示条', 'steel'),
  'row-selected': pair('rgba(0, 0, 0, .123)', 'rgba(255, 255, 255, .099)', ['PHYS'], ['L-001', 'L-003', 'R-001'], '别名 --row-sel；持久选中底，必须与 indicator/aria-selected 双重编码', 'steel'),
  'row-selected-indicator': pair('#2B8CBE', '#2B8CBE', ['GENE', 'ENG'], ['L-001'], '别名 --brand；选中左竖条/图标，不以颜色单通道表达', 'clay'),
  'selection-bg': pair('#CFE7F3', '#2A566B', ['GENE', 'ENG'], ['L-002', 'P-001'], '文本 ::selection 背景；与 row-selected 分离，不混用 --selected', 'clay'),
  'selection-fg': pair('#06131A', '#FFFFFF', ['ENG'], ['P-001'], '文本 ::selection 前景；与 selection-bg 对比 14.68/7.95:1', 'clay'),

  'link': pair('#1D6F98', '#6DB7D9', ['GENE', 'ENG'], ['L-002', 'P-001'], '仅真实可导航目的地/来源；品牌色相明度派生，最低 5.56/7.81:1（on canvas）', 'clay'),
  'link-hover': pair('#155878', '#8CCBE6', ['GENE', 'ENG'], ['L-003', 'P-001'], '链接 hover/focus 颜色；同时必须出现下划线/焦点环，不仅靠变色', 'clay'),

  'tag-bg': pair('#F2F2F2', '#262626', ['GENE', 'ENG'], ['L-001', 'P-001'], '别名 --bg-elevated；静态标签浅底，无 hover/手型', 'clay'),
  'tag-border': pair('#CFCFCF', '#3D3D3D', ['GENE', 'ENG'], ['L-001'], '别名 --line-strong；标签细边，和链接的交互形态区分', 'clay'),
  'tag-fg': pair('#5A5A5A', '#A8A8A8', ['ENG', 'GENE'], ['P-001'], '别名 --text-2；标签文字对比 6.16/6.36:1；不借用 success/link 色', 'clay'),

  'hashtag-bg': pair('#2B2B2B', '#101010', ['ENG'], ['L-002', 'L-001'], '中性深底色块（非品牌 accent）；与 tag 的浅底/细边相反极性', 'clay'),
  'hashtag-bg-hover': pair('#1F1F1F', '#1F1F1F', ['ENG'], ['L-003', 'R-001'], '仅交互型 hashtag 的 hover 单层底色；静态 hashtag 不用', 'clay'),
  'hashtag-border': pair('#4A4A4A', '#3D3D3D', ['ENG'], ['L-001'], '深底块边界；不靠色深单独区分，必配 # 前缀与块状轮廓', 'clay'),
  'hashtag-fg': pair('#F5F5F5', '#EDEDED', ['ENG'], ['P-001'], '深底块文字；对比 12.99/16.25:1，hover 仍 ≥15.12/14.08:1', 'clay'),

  'code-bg': pair('#F4F4F4', '#151515', ['ENG'], ['L-002', 'P-001'], '行内代码与代码块共用 code surface；与 tag 浅底区分需配合等宽字体', 'clay'),
  'code-border': pair('#D8D8D8', '#333333', ['ENG'], ['L-001'], '代码表面细边；不承担交互边界', 'clay'),
  'code-fg': pair('#1A1A1A', '#EDEDED', ['ENG', 'GENE'], ['P-001'], '别名 --text-1；代码文字对比 15.82/15.60:1', 'clay'),

  'highlight-bg': pair('#D8EDF6', '#2C4A57', ['GENE', 'ENG'], ['L-002', 'P-016'], '仅搜索命中/当前引用/定位节点；品牌色相低占比 tint，可取消；非一般重点句', 'clay'),
  'highlight-fg': pair('#1A1A1A', '#EDEDED', ['ENG', 'GENE'], ['P-001'], '别名 --text-1；高亮底上文字对比 14.39/8.06:1', 'clay'),

  'success-bg': pair('#E8F3E9', '#17261A', ['ENG'], ['L-002', 'P-001'], '成功/通过状态底；必须配图标/文本，不拿 brand 当 success', 'clay'),
  'success-border': pair('#A8CFAB', '#2F5A36', ['ENG'], ['L-002'], '成功状态边框；语义色相由内容强制', 'clay'),
  'success-fg': pair('#1B5E20', '#6DCA7A', ['ENG', 'GENE'], ['L-002', 'P-001'], '别名 --success-fg；成功文字对比 6.91/7.81:1', 'clay'),
  'success-on-fill': pair('#1A1A1A', '#EDEDED', ['ENG'], ['P-001'], '成功填充上的文字；浅色 fill #4CAF50 配深墨 6.26:1（白字仅 2.78 不可用），暗色 6.72:1', 'clay'),

  'warn-bg': pair('#FBF1DC', '#2A2110', ['ENG'], ['L-002', 'P-001'], '警告/可重试状态底；配图标/文本', 'clay'),
  'warn-border': pair('#DFC17F', '#6B4B18', ['ENG'], ['L-002'], '警告状态边框；语义色相由内容强制', 'clay'),
  'warn-fg': pair('#6B4700', '#E0A83C', ['ENG', 'GENE'], ['L-002', 'P-001'], '别名 --warn-fg；警告文字对比 7.41/7.43:1', 'clay'),
  'warn-on-fill': pair('#1A1A1A', '#EDEDED', ['ENG'], ['P-001'], '警告填充上的文字；浅色 8.59:1、暗色 5.91:1（白字 on #F5A623 仅 2.03 不可用）', 'clay'),

  'danger-bg': pair('#FBE9E7', '#2C1715', ['ENG'], ['L-002', 'P-001'], '失败/危险状态底；配图标/文本', 'clay'),
  'danger-border': pair('#DDA8A2', '#6E2E28', ['ENG'], ['L-002'], '危险状态边框；语义色相由内容强制', 'clay'),
  'danger-fg': pair('#8C1D14', '#F08A80', ['ENG', 'GENE'], ['L-002', 'P-001'], '别名 --danger-fg；危险文字对比 7.78/6.97:1', 'clay'),
  'danger-on-fill': pair('#FFFFFF', '#FFD6D1', ['ENG'], ['P-001'], '别名 --danger-on-fill；填充上的文字 6.54/5.52:1', 'clay'),

  'running-bg': pair('#E6F2F8', '#13232C', ['ENG', 'GENE'], ['L-002', 'P-001'], '运行中状态底（非 success）；配 spinner/文案', 'clay'),
  'running-border': pair('#9CC7DD', '#254A5C', ['ENG', 'GENE'], ['L-002'], '运行中状态边框；品牌色相明度派生', 'clay'),
  'running-fg': pair('#1D6F98', '#6DB7D9', ['ENG', 'GENE'], ['L-002', 'P-001'], '别名 --wb-link；运行中文字/图标，对比 4.87/7.23:1', 'clay'),
  'running-on-fill': pair('#06131A', '#06131A', ['GENE', 'ENG'], ['P-001'], '别名 --brand-fg；品牌填充上的文字 5.02:1', 'clay'),
} as const;
