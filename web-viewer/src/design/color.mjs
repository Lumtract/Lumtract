/**
 * Lumtract · 颜色与 CSS 读数的单源计算
 * ────────────────────────────────────────────────────────
 * 为什么是 .mjs：
 *   - 生产组件/TS 测试通过 `contrast.ts` 转发消费；
 *   - Node 脚本（brief / 未来的生成器）可直接 import，不需要第二份公式；
 *   - 颜色计算是生成式求解器的底座，不能再出现「verify 内联镜像」之外
 *     又多一份会漂移的复制品。
 *
 * 物理依据：
 *   WCAG 2.x 相对亮度基于 sRGB 线性化（[PHYS: D-001] 8bit sRGB 安全交集）；
 *   CIE L* 用于感知均匀性判断（ΔL* 1 ≈ 1 JND）。
 */

/** sRGB 通道 → 线性光 */
export function srgbToLinear(channel8) {
  const c = channel8 / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function parseHex(hex) {
  let h = String(hex).trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length !== 6 || !/^[0-9a-f]{6}$/i.test(h)) {
    throw new Error(`不是合法的 hex 颜色：${hex}`);
  }
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

export function toHex(r, g, b) {
  const c = (n) =>
    Math.round(Math.min(255, Math.max(0, n)))
      .toString(16)
      .padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

/** 相对亮度 Y（0–1） */
export function relativeLuminance(hex) {
  const { r, g, b } = parseHex(hex);
  return (
    0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b)
  );
}

/** CIE L*（感知明度，0–100） */
export function lstar(hex) {
  const y = relativeLuminance(hex);
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
}

/** WCAG 对比度（1–21） */
export function contrastRatio(fg, bg) {
  const a = relativeLuminance(fg);
  const b = relativeLuminance(bg);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Alpha 合成。
 * [PHYS: R-001] Result = Src × SrcAlpha + Dst × (1 - SrcAlpha)
 * 注意：这是在线性空间外做的近似（与浏览器一致），
 * 浏览器在 sRGB 空间混合，所以这里跟随浏览器行为。
 */
export function composite(fg, bg, alpha) {
  const f = parseHex(fg);
  const b = parseHex(bg);
  const ch = (x, y) =>
    Math.round(Math.min(255, Math.max(0, x * alpha + y * (1 - alpha))));
  return toHex(ch(f.r, b.r), ch(f.g, b.g), ch(f.b, b.b));
}

/** ΔL*（感知明度差）。1 ≈ 1 JND */
export function deltaL(a, b) {
  return Math.abs(lstar(a) - lstar(b));
}

/** 从 CSS 源码中解析变量（测试与 brief 共用） */
export function parseCssVars(css, selector) {
  let scope = css;
  if (selector) {
    const i = css.indexOf(selector);
    if (i < 0) return {};
    const open = css.indexOf('{', i);
    let depth = 0;
    let end = open;
    for (let k = open; k < css.length; k++) {
      if (css[k] === '{') depth++;
      else if (css[k] === '}') {
        depth--;
        if (depth === 0) {
          end = k;
          break;
        }
      }
    }
    scope = css.slice(open + 1, end);
  }
  const out = {};
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let m;
  while ((m = re.exec(scope))) out[m[1]] = m[2].trim();
  return out;
}

/** 取 CSS 值里的第一个数字 */
export function numOf(cssValue) {
  const m = String(cssValue).match(/-?[\d.]+/);
  return m ? parseFloat(m[0]) : NaN;
}