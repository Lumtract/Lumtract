import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCssVars, numOf } from '../contrast';
import { hit, radius } from '../tokens';
import { CONTEXT_TOKEN_NAMES, resolveContextTokens } from '../context-tokens';
import {
  resolveConcentricRadius,
  resolveContrastRequirement,
  resolveDesignContext,
  resolveTargetSize,
} from '../kernel/solvers.mjs';

const ROOT = join(__dirname, '..', '..', '..');
const TOKENS_CSS = readFileSync(join(__dirname, '..', 'lumtact-tokens.css'), 'utf-8');
const LUMTACT_CSS = readFileSync(join(__dirname, '..', 'lumtact.css'), 'utf-8');
const CSS_ROOT = parseCssVars(TOKENS_CSS, ':root {');
const CSS_LIGHT = parseCssVars(TOKENS_CSS, "[data-theme='light']");
const BRIEF_SCRIPT = join(ROOT, 'scripts', 'lumtract-brief.mjs');

const LIGHT_TOUCH = resolveDesignContext({
  appearance: 'light',
  contrast: 'standard',
  reducedMotion: false,
  inputModality: 'touch',
  availableWidth: 390,
});

function briefOutput(): string {
  return execFileSync(
    process.execPath,
    [
      BRIEF_SCRIPT,
      '--project', '某项目',
      '--preference', '冷静、低密度',
      '--appearance', 'light',
      '--contrast', 'standard',
      '--text-scale', '1',
      '--input', 'touch',
      '--width', '390',
    ],
    {
      cwd: ROOT,
      encoding: 'utf-8',
      timeout: 20_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
}

function tableRow(output: string, id: string): string[] {
  const line = output.split(/\r?\n/).find((row) => row.startsWith(`| ${id} |`));
  expect(line, `确认表缺少 ${id} 行`).toBeDefined();
  return line!.split('|').map((cell) => cell.trim()).slice(1, -1);
}

describe('J3 · 上下文推导与静态令牌同源', () => {
  it('touch 44 / edge 32 由 solver 求出，tokens.ts 与 CSS 不再各存一份数字', () => {
    const touch = resolveContextTokens({ context: LIGHT_TOUCH, rootFontSizePx: 16 });
    const edge = resolveContextTokens({
      context: LIGHT_TOUCH,
      rootFontSizePx: 16,
    });
    const solverTouch = resolveTargetSize(LIGHT_TOUCH);
    const solverEdge = resolveTargetSize(LIGHT_TOUCH, { edge: true });

    expect(solverTouch).toMatchObject({ status: 'resolved', valuePx: 44 });
    expect(solverEdge).toMatchObject({ status: 'resolved', valuePx: 32 });
    expect(touch.hitMin).toMatchObject({ status: 'resolved', valuePx: 44 });
    expect(touch.cssVars['--hit-min']).toBe('44px');
    expect(hit.min.value).toBe(solverTouch.status === 'resolved' ? solverTouch.valuePx : NaN);
    expect(hit.edgeMin.value).toBe(solverEdge.status === 'resolved' ? solverEdge.valuePx : NaN);
    expect(numOf(CSS_ROOT['--hit-min'] ?? '')).toBe(hit.min.value);
    expect(edge.cssVars['--hit-min']).toBe('44px');
  });

  it('pointer 通道显式 unresolved，不写 --hit-min，不伪装默认解', () => {
    const pointer = resolveContextTokens({
      context: { inputModality: 'pointer', appearance: 'light' },
      rootFontSizePx: 16,
    });
    expect(pointer.hitMin.status).toBe('unresolved');
    expect(pointer.cssVars['--hit-min']).toBeUndefined();
    // 静态令牌仍在：它是 CSS 的显式回退，不是 solver 的 pointer 解。
    expect(numOf(CSS_ROOT['--hit-min'] ?? '')).toBe(44);
  });

  it('同心子圆角由 resolveConcentricRadius 派生为 tok，不在组件里重算', () => {
    const solved = resolveConcentricRadius(radius.md, 1);
    expect(solved).toMatchObject({ status: 'resolved', valuePx: 7 });
    expect(radius.tableChild.value).toBe(7);
    expect(radius.tableChild.constraints).toContain('P-002');
  });

  it('根字号 20px → 文字尺度 1.25，并写入 --lumtract-text-scale', () => {
    const scaled = resolveContextTokens({
      context: LIGHT_TOUCH,
      rootFontSizePx: 20,
    });
    expect(scaled.textScale).toMatchObject({ status: 'resolved', value: 1.25 });
    expect(scaled.context.textScale).toBe(1.25);
    expect(scaled.cssVars['--lumtract-text-scale']).toBe('1.25');
    expect(scaled.cssVars['--hit-min']).toBe('44px');
  });

  it('增强对比：solveForeground 求解四条角色并满足对应阈值，标准对比不写覆盖', () => {
    const colors = {
      background: CSS_LIGHT['--bg-surface'],
      seeds: {
        '--text-1': CSS_LIGHT['--text-1'],
        '--text-2': CSS_LIGHT['--text-2'],
        '--line': CSS_LIGHT['--line'],
        '--line-strong': CSS_LIGHT['--line-strong'],
      },
    };
    const more = resolveContextTokens({
      context: { ...LIGHT_TOUCH, contrast: 'more' },
      rootFontSizePx: 16,
      colors,
    });
    expect(more.foreground).toHaveLength(4);
    for (const entry of more.foreground) {
      expect(entry.result.status, `${entry.name} 应可求解`).toBe('resolved');
      if (entry.result.status === 'resolved') {
        const required = entry.role === 'text' ? 7 : 3;
        expect(entry.result.required).toBe(required);
        expect(entry.result.achieved).toBeGreaterThanOrEqual(required);
        expect(more.cssVars[entry.name]).toBe(entry.result.value);
      }
    }

    const line = more.foreground.find((entry) => entry.name === '--line')!;
    expect(line.result.status === 'resolved' && line.result.steps).toBeGreaterThan(0);
    const text1 = more.foreground.find((entry) => entry.name === '--text-1')!;
    expect(text1.result.status === 'resolved' && text1.result.steps).toBe(0);
    expect(more.cssVars['--text-1']).toBe(CSS_LIGHT['--text-1']);
    const text2 = more.foreground.find((entry) => entry.name === '--text-2')!;
    expect(text2.result.status === 'resolved' && text2.result.steps).toBeGreaterThan(0);
    expect(more.cssVars['--text-2']).not.toBe(CSS_LIGHT['--text-2']);

    const standard = resolveContextTokens({
      context: LIGHT_TOUCH,
      rootFontSizePx: 16,
      colors,
    });
    expect(standard.foreground).toEqual([]);
    for (const name of ['--text-1', '--text-2', '--line', '--line-strong']) {
      expect(standard.cssVars[name]).toBeUndefined();
    }
  });

  it('增强对比缺少颜色输入时显式 unresolved，不写覆盖变量', () => {
    const missing = resolveContextTokens({
      context: { ...LIGHT_TOUCH, contrast: 'more' },
      rootFontSizePx: 16,
    });
    expect(missing.foreground).toHaveLength(4);
    expect(missing.foreground.every((entry) => entry.result.status === 'unresolved')).toBe(true);
    expect(Object.keys(missing.cssVars).every((name) => CONTEXT_TOKEN_NAMES.includes(name as never))).toBe(true);
    expect(missing.cssVars['--text-1']).toBeUndefined();
    expect(missing.cssVars['--line']).toBeUndefined();
  });
});

describe('J8 · 意图确认表默认通过并进入上下文', () => {
  it('非交互 brief 输出 7 行，P0/must/yes 自动锁定，无需逐项确认', () => {
    const output = briefOutput();
    expect(output).toContain('## 0. 意图确认表');
    const rows = output.split(/\r?\n/).filter((line) => /^\| I-0[1-7] \|/.test(line));
    expect(rows).toHaveLength(7);

    for (const id of ['I-02', 'I-03', 'I-06']) {
      const row = tableRow(output, id);
      expect(row[3], `${id} 优先级`).toBe('P0');
      expect(row[4], `${id} 重要度`).toBe('must');
      expect(row[5], `${id} 锁定`).toBe('yes');
    }

    const textRequirement = resolveContrastRequirement('text', LIGHT_TOUCH);
    expect(textRequirement.status).toBe('resolved');
    expect(tableRow(output, 'I-02')[2]).toContain(`${textRequirement.status === 'resolved' ? textRequirement.value : NaN}:1`);
    expect(tableRow(output, 'I-03')[2]).toContain('44px');
    expect(tableRow(output, 'I-06')[2]).toContain('保留动效通道');
  });

  it('锁定上下文直接进入 resolver 与 CSS 变量，无需二次人工确认', () => {
    const solved = resolveContextTokens({ context: LIGHT_TOUCH, rootFontSizePx: 16 });
    expect(solved.context).toMatchObject({
      appearance: 'light',
      contrast: 'standard',
      reducedMotion: false,
      inputModality: 'touch',
      availableWidth: 390,
    });
    expect(solved.hitMin).toMatchObject({ status: 'resolved', valuePx: 44 });
    expect(solved.cssVars['--hit-min']).toBe('44px');
    expect(solved.cssVars['--lumtract-text-scale']).toBe('1');
  });
});

describe('J2 · 改档位不改组件', () => {
  const WAVE = join(ROOT, 'src', 'components', 'WaveButton.tsx');
  const TABLE = join(ROOT, 'src', 'components', 'EdgeVeilTable.tsx');

  it('WaveButton 不读取设计上下文或 solver，只经 CSS 变量消费', () => {
    const source = readFileSync(WAVE, 'utf-8');
    expect(source).not.toMatch(
      /DesignContextRoot|resolveTargetSize|resolveTextScale|solveForeground|resolveContextTokens|matchMedia|data-theme/,
    );
    expect(source).not.toMatch(/\btextScale\b/);
    expect(LUMTACT_CSS).toContain('var(--hit-min, 44px)');
    expect(LUMTACT_CSS).toMatch(/calc\(40px \* var\(--lumtract-text-scale, 1\)\)/);
    const edgeTable = readFileSync(join(ROOT, 'src', 'components', 'EdgeVeilTable.tsx'), 'utf-8');
    expect(edgeTable).not.toMatch(/from ['"]\.\.\/design\/generative\.mjs['"]/);
    expect(edgeTable).not.toMatch(/resolveConcentricRadius\s*\(/);
    expect(edgeTable).toContain('radius.tableChild.value');
  });

  it('切换上下文前后组件源码 hash 不变（行为由变量驱动）', () => {
    const hash = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
    const before = [hash(WAVE), hash(TABLE)];
    resolveContextTokens({ context: LIGHT_TOUCH, rootFontSizePx: 16 });
    resolveContextTokens({
      context: { ...LIGHT_TOUCH, contrast: 'more' },
      rootFontSizePx: 20,
      colors: {
        background: CSS_LIGHT['--bg-surface'],
        seeds: { '--text-1': CSS_LIGHT['--text-1'] },
      },
    });
    expect([hash(WAVE), hash(TABLE)]).toEqual(before);
  });
});