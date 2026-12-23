import {
  resolveDesignContext,
  resolveTargetSize,
  resolveTextScale,
  solveForeground,
  SOLVER_VERSION,
} from './generative.mjs';
import type { DesignContext, Resolved, Unresolved } from './generative.mjs';

/**
 * Lumtract · 运行时上下文 → 令牌声明（纯函数）
 * ────────────────────────────────────────────────────────
 * 唯一职责：把设计上下文交给推导内核求值，并返回应写入根节点的 CSS 变量。
 * 不读 DOM、不写 DOM、不保存第二份边界值；DOM 边界只在 DesignContextRoot。
 *
 * 事实所有权（JW-Zen 事实单源）：
 *   kernel/solvers.mjs（边界与算法）
 *     → 本模块（上下文 → 变量声明，含 unresolved 语义）
 *       → DesignContextRoot（只负责读取系统上下文并写根变量）
 *         → 组件 CSS 消费变量（组件不感知上下文）
 */

export const CONTEXT_COLOR_TARGETS = [
  ['--text-1', 'text'],
  ['--text-2', 'text'],
  ['--line', 'nonText'],
  ['--line-strong', 'nonText'],
] as const;

export type ContextColorName = (typeof CONTEXT_COLOR_TARGETS)[number][0];

export const CONTEXT_TOKEN_NAMES = [
  '--lumtract-text-scale',
  '--hit-min',
  ...CONTEXT_COLOR_TARGETS.map(([name]) => name),
] as const;

export interface ContextColorInputs {
  background?: string;
  seeds?: Partial<Record<ContextColorName, string>>;
}

export interface ContextTokensInput {
  context?: Partial<DesignContext>;
  rootFontSizePx: number;
  colors?: ContextColorInputs;
}

export interface ContextColorResolution {
  name: ContextColorName;
  role: 'text' | 'nonText';
  result: Resolved<string> | Unresolved;
}

export interface ContextTokensResult {
  context: DesignContext;
  textScale: Resolved<number> | Unresolved;
  hitMin: Resolved<number> | Unresolved;
  foreground: ContextColorResolution[];
  /**
   * 仅包含 status === 'resolved' 的变量。
   * unresolved 不写入、不伪装默认值；根节点保留静态令牌作为显式回退。
   */
  cssVars: Record<string, string>;
}

function numberValue(result: Resolved<number> | Unresolved, field: 'value' | 'valuePx'): number | null {
  if (result.status !== 'resolved') return null;
  const candidate = field === 'valuePx' ? result.valuePx : result.value;
  return typeof candidate === 'number' && Number.isFinite(candidate) ? candidate : null;
}

export function resolveContextTokens(input: ContextTokensInput): ContextTokensResult {
  const scale = resolveTextScale(input.rootFontSizePx);
  const scaledText = numberValue(scale, 'value');
  // context.textScale 是“当前用户尺度”的输入快照；求解失败时保持 1，
  // 但 cssVars 不写入该项，让 CSS 的显式回退接管。
  const context = resolveDesignContext({
    ...input.context,
    textScale: scaledText ?? 1,
  });

  const hitMin = resolveTargetSize(context);
  const hitPx = numberValue(hitMin, 'valuePx');

  const cssVars: Record<string, string> = {};
  if (scaledText !== null) cssVars['--lumtract-text-scale'] = String(scaledText);
  if (hitPx !== null) cssVars['--hit-min'] = `${hitPx}px`;

  const foreground: ContextColorResolution[] = [];
  if (context.contrast === 'more') {
    const background = input.colors?.background?.trim();
    for (const [name, role] of CONTEXT_COLOR_TARGETS) {
      const seed = input.colors?.seeds?.[name]?.trim();
      if (!background || !seed) {
        foreground.push({
          name,
          role,
          result: {
            status: 'unresolved',
            missing: ['增强对比需要 background 与对应 seed 颜色'],
            inputs: { name, role, hasBackground: Boolean(background), hasSeed: Boolean(seed) },
            solverVersion: SOLVER_VERSION,
          },
        });
        continue;
      }
      const result = solveForeground({ background, seed, role, context });
      foreground.push({ name, role, result });
      if (result.status === 'resolved' && typeof result.value === 'string') {
        cssVars[name] = result.value;
      }
    }
  }

  return { context, textScale: scale, hitMin, foreground, cssVars };
}