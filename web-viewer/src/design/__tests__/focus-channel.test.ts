import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { focus } from '../tokens';
import { resolveFocusChannel } from '../kernel/solvers.mjs';

/**
 * 焦点绘制通道同源契约（IX-12 候选）
 * ────────────────────────────────────────────────────────
 * solver 拥有 reach = width + offset；tokens.ts 只投影，不手抄 4px。
 * CSS ↔ TS 数值一致性由 tokens.contract.test.ts 的 pairs 守卫，避免第二份解析账本。
 * 本文件只保留 solver → token 同源、组件消费与可失败注入证明。
 */

const LUMTACT_CSS = readFileSync(
  join(__dirname, '..', 'lumtact.css'),
  'utf-8',
);
const SESSIONS_CSS = readFileSync(
  join(__dirname, '..', 'lumtact-sessions.css'),
  'utf-8',
);
const TABLE_SOURCE = readFileSync(
  join(__dirname, '..', '..', 'components', 'EdgeVeilTable.tsx'),
  'utf-8',
);
const SESSION_FIXTURE_SOURCE = readFileSync(
  join(__dirname, '..', '..', 'components', 'SessionList.stories.tsx'),
  'utf-8',
);
const REPO_ROOT = join(__dirname, '..', '..', '..', '..');

const BUTTON_FOCUS_BLOCK =
  /\.lumtact-btn\[data-state='focus'\],\s*\.lumtact-btn:focus-visible\s*\{([^}]*)\}/;
const TABLE_ROW_FOCUS_BLOCK =
  /\.lumtact-table__el tbody tr:focus-visible\s*\{([^}]*)\}/;
const TABLE_RING_BLOCK = /\.lumtact-table__ring\s*\{([^}]*)\}/;
const SESSION_FOCUS_BLOCK =
  /\.lumtact-ses__item:focus-visible,\s*\.lumtact-btn-icon:focus-visible\s*\{([^}]*)\}/;
const FOCUS_CLIP_BLOCK = /\[data-focus-clip\]\s*\{([^}]*)\}/;
const FOCUS_SCROLL_BLOCK = /\[data-focus-scroll\]\s*\{([^}]*)\}/;

/** 只抓完整硬编码声明；var(--x, 2px) 的末端 fallback 合法，不算违规。 */
const HARDCODED_OUTLINE =
  /(?:^|[;{\s])outline:\s*(?:\d*\.?\d+px)\s+solid\b|(?:^|[;{\s])outline-offset:\s*-?\d*\.?\d+px\b/;

function blockOf(css: string, pattern: RegExp, label: string): string {
  const match = css.match(pattern);
  expect(match, `未找到 ${label} 规则块`).not.toBeNull();
  return match![1];
}

function buttonFocusBlock(css: string): string {
  return blockOf(css, BUTTON_FOCUS_BLOCK, '.lumtact-btn 焦点');
}

/** 剥掉 var(--x, fallback) 的合法末端 fallback 后，不应再有写死的 px 数值。 */
function withoutVarFallbacks(block: string): string {
  return block.replace(/var\(\s*--[^,)]+,\s*[^)]*\)/g, 'var()');
}

describe('焦点绘制通道 · solver → token 同源', () => {
  it('resolveFocusChannel 2/2 求出 reach 4 与外扩通道 4', () => {
    const solved = resolveFocusChannel({ ringWidth: 2, ringOffset: 2 });
    expect(solved).toMatchObject({
      status: 'resolved',
      ringWidthPx: 2,
      ringOffsetPx: 2,
      valuePx: 4,
      clipMarginPx: 4,
    });
  });

  it('tokens.focus.ring 投影 solver 结果，reach 是关系不是抄来的常量', () => {
    const solved = resolveFocusChannel({ ringWidth: 2, ringOffset: 2 });
    expect(solved.status).toBe('resolved');
    if (solved.status !== 'resolved') return;
    expect(focus.ring.width.value).toBe(solved.ringWidthPx);
    expect(focus.ring.offset.value).toBe(solved.ringOffsetPx);
    expect(focus.ring.reach.value).toBe(solved.valuePx);
    expect(focus.ring.width.value + focus.ring.offset.value).toBe(
      focus.ring.reach.value,
    );
  });

  it('active 推导快照消费 focus.ring.*，值与 tokens.ts 一致', () => {
    const index = JSON.parse(
      readFileSync(join(REPO_ROOT, 'derivations', 'INDEX.json'), 'utf-8'),
    ) as { snapshots: Array<{ id: string; status: string; path: string }> };
    const active = index.snapshots.find((entry) => entry.status === 'active');
    expect(active, 'INDEX 缺少 active 推导快照').toBeDefined();
    const snap = JSON.parse(
      readFileSync(join(REPO_ROOT, active!.path), 'utf-8'),
    ) as {
      tokens?: {
        focus?: {
          ring?: Record<'width' | 'offset' | 'reach', { $value?: { value?: number } }>;
        };
      };
    };
    const ring = snap.tokens?.focus?.ring;
    expect(ring?.width?.$value?.value).toBe(focus.ring.width.value);
    expect(ring?.offset?.$value?.value).toBe(focus.ring.offset.value);
    expect(ring?.reach?.$value?.value).toBe(focus.ring.reach.value);
  });
});

describe('焦点绘制通道 · 按钮消费变量', () => {
  it('WaveButton 焦点规则消费 --focus-ring-*，不写死 outline 数值', () => {
    const block = buttonFocusBlock(LUMTACT_CSS);
    expect(block).toMatch(
      /outline:\s*var\(--focus-ring-width,\s*2px\)\s+solid\s+var\(--brand/,
    );
    expect(block).toMatch(/outline-offset:\s*var\(--focus-ring-offset,\s*2px\)/);
    expect(HARDCODED_OUTLINE.test(block)).toBe(false);
  });

  it('注入失败：把变量换成写死的 2px 时，检测器必须变红', () => {
    const block = buttonFocusBlock(LUMTACT_CSS);
    const mutated = block.replace(/var\(--focus-ring-width,\s*2px\)/, '2px');
    expect(mutated).not.toBe(block);
    expect(HARDCODED_OUTLINE.test(mutated)).toBe(true);
    // 合法的无 JS fallback 不能被误判
    expect(
      HARDCODED_OUTLINE.test(
        'outline: var(--focus-ring-width, 2px) solid var(--brand, #2b8cbe); outline-offset: var(--focus-ring-offset, 2px);',
      ),
    ).toBe(false);
  });
});


describe('焦点绘制通道 · 滚动容器与表格行消费', () => {
  it('表格行 outline 与表内绘制环都消费 --focus-ring-*，不再写死 -2px 或 2px', () => {
    const rowBlock = blockOf(LUMTACT_CSS, TABLE_ROW_FOCUS_BLOCK, '表格行焦点');
    expect(rowBlock).toMatch(
      /outline:\s*var\(--focus-ring-width,\s*2px\)\s+solid\s+var\(--brand/,
    );
    expect(rowBlock).toMatch(/outline-offset:\s*var\(--focus-ring-offset,\s*2px\)/);
    expect(HARDCODED_OUTLINE.test(rowBlock)).toBe(false);
    expect(withoutVarFallbacks(rowBlock)).not.toMatch(/\d+(?:\.\d+)?px/);

    const ringBlock = blockOf(LUMTACT_CSS, TABLE_RING_BLOCK, '表格行焦点绘制环');
    expect(ringBlock).toMatch(
      /inset:\s*calc\(var\(--focus-ring-reach,\s*4px\)\s*\*\s*-1\)/,
    );
    expect(ringBlock).not.toMatch(
      /var\(--focus-ring-width[^)]*\)\s*\+\s*var\(--focus-ring-offset/,
    );
    expect(ringBlock).toMatch(
      /border:\s*var\(--focus-ring-width,\s*2px\)\s+solid\s+var\(--brand/,
    );
    expect(withoutVarFallbacks(ringBlock)).not.toMatch(/\d+(?:\.\d+)?px/);
  });

  it('会话列表夹具焦点规则消费 --focus-ring-*，并保留原 12px 右侧呼吸位', () => {
    const block = blockOf(SESSIONS_CSS, SESSION_FOCUS_BLOCK, '会话项焦点');
    expect(block).toMatch(
      /outline:\s*var\(--focus-ring-width,\s*2px\)\s+solid\s+var\(--brand/,
    );
    expect(block).toMatch(/outline-offset:\s*var\(--focus-ring-offset,\s*2px\)/);
    expect(HARDCODED_OUTLINE.test(block)).toBe(false);
    expect(withoutVarFallbacks(block)).not.toMatch(/\d+(?:\.\d+)?px/);
    expect(SESSIONS_CSS).toMatch(
      /\.lumtact-ses\[data-focus-scroll\]\s*\{[^}]*padding-right:\s*calc\(var\(--focus-ring-reach,\s*4px\)\s*\+\s*12px\)/,
    );
  });

  it('data-focus-clip / data-focus-scroll 通道只消费 derived reach，且 clip 规则位于 .lumtact-table 之后', () => {
    const clipBlock = blockOf(LUMTACT_CSS, FOCUS_CLIP_BLOCK, '[data-focus-clip]');
    expect(clipBlock).toMatch(/overflow:\s*clip/);
    expect(clipBlock).toMatch(
      /overflow-clip-margin:\s*var\(--focus-ring-reach,\s*4px\)/,
    );
    expect(withoutVarFallbacks(clipBlock)).not.toMatch(/\d+(?:\.\d+)?px/);

    const scrollBlock = blockOf(LUMTACT_CSS, FOCUS_SCROLL_BLOCK, '[data-focus-scroll]');
    expect(scrollBlock).toMatch(/padding:\s*var\(--focus-ring-reach,\s*4px\)/);
    expect(scrollBlock).toMatch(
      /margin:\s*calc\(var\(--focus-ring-reach,\s*4px\)\s*\*\s*-1\)/,
    );
    expect(scrollBlock).toMatch(
      /scroll-padding:\s*var\(--focus-ring-reach,\s*4px\)/,
    );
    expect(withoutVarFallbacks(scrollBlock)).not.toMatch(/\d+(?:\.\d+)?px/);

    const tableRuleIndexes = Array.from(
      LUMTACT_CSS.matchAll(/\.lumtact-table\s*\{/g),
      (match) => match.index ?? -1,
    );
    expect(tableRuleIndexes.length).toBeGreaterThan(0);
    const clipIndex = LUMTACT_CSS.indexOf('[data-focus-clip]');
    expect(clipIndex).toBeGreaterThan(Math.max(...tableRuleIndexes));
  });

  it('表格组件与 SessionList 夹具真的挂上通道/环结构，规则不是孤儿', () => {
    expect(TABLE_SOURCE).toContain('data-focus-clip=""');
    expect(TABLE_SOURCE).toContain('data-focus-scroll=""');
    expect(TABLE_SOURCE).toContain('lumtact-table__ring');
    expect(SESSION_FIXTURE_SOURCE).toContain('data-focus-scroll=""');
  });

  it('注入失败：表格行写死 outline 或通道写死 clip 数值时，检测器必须变红', () => {
    const rowBlock = blockOf(LUMTACT_CSS, TABLE_ROW_FOCUS_BLOCK, '表格行焦点');
    const mutatedRow = rowBlock.replace(
      /var\(--focus-ring-width,\s*2px\)/,
      '2px',
    );
    expect(mutatedRow).not.toBe(rowBlock);
    expect(HARDCODED_OUTLINE.test(mutatedRow)).toBe(true);

    const clipBlock = blockOf(LUMTACT_CSS, FOCUS_CLIP_BLOCK, '[data-focus-clip]');
    const mutatedClip = clipBlock.replace(/var\(--focus-ring-reach,\s*4px\)/, '4px');
    expect(mutatedClip).not.toBe(clipBlock);
    expect(withoutVarFallbacks(mutatedClip)).toMatch(/\d+(?:\.\d+)?px/);

    const ringBlock = blockOf(LUMTACT_CSS, TABLE_RING_BLOCK, '表格行焦点绘制环');
    const mutatedRing = ringBlock.replace(
      /inset:\s*[^;]+;/,
      'inset: calc((var(--focus-ring-width, 2px) + var(--focus-ring-offset, 2px)) * -1);',
    );
    expect(mutatedRing).not.toBe(ringBlock);
    expect(mutatedRing).not.toMatch(
      /inset:\s*calc\(var\(--focus-ring-reach,\s*4px\)\s*\*\s*-1\)/,
    );
    expect(mutatedRing).toMatch(
      /var\(--focus-ring-width[^)]*\)\s*\+\s*var\(--focus-ring-offset/,
    );
  });
});
