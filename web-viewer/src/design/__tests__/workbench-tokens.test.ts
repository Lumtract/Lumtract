import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCssVars, contrastRatio } from '../contrast';
import { workbench } from '../tokens';

/**
 * 对话工作台语义层契约
 * ────────────────────────────────────────────────────────
 * 守卫三件事：
 * 1. CSS 角色值 ↔ TS workbench 元数据不漂移（单一事实源）；
 * 2. 文字角色达到 WCAG AA 4.5:1，focus ring 达到非文字 3:1；
 * 3. 每个角色有 source / constraints / why / hardness，无裸值。
 *
 * 说明：root 即暗色默认；[data-theme='light'] 覆盖 literal 角色；
 * 别名型角色通过 var() 随主题翻转，因此这里先合并再解析 var()。
 */

const CSS = readFileSync(join(__dirname, '..', 'lumtact-tokens.css'), 'utf-8');
const ROOT = parseCssVars(CSS, ':root {');
const LIGHT = parseCssVars(CSS, "[data-theme='light']");
const DARK = parseCssVars(CSS, "[data-theme='dark']");

const THEMES = {
  light: { ...ROOT, ...LIGHT },
  dark: { ...ROOT, ...DARK },
} as const;

type ThemeName = keyof typeof THEMES;

function normalize(v: string): string {
  return v.replace(/\s+/g, '').toLowerCase();
}

function resolve(theme: ThemeName, varName: string): string {
  const vars = THEMES[theme];
  let value = vars[varName];
  let guard = 0;
  while (value && /^var\(/.test(value.trim())) {
    const m = value.match(/var\(\s*(--[a-z0-9-]+)\s*\)/i);
    if (!m) throw new Error(`${theme}: 无法解析 ${varName}=${value}`);
    value = vars[m[1]];
    if (!value) throw new Error(`${theme}: ${varName} 引用未定义 ${m[1]}`);
    if (++guard > 8) throw new Error(`${theme}: ${varName} 变量循环`);
  }
  if (!value) throw new Error(`${theme}: 缺少变量 ${varName}`);
  return value.trim();
}

function wb(theme: ThemeName, key: keyof typeof workbench): string {
  return resolve(theme, `--wb-${key}`);
}

function ratio(theme: ThemeName, fgKey: string, bg: string): number {
  return contrastRatio(wb(theme, fgKey as keyof typeof workbench), bg);
}

describe('对话工作台语义层 · 元数据完整', () => {
  it('每个角色都带 source / constraints / why / hardness', () => {
    for (const [key, pair] of Object.entries(workbench)) {
      for (const theme of ['light', 'dark'] as const) {
        const t = pair[theme];
        expect(t.source.length, `${key}.${theme} 缺 source`).toBeGreaterThan(0);
        expect(t.constraints.length, `${key}.${theme} 缺 constraints`).toBeGreaterThan(0);
        expect(t.why.length, `${key}.${theme} 缺 why`).toBeGreaterThan(0);
        expect(['diamond', 'steel', 'clay'], `${key}.${theme} hardness 非法`).toContain(t.hardness);
        expect(t.value.length, `${key}.${theme} 值为空`).toBeGreaterThan(0);
      }
    }
  });

  it('覆盖本轮要求的语义角色', () => {
    const required = [
      'link', 'link-hover',
      'tag-bg', 'tag-border', 'tag-fg',
      'hashtag-bg', 'hashtag-bg-hover', 'hashtag-border', 'hashtag-fg',
      'code-bg', 'code-border', 'code-fg',
      'highlight-bg', 'highlight-fg',
      'focus-ring',
      'success-bg', 'success-fg', 'success-on-fill',
      'warn-bg', 'warn-fg', 'warn-on-fill',
      'danger-bg', 'danger-fg', 'danger-on-fill',
      'running-bg', 'running-fg',
      'ink-primary', 'ink-secondary', 'ink-tertiary',
      'surface-canvas', 'surface-sidebar', 'surface-composer',
      'surface-context', 'surface-overlay', 'surface-user-bubble',
    ];
    for (const key of required) {
      expect(key in workbench, `缺少角色 ${key}`).toBe(true);
    }
  });
});

describe('对话工作台语义层 · CSS ↔ TS 单一事实源', () => {
  it('CSS --wb-* 值与 tokens.ts workbench 完全一致', () => {
    for (const [key, pair] of Object.entries(workbench)) {
      for (const theme of ['light', 'dark'] as const) {
        const actual = normalize(resolve(theme, `--wb-${key}`));
        const expected = normalize(pair[theme].value);
        expect(
          actual,
          `漂移：--wb-${key} (${theme}) CSS=${actual}，TS=${expected}`,
        ).toBe(expected);
      }
    }
  });
});

describe('对话工作台语义层 · 对比度实测门槛', () => {
  const surfaces = ['canvas', 'sidebar', 'composer', 'context'] as const;

  it('正文/次级/三级/caption/placeholder 在四种表面上 ≥ 4.5:1', () => {
    const inks = ['ink-primary', 'ink-secondary', 'ink-tertiary', 'ink-caption', 'ink-placeholder'] as const;
    for (const theme of ['light', 'dark'] as const) {
      for (const ink of inks) {
        for (const s of surfaces) {
          const bg = wb(theme, `surface-${s}`);
          const r = ratio(theme, ink, bg);
          expect(
            r,
            `${theme}: ${ink} on ${bg} = ${r.toFixed(2)} < 4.5`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('link / link-hover 在三种表面上 ≥ 4.5:1', () => {
    for (const theme of ['light', 'dark'] as const) {
      for (const ink of ['link', 'link-hover'] as const) {
        for (const s of ['canvas', 'sidebar', 'composer'] as const) {
          const r = ratio(theme, ink, wb(theme, `surface-${s}`));
          expect(r, `${theme}: ${ink} on ${s} = ${r.toFixed(2)} < 4.5`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('tag / hashtag / code / highlight 文字在自身底上 ≥ 4.5:1', () => {
    for (const theme of ['light', 'dark'] as const) {
      const pairs: Array<[string, string, string]> = [
        ['tag', 'tag-fg', 'tag-bg'],
        ['hashtag', 'hashtag-fg', 'hashtag-bg'],
        ['hashtag hover', 'hashtag-fg', 'hashtag-bg-hover'],
        ['code', 'code-fg', 'code-bg'],
        ['highlight', 'highlight-fg', 'highlight-bg'],
      ];
      for (const [label, fgKey, bgKey] of pairs) {
        const r = ratio(theme, fgKey, wb(theme, bgKey as keyof typeof workbench));
        expect(r, `${theme}: ${label} = ${r.toFixed(2)} < 4.5`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('成功/警告/危险/运行中 的 fg/bg 与 on-fill 均 ≥ 4.5:1', () => {
    const fills: Record<string, string> = {
      success: '--success-fill',
      warn: '--warn-fill',
      danger: '--danger-fill',
      running: '--brand-fill',
    };
    for (const theme of ['light', 'dark'] as const) {
      for (const key of ['success', 'warn', 'danger', 'running'] as const) {
        const fgOnBg = ratio(theme, `${key}-fg`, wb(theme, `${key}-bg` as keyof typeof workbench));
        expect(fgOnBg, `${theme}: ${key}-fg/bg = ${fgOnBg.toFixed(2)} < 4.5`).toBeGreaterThanOrEqual(4.5);
        const fill = resolve(theme, fills[key]);
        const onFill = ratio(theme, `${key}-on-fill`, fill);
        expect(onFill, `${theme}: ${key}-on-fill/fill = ${onFill.toFixed(2)} < 4.5`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('用户气泡正文、文本选择、文本选择前景 ≥ 4.5:1', () => {
    for (const theme of ['light', 'dark'] as const) {
      const bubble = ratio(theme, 'ink-primary', wb(theme, 'surface-user-bubble'));
      expect(bubble, `${theme}: 用户气泡正文 = ${bubble.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
      const selection = ratio(theme, 'selection-fg', wb(theme, 'selection-bg'));
      expect(selection, `${theme}: selection fg/bg = ${selection.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('focus ring 对画布/侧栏/输入卡片 ≥ 3:1（非文字）', () => {
    for (const theme of ['light', 'dark'] as const) {
      for (const s of ['canvas', 'sidebar', 'composer'] as const) {
        const r = ratio(theme, 'focus-ring', wb(theme, `surface-${s}`));
        expect(r, `${theme}: focus ring on ${s} = ${r.toFixed(2)} < 3`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('tag 与 hashtag 的角色表面/文字不同，不靠单一色深混用', () => {
    for (const theme of ['light', 'dark'] as const) {
      expect(wb(theme, 'tag-bg')).not.toBe(wb(theme, 'hashtag-bg'));
      expect(wb(theme, 'tag-fg')).not.toBe(wb(theme, 'hashtag-fg'));
    }
  });
});