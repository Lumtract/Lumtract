/**
 * Lumtact · 颜色计算工具（TS 入口）
 * ────────────────────────────────────────────────────────
 * 公式本体在 `color.mjs`：生产组件、Node 生成器与测试共用同一份实现，
 * 这里只做类型化的转发，避免出现「测试一套、脚本另一套」的漂移。
 */

export {
  srgbToLinear,
  relativeLuminance,
  lstar,
  contrastRatio,
  composite,
  deltaL,
  parseHex,
  toHex,
  parseCssVars,
  numOf,
} from './color.mjs';
export type { Rgb } from './color.mjs';