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
const SESSIONS_CSS = readFileSync(join(DESIGN_DIR, 'lumtact-sessions.css'), 'utf-8');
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
    rowOutlineWidth: number;
    rowOutlineOffset: number;
    rowOutlineStyle: string;
    ringDisplay: string;
    ringPosition: string;
    ringBorderWidth: number;
    ringZIndex: string;
    headerCornerRadius: string;
    lastCellCornerRadius: string;
    evenRowBackground: string;
    evenRowCellBackground: string;
    reach: number;
    rowWidthDelta: number;
    rowHeightDelta: number;
    tableWidthDelta: number;
    ringLeftDelta: number;
    ringTopDelta: number;
    ringRightDelta: number;
    ringBottomDelta: number;
    overflowX: string;
    overflowY: string;
    clipMargin: string;
    scrollPaddingTop: string;
    scrollPaddingRight: string;
    scrollPaddingBottom: string;
    scrollPaddingLeft: string;
    scrollMarginLeft: string;
    scrollMarginTop: string;
    scrollMarginRight: string;
    scrollMarginBottom: string;
    scrollLeftStart: number;
    scrollLeftEnd: number;
    scrollMax: number;
    ringLeftAtStart: number;
    ringRightAtEnd: number;
  };
  session: {
    itemLeftDelta: number;
    itemWidthDelta: number;
    itemWidth: number;
    wrapWidth: number;
    paddingTop: string;
    paddingRight: string;
    paddingBottom: string;
    paddingLeft: string;
    marginLeft: string;
    marginTop: string;
    scrollPaddingTop: string;
    scrollPaddingLeft: string;
    scrollTop: number;
    overflowY: string;
    outlineWidth: number;
    outlineOffset: number;
    outlineStyle: string;
    ringInside: boolean;
    ringLeft: number;
    ringTop: number;
    ringRight: number;
    ringBottom: number;
    containerLeft: number;
    containerTop: number;
    containerRight: number;
    containerBottom: number;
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
<style>${TOKENS_CSS}\n${LUMTACT_CSS}\n${SESSIONS_CSS}</style>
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
const tableScroll = table.querySelector('.lumtact-table__scroll');
const tableRow = table.querySelector('tbody tr');
const tableRing = tableRow.querySelector('.lumtact-table__ring');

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

// headless dump-dom 下程序化 focus 不保证命中 :focus-visible；
// 复制生产 :focus-visible 规则到测试态类，保留同一份声明，选择器本身由源码断言守住。
for (const sheet of document.styleSheets) {
  for (const rule of sheet.cssRules) {
    if (rule.selectorText && rule.selectorText.includes(':focus-visible')) {
      const s = document.createElement('style');
      s.textContent = rule.selectorText.replaceAll(':focus-visible', '.test-focus-visible') + '{' + rule.style.cssText + '}';
      document.head.appendChild(s);
    }
  }
}

const tableBefore = table.getBoundingClientRect();
const rowBefore = tableRow.getBoundingClientRect();
tableRow.classList.add('test-focus-visible');
tableRow.focus();
const tableAfter = table.getBoundingClientRect();
const rowAfter = tableRow.getBoundingClientRect();
const tableRingRect = tableRing.getBoundingClientRect();
const tableScrollRect = tableScroll.getBoundingClientRect();
const tableFocusStyle = getComputedStyle(tableRow);
const ringStyle = getComputedStyle(tableRing);
const tableStyle = getComputedStyle(table);
const tableScrollStyle = getComputedStyle(tableScroll);
const tableReach = reach;
const ringAtStart = tableRingRect.left - tableScrollRect.left;
tableScroll.scrollLeft = tableScroll.scrollWidth - tableScroll.clientWidth;
const tableRingRectEnd = tableRing.getBoundingClientRect();
const tableScrollRectEnd = tableScroll.getBoundingClientRect();
const tableResult = {
  cssVar: table.style.getPropertyValue('--lumtact-table-child-radius').trim(),
  veilTopLeftRadius: getComputedStyle(table, '::before').borderTopLeftRadius,
  rowOutlineWidth: parseFloat(tableFocusStyle.outlineWidth),
  rowOutlineOffset: parseFloat(tableFocusStyle.outlineOffset),
  rowOutlineStyle: tableFocusStyle.outlineStyle,
  ringDisplay: ringStyle.display,
  ringPosition: ringStyle.position,
  ringBorderWidth: parseFloat(ringStyle.borderTopWidth),
  ringZIndex: ringStyle.zIndex,
  headerCornerRadius: getComputedStyle(table.querySelector('thead th')).borderTopLeftRadius,
  lastCellCornerRadius: getComputedStyle(table.querySelector('tbody tr:last-child td')).borderBottomLeftRadius,
  evenRowBackground: getComputedStyle(table.querySelectorAll('tbody tr')[1]).backgroundColor,
  evenRowCellBackground: getComputedStyle(table.querySelectorAll('tbody tr')[1].querySelector('td')).backgroundColor,
  reach: tableReach,
  rowWidthDelta: rowAfter.width - rowBefore.width,
  rowHeightDelta: rowAfter.height - rowBefore.height,
  tableWidthDelta: tableAfter.width - tableBefore.width,
  ringLeftDelta: tableRingRect.left - (rowAfter.left - tableReach),
  ringTopDelta: tableRingRect.top - (rowAfter.top - tableReach),
  ringRightDelta: tableRingRect.right - (rowAfter.right + tableReach),
  ringBottomDelta: tableRingRect.bottom - (rowAfter.bottom + tableReach),
  overflowX: tableStyle.overflowX,
  overflowY: tableStyle.overflowY,
  clipMargin: tableStyle.overflowClipMargin,
  scrollPaddingTop: tableScrollStyle.scrollPaddingTop,
  scrollPaddingRight: tableScrollStyle.scrollPaddingRight,
  scrollPaddingBottom: tableScrollStyle.scrollPaddingBottom,
  scrollPaddingLeft: tableScrollStyle.scrollPaddingLeft,
  scrollMarginLeft: tableScrollStyle.marginLeft,
  scrollMarginTop: tableScrollStyle.marginTop,
  scrollMarginRight: tableScrollStyle.marginRight,
  scrollMarginBottom: tableScrollStyle.marginBottom,
  scrollLeftStart: 0,
  scrollLeftEnd: tableScroll.scrollLeft,
  scrollMax: tableScroll.scrollWidth - tableScroll.clientWidth,
  ringLeftAtStart: ringAtStart,
  ringRightAtEnd: tableRingRectEnd.right - tableScrollRectEnd.right,
};

const sessionWrap = document.getElementById('session-wrap');
const session = sessionWrap.querySelector('.lumtact-ses');
const sessionItems = [...session.querySelectorAll('.lumtact-ses__item')];
const sessionItem = sessionItems[sessionItems.length - 1];
const sessionItemBefore = sessionItem.getBoundingClientRect();
sessionItem.classList.add('test-focus-visible');
sessionItem.focus();
const sessionRect = session.getBoundingClientRect();
const sessionItemAfter = sessionItem.getBoundingClientRect();
const sessionStyle = getComputedStyle(session);
const sessionItemStyle = getComputedStyle(sessionItem);
const sessionRing = {
  left: sessionItemAfter.left - tableReach,
  top: sessionItemAfter.top - tableReach,
  right: sessionItemAfter.right + tableReach,
  bottom: sessionItemAfter.bottom + tableReach,
};
const sessionResult = {
  itemLeftDelta: sessionItemAfter.left - sessionItemBefore.left,
  itemWidthDelta: sessionItemAfter.width - sessionItemBefore.width,
  itemWidth: sessionItemAfter.width,
  wrapWidth: sessionWrap.getBoundingClientRect().width,
  paddingTop: sessionStyle.paddingTop,
  paddingRight: sessionStyle.paddingRight,
  paddingBottom: sessionStyle.paddingBottom,
  paddingLeft: sessionStyle.paddingLeft,
  marginLeft: sessionStyle.marginLeft,
  marginTop: sessionStyle.marginTop,
  scrollPaddingTop: sessionStyle.scrollPaddingTop,
  scrollPaddingLeft: sessionStyle.scrollPaddingLeft,
  scrollTop: session.scrollTop,
  overflowY: sessionStyle.overflowY,
  outlineWidth: parseFloat(sessionItemStyle.outlineWidth),
  outlineOffset: parseFloat(sessionItemStyle.outlineOffset),
  outlineStyle: sessionItemStyle.outlineStyle,
  ringInside:
    sessionRing.left >= sessionRect.left - 0.5 &&
    sessionRing.right <= sessionRect.right + 0.5 &&
    sessionRing.top >= sessionRect.top - 0.5 &&
    sessionRing.bottom <= sessionRect.bottom + 0.5,
  ringLeft: sessionRing.left,
  ringTop: sessionRing.top,
  ringRight: sessionRing.right,
  ringBottom: sessionRing.bottom,
  containerLeft: sessionRect.left,
  containerTop: sessionRect.top,
  containerRight: sessionRect.right,
  containerBottom: sessionRect.bottom,
};

const result = {
  base,
  scaled,
  focus,
  secondary: { standardBorder, moreBorder },
  table: tableResult,
  session: sessionResult,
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
          columns: [
            { key: 'name', header: '名称' },
            { key: 'note', header: '备注', width: 600 },
          ],
          rows: [
            { id: 'a', name: '甲', note: '说明' },
            { id: 'b', name: '乙', note: '说明' },
          ],
          rowKey: (row: { id: string }) => row.id,
          minWidth: 900,
        }),
      ),
    ) + `<div id="session-wrap" style="width:340px;margin-top:24px">
      <div class="lumtact-ses" data-focus-scroll="" style="max-height:120px">
        <div class="lumtact-ses__head"><span>会话 · 3</span></div>
        <div class="lumtact-ses__item" role="button" tabindex="0"><div class="lumtact-ses__nm">第一项</div><div class="lumtact-ses__meta">刚</div></div>
        <div class="lumtact-ses__item" role="button" tabindex="0"><div class="lumtact-ses__nm">第二项</div><div class="lumtact-ses__meta">刚</div></div>
        <div class="lumtact-ses__item" role="button" tabindex="0"><div class="lumtact-ses__nm">第三项</div><div class="lumtact-ses__meta">刚</div></div>
      </div>
    </div>`;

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

    // 表格行：outline 契约仍成立，独立环层按 derived reach 外扩 4，且只抬环不改布局。
    expect(measured.table.rowOutlineStyle).toBe('solid');
    expect(measured.table.rowOutlineWidth).toBeCloseTo(2, 2);
    expect(measured.table.rowOutlineOffset).toBeCloseTo(2, 2);
    expect(measured.table.ringDisplay).toBe('block');
    expect(measured.table.ringPosition).toBe('absolute');
    expect(measured.table.ringBorderWidth).toBeCloseTo(2, 2);
    expect(measured.table.ringZIndex).toBe('6');
    expect(measured.table.headerCornerRadius).toBe('7px');
    expect(measured.table.lastCellCornerRadius).toBe('7px');
    expect(measured.table.evenRowBackground).toBe('rgba(0, 0, 0, 0)');
    expect(measured.table.evenRowCellBackground).not.toBe('rgba(0, 0, 0, 0)');
    expect(measured.table.reach).toBeCloseTo(4, 2);
    expect(measured.table.rowWidthDelta).toBeCloseTo(0, 3);
    expect(measured.table.rowHeightDelta).toBeCloseTo(0, 3);
    expect(measured.table.tableWidthDelta).toBeCloseTo(0, 3);
    expect(measured.table.ringLeftDelta).toBeCloseTo(0, 2);
    expect(measured.table.ringTopDelta).toBeCloseTo(0, 2);
    expect(measured.table.ringRightDelta).toBeCloseTo(0, 2);
    expect(measured.table.ringBottomDelta).toBeCloseTo(0, 2);

    // 外框 clip 通道与内层滚动通道都消费 4px reach；滚动两端环贴通道边不被裁。
    expect(measured.table.overflowX).toBe('clip');
    expect(measured.table.overflowY).toBe('clip');
    expect(measured.table.clipMargin).toBe('4px');
    expect(measured.table.scrollPaddingTop).toBe('4px');
    expect(measured.table.scrollPaddingRight).toBe('4px');
    expect(measured.table.scrollPaddingBottom).toBe('4px');
    expect(measured.table.scrollPaddingLeft).toBe('4px');
    expect(measured.table.scrollMarginLeft).toBe('-4px');
    expect(measured.table.scrollMarginTop).toBe('-4px');
    expect(measured.table.scrollMarginRight).toBe('-4px');
    expect(measured.table.scrollMarginBottom).toBe('-4px');
    expect(measured.table.scrollMax).toBeGreaterThan(0);
    expect(measured.table.scrollLeftEnd).toBeGreaterThan(0);
    expect(measured.table.ringLeftAtStart).toBeCloseTo(0, 1);
    expect(measured.table.ringRightAtEnd).toBeCloseTo(0, 1);

    // 会话滚动夹具：内容坐标不变、右呼吸位保留，末项聚焦滚动后四边环在容器内。
    expect(measured.session.itemLeftDelta).toBeCloseTo(0, 2);
    expect(measured.session.itemWidthDelta).toBeCloseTo(0, 2);
    expect(measured.session.itemWidth).toBeCloseTo(
      measured.session.wrapWidth - 12,
      1,
    );
    expect(measured.session.paddingTop).toBe('4px');
    expect(measured.session.paddingRight).toBe('16px');
    expect(measured.session.paddingBottom).toBe('4px');
    expect(measured.session.paddingLeft).toBe('4px');
    expect(measured.session.marginLeft).toBe('-4px');
    expect(measured.session.marginTop).toBe('-4px');
    expect(measured.session.scrollPaddingTop).toBe('4px');
    expect(measured.session.scrollPaddingLeft).toBe('4px');
    expect(measured.session.overflowY).toBe('auto');
    expect(measured.session.scrollTop).toBeGreaterThan(0);
    expect(measured.session.outlineStyle).toBe('solid');
    expect(measured.session.outlineWidth).toBeCloseTo(2, 2);
    expect(measured.session.outlineOffset).toBeCloseTo(2, 2);
    expect(measured.session.ringInside).toBe(true);
  });
});

if (!CHROME) {
  // 没有真实浏览器时不能假装几何通过：显式暴露测量缺口。
  console.warn('[J6] 未找到 Chrome/Chromium，真实几何契约被 skip（UNMEASURED）');
}