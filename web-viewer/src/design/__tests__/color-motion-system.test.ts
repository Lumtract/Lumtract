import { describe, it, expect } from 'vitest';
import {
  resolveColorRoles,
  resolveContrastRequirement,
  resolveMotion,
  resolveStateLayer,
  resolveSurfaceRole,
  resolveTypeScale,
  MOTION_EASINGS,
  MOTION_ROLE_SPECS,
} from '../kernel/solvers.mjs';

const palettes = {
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
    scrim: 'rgba(0,0,0,.55)',
  },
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
    scrim: 'rgba(0,0,0,.32)',
  },
};

describe('P0-A 语义色角色与成对对比', () => {
  for (const appearance of ['dark', 'light'] as const) {
    for (const contrast of ['standard', 'more'] as const) {
      it(`${appearance}/${contrast} 所有成对角色通过且无未解`, () => {
        const result = resolveColorRoles({
          palettes,
          appearance,
          context: { appearance, contrast },
        });
        expect(result.status, JSON.stringify(result.missing)).toBe('resolved');
        const pairs = result.value.pairs;
        expect(pairs.length).toBeGreaterThan(0);
        expect(pairs.every((p: { pass: boolean }) => p.pass)).toBe(true);
        expect(result.value.separations.every((s: { pass: boolean }) => s.pass)).toBe(true);
        expect(result.value.roles.contentPrimary).toMatch(/^#[0-9A-F]{6}$/);
      });
    }
  }

  it('增强对比会求解而非静默通过，并记录 adjustments', () => {
    const result = resolveColorRoles({
      palettes,
      appearance: 'dark',
      context: { appearance: 'dark', contrast: 'more' },
    });
    expect(result.status).toBe('resolved');
    expect(result.value.adjustments.length).toBeGreaterThan(0);
    expect(result.value.adjustments.some((a: { role: string }) => a.role === 'accent')).toBe(true);
    expect(result.value.pairs.every((p: { required: number }) => p.required >= 3)).toBe(true);
  });

  it('无依据的调色板不静默改色：标准对比失败具名 unresolved', () => {
    const bad = { ...palettes.dark, contentTertiary: '#555555' };
    const result = resolveColorRoles({
      palettes: { dark: bad },
      appearance: 'dark',
      context: { appearance: 'dark', contrast: 'standard' },
    });
    expect(result.status).toBe('unresolved');
    expect(result.missing.join(' ')).toContain('contentTertiary');
    expect(result.failures.some((f: { content?: string }) => f.content === 'contentTertiary')).toBe(true);
  });

  it('缺角色、非法色值都具名失败', () => {
    const missing = resolveColorRoles({ palettes: { dark: { ...palettes.dark, accent: undefined } }, appearance: 'dark' });
    expect(missing.status).toBe('unresolved');
    expect(missing.missing).toContain('accent');
    const invalid = resolveColorRoles({ palettes: { dark: { ...palettes.dark, canvas: 'nope' } }, appearance: 'dark' });
    expect(invalid.status).toBe('unresolved');
    expect(invalid.invalid[0]).toContain('canvas');
  });

  it('大字号/粗体/非文字/禁用态对比口径分层；增强对比不误伤禁用态', () => {
    expect(resolveContrastRequirement('body', { contrast: 'standard' }).value).toBe(4.5);
    expect(resolveContrastRequirement('largeText', { contrast: 'standard' }).value).toBe(3);
    expect(resolveContrastRequirement('boldText', { contrast: 'standard' }).value).toBe(3);
    expect(resolveContrastRequirement('nonText', { contrast: 'standard' }).value).toBe(3);
    expect(resolveContrastRequirement('body', { contrast: 'more' }).value).toBe(7);
    expect(resolveContrastRequirement('largeText', { contrast: 'more' }).value).toBe(4.5);
    expect(resolveContrastRequirement('nonText', { contrast: 'more' }).value).toBe(4.5);
    expect(resolveContrastRequirement('disabled', { contrast: 'more' }).value).toBe(3);
  });

  it('表面层级先检查明度差；不足时只有边界/阴影通道才放行', () => {
    const roles = resolveColorRoles({ palettes, appearance: 'dark' }).value.roles;
    const ok = resolveSurfaceRole({ roles, level: 2, backdropRole: 'canvas' });
    expect(ok.status).toBe('resolved');
    expect(ok.value.separation).toBe('tone');
    const same = resolveSurfaceRole({ roles: { ...roles, raised: roles.canvas }, level: 2, backdropRole: 'canvas' });
    expect(same.status).toBe('unresolved');
    const withBorder = resolveSurfaceRole({ roles: { ...roles, raised: roles.canvas }, level: 2, backdropRole: 'canvas', hasBorder: true });
    expect(withBorder.status).toBe('resolved');
    expect(withBorder.value.separation).toBe('border');
  });
});

describe('P0-B 动效角色与减少动态', () => {
  it('六角色时长落在既有钻石窗内，退出不长于进入', () => {
    const values = Object.fromEntries(
      Object.keys(MOTION_ROLE_SPECS).map((role) => [role, resolveMotion({ role }).value]),
    );
    expect(values.feedback.durationMs).toBeLessThanOrEqual(100);
    expect(values.state.durationMs).toBeGreaterThanOrEqual(200);
    expect(values.state.durationMs).toBeLessThanOrEqual(350);
    expect(values.enter.durationMs).toBeGreaterThanOrEqual(200);
    expect(values.enter.durationMs).toBeLessThanOrEqual(350);
    expect(values.exit.durationMs).toBeGreaterThanOrEqual(200);
    expect(values.exit.durationMs).toBeLessThanOrEqual(350);
    expect(values.exit.durationMs).toBeLessThanOrEqual(values.enter.durationMs);
    expect(values.move.durationMs).toBeLessThanOrEqual(350);
    expect(values.guidance.durationMs).toBeLessThanOrEqual(600);
    expect(values.guidance.perSessionMax).toBe(3);
    expect(values.enter.easing).toBe(MOTION_EASINGS.enter);
    expect(values.exit.easing).toBe(MOTION_EASINGS.exit);
    expect(values.feedback.easing).toBe(MOTION_EASINGS.standard);
  });

  it('减少动态：无位移、瞬时终态、不靠动效传达反馈', () => {
    for (const role of ['feedback', 'state', 'enter', 'exit', 'move', 'guidance']) {
      const result = resolveMotion({ role, context: { reducedMotion: true } });
      expect(result.status, role).toBe('resolved');
      expect(result.value.durationMs).toBe(0);
      expect(result.value.spatial).toBe(false);
      expect(result.value.allowTransform).toBe(false);
      expect(result.value.channel).toBe('instant');
    }
  });

  it('手势驱动跟手 1:1；取消/减少动态不从头重播', () => {
    const drag = resolveMotion({ role: 'move', gesture: true });
    expect(drag.status).toBe('resolved');
    expect(drag.value.durationMs).toBe(0);
    expect(drag.value.easing).toBe('linear');
    expect(drag.value.followsPointer).toBe(true);
    expect(drag.value.settleDurationMs).toBe(260);
    const reducedDrag = resolveMotion({ role: 'move', gesture: true, context: { reducedMotion: true } });
    expect(reducedDrag.value.followsPointer).toBe(true);
    expect(reducedDrag.value.settleDurationMs).toBe(0);
  });

  it('未知角色与误用手势具名失败', () => {
    expect(resolveMotion({ role: 'bounce' }).status).toBe('unresolved');
    expect(resolveMotion({ role: 'feedback', gesture: true }).status).toBe('unresolved');
  });
});

describe('P1-C 状态层与 P1-D 排版尺度', () => {
  it('状态层由内容色派生，合成后同时通过可觉差与对比', () => {
    const result = resolveStateLayer({
      background: '#262626',
      content: '#EDEDED',
      state: 'hover',
      context: { contrast: 'standard' },
    });
    expect(result.status).toBe('resolved');
    expect(result.value.overlay.css).toContain('rgba(237, 237, 237, 0.08)');
    expect(result.value.deltaL).toBeGreaterThanOrEqual(1);
    expect(result.value.contrast).toBeGreaterThanOrEqual(4.5);
  });

  it('过低透明度不满足可觉差时 unresolved 具名', () => {
    const result = resolveStateLayer({
      background: '#262626',
      content: '#EDEDED',
      state: 'hover',
      alpha: 0.002,
      context: { contrast: 'standard' },
    });
    expect(result.status).toBe('unresolved');
    expect(result.missing.join(' ')).toContain('ΔL*');
  });

  it('状态层增强对比下需满足 7:1', () => {
    const result = resolveStateLayer({
      background: '#262626',
      content: '#EDEDED',
      state: 'pressed',
      context: { contrast: 'more' },
    });
    expect(result.status).toBe('resolved');
    expect(result.value.contrast).toBeGreaterThanOrEqual(7);
  });

  it('排版角色等比缩放，200% 切换堆叠重排并保持行高关系', () => {
    const base = resolveTypeScale({ role: 'body', scale: 1 }).value;
    const large = resolveTypeScale({ role: 'body', scale: 2 }).value;
    expect(base.sizePx).toBe(14);
    expect(base.lineHeightPx).toBe(22);
    expect(base.reflow).toBe('inline');
    expect(large.sizePx).toBe(28);
    expect(large.lineHeightPx).toBe(44);
    expect(large.reflow).toBe('stack');
    expect(large.sizePx / base.sizePx).toBeCloseTo(2);
    expect(resolveTypeScale({ role: 'nope' }).status).toBe('unresolved');
  });
});