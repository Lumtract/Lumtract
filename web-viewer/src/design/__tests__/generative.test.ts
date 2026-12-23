import { describe, it, expect } from 'vitest';
import {
  BOUNDARIES,
  resolveDesignContext,
  resolveTextScale,
  resolveTargetSize,
  resolveConcentricRadius,
  resolveFocusChannel,
  resolveContrastRequirement,
  solveForeground,
  resolveAcquisitionIndex,
} from '../generative.mjs';
import { contrastRatio } from '../contrast';

/**
 * 生成式核心的行为测试（不是新增设计判据）：
 * 这些用例只确认「上下文 → 求解器 → 带 trace 的解」这条结构链真的在算，
 * 以及未知/不可达时显式 unresolved，不偷偷回退到拍脑袋值。
 */

describe('设计上下文', () => {
  it('缺省上下文给出可复现基线', () => {
    expect(resolveDesignContext()).toMatchObject({
      appearance: 'dark',
      contrast: 'standard',
      reducedMotion: false,
      textScale: 1,
      inputModality: 'touch',
      availableWidth: null,
    });
  });

  it('非法上下文显式失败', () => {
    expect(() => resolveDesignContext({ appearance: 'blue' as never })).toThrow();
    expect(() => resolveDesignContext({ textScale: 0 })).toThrow();
    expect(() => resolveDesignContext({ availableWidth: -1 })).toThrow();
  });

  it('根字号换算为用户文字尺度', () => {
    const base = resolveTextScale(BOUNDARIES.cssInitialFontSizePx.value);
    expect(base.status).toBe('resolved');
    expect(base.status === 'resolved' ? base.value : null).toBe(1);
    const scaled = resolveTextScale(20);
    expect(scaled.status === 'resolved' ? scaled.value : null).toBe(1.25);
    expect(resolveTextScale(Number.NaN).status).toBe('unresolved');
  });
});

describe('边界求解', () => {
  it('触控目标从 P-010 边界求解，不写第二份 44', () => {
    const touch = resolveDesignContext({ inputModality: 'touch' });
    const target = resolveTargetSize(touch);
    expect(target.status === 'resolved' ? target.valuePx : null).toBe(BOUNDARIES.touchTargetMinPx.value);
    const edge = resolveTargetSize(touch, { edge: true });
    expect(edge.status === 'resolved' ? edge.valuePx : null).toBe(BOUNDARIES.touchTargetEdgeMinPx.value);
  });

  it('缺少对应输入通道边界时显式 unresolved', () => {
    const pointer = resolveDesignContext({ inputModality: 'pointer' });
    const target = resolveTargetSize(pointer);
    expect(target.status).toBe('unresolved');
  });

  it('同心圆角按容器关系求解，太远自动归零', () => {
    const inner = resolveConcentricRadius(8, 1);
    expect(inner.status === 'resolved' ? inner.valuePx : null).toBe(7);
    const zero = resolveConcentricRadius(4, 12);
    expect(zero.status === 'resolved' ? zero.valuePx : null).toBe(0);
    expect(resolveConcentricRadius(-1, 1).status).toBe('unresolved');
  });
});

describe('对比度求解', () => {
  it('已满足要求的候选色保持不动', () => {
    const context = resolveDesignContext({ appearance: 'dark', contrast: 'standard' });
    const result = solveForeground({
      background: '#1F1F1F',
      seed: '#EDEDED',
      role: 'text',
      context,
    });
    expect(result.status).toBe('resolved');
    if (result.status === 'resolved') {
      expect(result.value).toBe('#EDEDED');
      expect(result.steps).toBe(0);
    }
  });

  it('增强对比时向前景可读方向求解并达到目标', () => {
    const context = resolveDesignContext({ appearance: 'dark', contrast: 'more' });
    const result = solveForeground({
      background: '#1F1F1F',
      seed: '#A8A8A8',
      role: 'text',
      context,
    });
    expect(result.status).toBe('resolved');
    if (result.status === 'resolved' && result.value) {
      expect(contrastRatio(result.value, '#1F1F1F')).toBeGreaterThanOrEqual(7 - 1e-6);
      expect(result.value).not.toBe('#A8A8A8');
    }
  });

  it('背景上不存在可达前景时返回 unresolved', () => {
    const context = resolveDesignContext({ contrast: 'more' });
    const result = solveForeground({
      background: '#777777',
      seed: '#777777',
      role: 'text',
      context,
    });
    expect(result.status).toBe('unresolved');
  });

  it('需求由角色与对比偏好决定', () => {
    const standard = resolveDesignContext({ contrast: 'standard' });
    const more = resolveDesignContext({ contrast: 'more' });
    const textStd = resolveContrastRequirement('text', standard);
    const textMore = resolveContrastRequirement('text', more);
    const nonText = resolveContrastRequirement('nonText', standard);
    expect(textStd.status === 'resolved' ? textStd.value : null).toBe(4.5);
    expect(textMore.status === 'resolved' ? textMore.value : null).toBe(7);
    expect(nonText.status === 'resolved' ? nonText.value : null).toBe(3);
  });
});

describe('焦点绘制通道', () => {
  it('2px 环宽 + 2px 偏移 → 4px clip-margin', () => {
    const channel = resolveFocusChannel({ ringWidth: 2, ringOffset: 2 });
    expect(channel.status).toBe('resolved');
    if (channel.status === 'resolved') {
      expect(channel.valuePx).toBe(4);
      expect(channel.clipMarginPx).toBe(4);
      expect(channel.ringWidthPx).toBe(2);
      expect(channel.ringOffsetPx).toBe(2);
    }
  });

  it('接受 token 的 px 字符串且 0 偏移只留环宽', () => {
    const channel = resolveFocusChannel({ ringWidth: '2px', ringOffset: '0px' });
    expect(channel.status).toBe('resolved');
    if (channel.status === 'resolved') {
      expect(channel.clipMarginPx).toBe(2);
    }
  });

  it('非法或缺失输入显式 unresolved', () => {
    expect(resolveFocusChannel({ ringWidth: -2, ringOffset: 2 }).status).toBe('unresolved');
    expect(resolveFocusChannel({ ringWidth: 'auto', ringOffset: 2 }).status).toBe('unresolved');
    expect(resolveFocusChannel({ ringWidth: 2 }).status).toBe('unresolved');
  });
});

describe('P-009 获取指数（只做同界面比较，不伪造毫秒）', () => {
  it('ID = log2(D/W + 1)，距离为 0 时为 0 bits', () => {
    const reachable = resolveAcquisitionIndex({ distancePx: 300, targetWidthPx: 16 });
    expect(reachable.status).toBe('resolved');
    if (reachable.status === 'resolved') {
      expect(reachable.indexBits).toBeCloseTo(Math.log2(300 / 16 + 1), 4);
      expect(reachable.trace.constraints).toEqual(['P-009']);
    }
    const samePlace = resolveAcquisitionIndex({ distancePx: 0, targetWidthPx: 44 });
    expect(samePlace.status === 'resolved' ? samePlace.indexBits : null).toBe(0);
  });

  it('非法尺寸/缺失输入显式 unresolved', () => {
    expect(resolveAcquisitionIndex({ distancePx: -1, targetWidthPx: 44 }).status).toBe('unresolved');
    expect(resolveAcquisitionIndex({ distancePx: 100, targetWidthPx: 0 }).status).toBe('unresolved');
    expect(resolveAcquisitionIndex({}).status).toBe('unresolved');
  });
});
