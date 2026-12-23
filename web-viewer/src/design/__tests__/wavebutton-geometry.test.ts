import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WaveButton } from '../../components/WaveButton';
import { EdgeVeilTable } from '../../components/EdgeVeilTable';
import { parseCssVars } from '../contrast';
import { CONTEXT_TOKEN_NAMES, resolveContextTokens } from '../context-tokens';

const DESIGN_DIR = join(__dirname, '..');
const TOKENS_CSS = readFileSync(join(DESIGN_DIR, 'lumtact-tokens.css'), 'utf-8');
const LUMTACT_CSS = readFileSync(join(DESIGN_DIR, 'lumtact.css'), 'utf-8');
const CSS_LIGHT = parseCssVars(TOKENS_CSS, "[data-theme='light']");

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter((candidate): candidate is string => Boolean(candidate));
const CHROME = CHROME_CANDIDATES.find((candidate) => existsSync(candidate));

interface GeometrySnapshot {
  width: number;
  height: number;
  fontSize: number;
  minHeight: number;
  borderTop: number;
  borderBottom: number;
  pseudoMinWidth: number;
  pseudoMinHeight: number;
  pseudoWidth: number;
  pseudoHeight: number;
}

interface BrowserMeasurements {
  base: GeometrySnapshot;
  scaled: GeometrySnapshot;
  focus: {
    widthDelta: number;
    heightDelta: number;
    outlineWidth: number;
    outlineOffset: number;
    outlineStyle: string;
    reach: number;
    ringInViewport: boolean;
  };
  secondary: {
    standardBorder: string;
    moreBorder: string;
  };
  table: {
    cssVar: string;
    veilTopLeftRadius: string;
  };
  htmlFontSize: string;
}

function measureInChrome(
  variants: Record<string, Record<string, string>>,
  markup: string,
): BrowserMeasurements {
  const html = `<!doctype html>
<html lang="zh" data-theme="light" style="font-size:16px">
<head>
<meta charset="utf-8">
<style>${TOKENS_CSS}\n${LUMTACT_CSS}</style>
<style>*, *::before, *::after { transition: none !important; }</style>
</head>
<body>
<main>${markup}</main>
<script>
const variants = ${JSON.stringify(variants)};
const varNames = ${JSON.stringify(CONTEXT_TOKEN_NAMES)};
const btn = document.querySelector('.lumtact-btn--primary');
const secondary = document.querySelector('.lumtact-btn--secondary');
const table = document.querySelector('.lumtact-table');

function apply(vars) {
  for (const name of varNames) document.documentElement.style.removeProperty(name);
  for (const [name, value] of Object.entries(vars)) {
    document.documentElement.style.setProperty(name, value);
  }
}
function snapshot() {
  const rect = btn.getBoundingClientRect();
  const cs = getComputedStyle(btn);
  const ps = getComputedStyle(btn, '::after');
  return {
    width: rect.width,
    height: rect.height,
    fontSize: parseFloat(cs.fontSize),
    minHeight: parseFloat(cs.minHeight),
    borderTop: parseFloat(cs.borderTopWidth),
    borderBottom: parseFloat(cs.borderBottomWidth),
    pseudoMinWidth: parseFloat(ps.minWidth),
    pseudoMinHeight: parseFloat(ps.minHeight),
    pseudoWidth: parseFloat(ps.width),
    pseudoHeight: parseFloat(ps.height),
  };
}

apply(variants.base);
const base = snapshot();
const standardBorder = getComputedStyle(secondary).borderTopColor;

const beforeFocus = btn.getBoundingClientRect();
btn.setAttribute('data-state', 'focus');
const afterFocus = btn.getBoundingClientRect();
const focusStyle = getComputedStyle(btn);
const reach = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--focus-ring-reach')) || 0;
const ringRect = {
  left: afterFocus.left - reach,
  top: afterFocus.top - reach,
  right: afterFocus.right + reach,
  bottom: afterFocus.bottom + reach,
};
const focus = {
  widthDelta: afterFocus.width - beforeFocus.width,
  heightDelta: afterFocus.height - beforeFocus.height,
  outlineWidth: parseFloat(focusStyle.outlineWidth),
  outlineOffset: parseFloat(focusStyle.outlineOffset),
  outlineStyle: focusStyle.outlineStyle,
  reach,
  ringInViewport:
    ringRect.left >= 0 &&
    ringRect.top >= 0 &&
    ringRect.right <= window.innerWidth &&
    ringRect.bottom <= window.innerHeight,
};
btn.setAttribute('data-state', 'default');

apply(variants.scaled);
const scaled = snapshot();

apply(variants.contrastMore);
const moreBorder = getComputedStyle(secondary).borderTopColor;
apply(variants.base);

const result = {
  base,
  scaled,
  focus,
  secondary: { standardBorder, moreBorder },
  table: {
    cssVar: table.style.getPropertyValue('--lumtact-table-child-radius').trim(),
    veilTopLeftRadius: getComputedStyle(table, '::before').borderTopLeftRadius,
  },
  htmlFontSize: getComputedStyle(document.documentElement).fontSize,
};
document.body.setAttribute('data-result', encodeURIComponent(JSON.stringify(result)));
</script>
</body>
</html>`;

  const dir = mkdtempSync(join(tmpdir(), 'lumtract-chrome-'));
  const file = join(dir, 'geometry.html');
  try {
    writeFileSync(file, html, 'utf-8');
    const dom = execFileSync(
      CHROME!,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--hide-scrollbars',
        `--user-data-dir=${join(dir, 'profile')}`,
        '--virtual-time-budget=1000',
        '--dump-dom',
        `file://${file}`,
      ],
      { encoding: 'utf-8', timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const match = dom.match(/data-result="([^"]+)"/);
    if (!match) {
      throw new Error(`Chrome 未返回几何测量结果：\n${dom.slice(0, 800)}`);
    }
    return JSON.parse(decodeURIComponent(match[1])) as BrowserMeasurements;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe.skipIf(!CHROME)('J6 · 真实 Chrome 渲染 WaveButton + EdgeVeilTable 几何契约', () => {
  if (!CHROME) {
    it('Chrome 缺失 → J6 显式标为 UNMEASURED', () => {
      expect(true).toBe(true);
    });
  }

  const LOCKED_CONTEXT = {
    appearance: 'light' as const,
    contrast: 'standard' as const,
    reducedMotion: false,
    inputModality: 'touch' as const,
    availableWidth: 390,
  };
  const base = resolveContextTokens({ context: LOCKED_CONTEXT, rootFontSizePx: 16 });
  const scaled = resolveContextTokens({ context: LOCKED_CONTEXT, rootFontSizePx: 20 });
  const contrastMore = resolveContextTokens({
    context: { ...LOCKED_CONTEXT, contrast: 'more' },
    rootFontSizePx: 16,
    colors: {
      background: CSS_LIGHT['--bg-surface'],
      seeds: {
        '--text-1': CSS_LIGHT['--text-1'],
        '--text-2': CSS_LIGHT['--text-2'],
        '--line': CSS_LIGHT['--line'],
        '--line-strong': CSS_LIGHT['--line-strong'],
      },
    },
  });

  it('同一份组件 markup 随根变量切换尺度/对比，不改组件源码', () => {
    const markup = renderToStaticMarkup(
      createElement(
        'div',
        { style: { padding: 16 } },
        createElement(WaveButton, { variant: 'primary' }, '继续'),
        createElement(WaveButton, { variant: 'secondary' }, '取消'),
        createElement(EdgeVeilTable, {
          columns: [{ key: 'name', header: '名称' }],
          rows: [{ id: 'a', name: '甲' }],
          rowKey: (row: { id: string }) => row.id,
        }),
      ),
    );

    const measured = measureInChrome(
      {
        base: base.cssVars,
        scaled: scaled.cssVars,
        contrastMore: contrastMore.cssVars,
      },
      markup,
    );

    // scale 1 / 根字号 16：md 高 40（Chrome 表单控件 border-box，含边框）；字号 14；热区 pseudo ≥44。
    expect(measured.base.minHeight).toBeCloseTo(40, 2);
    expect(measured.base.height).toBeCloseTo(measured.base.minHeight, 2);
    expect(measured.base.fontSize).toBeCloseTo(14, 2);
    expect(measured.base.pseudoMinWidth).toBeGreaterThanOrEqual(44);
    expect(measured.base.pseudoMinHeight).toBeGreaterThanOrEqual(44);
    expect(measured.base.pseudoWidth).toBeGreaterThanOrEqual(44);
    expect(measured.base.pseudoHeight).toBeGreaterThanOrEqual(44);

    // scale 1.25 / 根字号 20：同一 DOM，高度/字号跟随 --lumtract-text-scale；热区仍 ≥44。
    expect(measured.scaled.minHeight).toBeCloseTo(50, 2);
    expect(measured.scaled.height).toBeCloseTo(measured.scaled.minHeight, 2);
    expect(measured.scaled.fontSize).toBeCloseTo(17.5, 2);
    expect(measured.scaled.pseudoMinWidth).toBeGreaterThanOrEqual(44);
    expect(measured.scaled.pseudoMinHeight).toBeGreaterThanOrEqual(44);
    expect(measured.scaled.pseudoWidth).toBeGreaterThanOrEqual(44);
    expect(measured.scaled.pseudoHeight).toBeGreaterThanOrEqual(44);
    expect(measured.scaled.height).toBeGreaterThan(measured.base.height);

    // focus 只走 outline 绘制通道：环宽 2 / 间距 2 / 外扩 4，不改变按钮布局盒，环矩形在视口内。
    expect(measured.focus.outlineStyle).toBe('solid');
    expect(measured.focus.outlineWidth).toBeCloseTo(2, 2);
    expect(measured.focus.outlineOffset).toBeCloseTo(2, 2);
    expect(measured.focus.reach).toBeCloseTo(4, 2);
    expect(measured.focus.ringInViewport).toBe(true);
    expect(measured.focus.widthDelta).toBeCloseTo(0, 3);
    expect(measured.focus.heightDelta).toBeCloseTo(0, 3);

    // 增强对比的 --line 由 solveForeground 求解后写根变量，secondary 按钮边框真实变色。
    expect(contrastMore.cssVars['--line']).toBeDefined();
    expect(measured.secondary.moreBorder).not.toBe(measured.secondary.standardBorder);

    // 同心圆角：tokens.ts 的 tok(7) 经组件 inline 变量落到真实 pseudo 圆角。
    expect(measured.table.cssVar).toBe('7px');
    expect(measured.table.veilTopLeftRadius).toBe('7px');
  });
});

if (!CHROME) {
  // 没有真实浏览器时不能假装几何通过：显式暴露测量缺口。
  console.warn('[J6] 未找到 Chrome/Chromium，真实几何契约被 skip（UNMEASURED）');
}