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
const REPO_ROOT = join(__dirname, '..', '..', '..', '..');

const BUTTON_FOCUS_BLOCK =
  /\.lumtact-btn\[data-state='focus'\],\s*\.lumtact-btn:focus-visible\s*\{([^}]*)\}/;

/** 只抓完整硬编码声明；var(--x, 2px) 的末端 fallback 合法，不算违规。 */
const HARDCODED_OUTLINE =
  /(?:^|[;{\s])outline:\s*(?:\d*\.?\d+px)\s+solid\b|(?:^|[;{\s])outline-offset:\s*-?\d*\.?\d+px\b/;

function buttonFocusBlock(css: string): string {
  const match = css.match(BUTTON_FOCUS_BLOCK);
  expect(match, '未找到 .lumtact-btn 焦点规则块').not.toBeNull();
  return match![1];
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
