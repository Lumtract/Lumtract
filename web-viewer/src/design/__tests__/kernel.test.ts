import { describe, it, expect } from 'vitest';
import {
  loadSpec,
  validateSpec,
  validatePrincipleConsumers,
  resolveApplicableConstraints,
  compileSurface,
  buildCoverage,
} from '../kernel/spec.mjs';
import * as solversModule from '../kernel/solvers.mjs';

/**
 * 推导内核 v2 的结构测试：
 * 约束 registry、traits 路由、surface consumer closure、active 原则消费闸门。
 * 这些不是设计判据，而是确认「写了的原则/约束会被推导器消费或显式标 gap」。
 */

describe('约束 registry 与规则一致性', () => {
  it('从原 Markdown 解析出 65 条约束，不另建第二份账本', () => {
    const spec = loadSpec();
    expect(spec.constraints.length).toBe(65);
    expect(spec.constraintById['P-009']).toMatchObject({
      hardness: 'diamond',
      source: 'web-viewer/public/docs/constraints.md',
    });
    expect(spec.constraintById['P-009'].requirement).toContain('就近');
    expect(spec.constraintById['P-009'].requirement).toContain('距离');
  });

  it('traits / solvers / principles 引用完整且 solver 导出真实存在', () => {
    const spec = loadSpec();
    expect(validateSpec(spec, { solversModule })).toEqual([]);
  });

  it('traits 路由到适用约束，未知 trait 显式 unresolved', () => {
    const spec = loadSpec();
    const applicable = resolveApplicableConstraints(['positioned-selection', 'dense-list'], spec.traits);
    expect(applicable.status).toBe('resolved');
    expect(applicable.constraints).toEqual(['P-009', 'P-010', 'P-021']);
    const unknown = resolveApplicableConstraints(['positioned-selection', 'not-a-trait'], spec.traits);
    expect(unknown.status).toBe('unresolved');
    expect(unknown.unknownTraits).toEqual(['not-a-trait']);
  });
});

describe('surface consumer closure', () => {
  const baseSurface = {
    schema: 'lumtract.surface/1',
    id: 'fixture.surface',
    title: 'Fixture',
    version: '1.0.0',
    traits: ['positioned-selection'],
    constraints: {
      'P-009': { consumers: [{ kind: 'solver', ref: 'resolveAcquisitionIndex' }] },
      'P-010': { consumers: [{ kind: 'guide', ref: 'IX-13' }] },
      'P-021': { consumers: [{ kind: 'guide', ref: 'IX-13' }] },
    },
  };

  it('声明了 traits 就必须为全部适用约束提供消费者；缺失 → unresolved', () => {
    const incomplete = {
      ...baseSurface,
      constraints: {
        'P-009': baseSurface.constraints['P-009'],
        'P-010': baseSurface.constraints['P-010'],
      },
    };
    const report = compileSurface(incomplete);
    expect(report.status).toBe('unresolved');
    expect(report.missingConstraints).toEqual(['P-021']);
  });

  it('消费者齐全且引用可定位 → resolved，并带 trait trace', () => {
    const report = compileSurface(baseSurface);
    expect(report.status).toBe('resolved');
    expect(report.applicableConstraints).toEqual(['P-009', 'P-010', 'P-021']);
    expect(report.consumed.map((x: { constraint: string }) => x.constraint)).toEqual(['P-009', 'P-010', 'P-021']);
    expect(report.traitTraces[0]).toMatchObject({ trait: 'positioned-selection' });
  });

  it('test/audit 消费者在 baseDir 下不存在 → unresolved', () => {
    const withMissingTest = {
      ...baseSurface,
      constraints: {
        ...baseSurface.constraints,
        'P-021': { consumers: [{ kind: 'test', ref: 'does/not/exist.test.ts' }] },
      },
    };
    const report = compileSurface(withMissingTest, { baseDir: loadSpec().root });
    expect(report.status).toBe('unresolved');
    expect(report.invalidConsumers.length).toBe(1);
  });

  it('空 traits 与未知 trait 都不能靠“无约束”蒙混过关', () => {
    expect(compileSurface({ ...baseSurface, traits: [] }).status).toBe('unresolved');
    expect(compileSurface({ ...baseSurface, traits: ['ghost'] }).status).toBe('unresolved');
  });
});

describe('原则消费闸门与覆盖账本', () => {
  it('没有 consumers 的原则不能通过消费闸门；T-016 候选带消费者', () => {
    const spec = loadSpec();
    const bare = {
      id: 'T-999',
      consumers: [],
      evidence: { constraints: ['P-009'] },
    };
    expect(validatePrincipleConsumers(bare, spec).length).toBeGreaterThan(0);
    const t016 = spec.principles.find((p: { id: string }) => p.id === 'T-016');
    expect(t016).toBeDefined();
    expect(validatePrincipleConsumers(t016, spec)).toEqual([]);
    const t017 = spec.principles.find((p: { id: string }) => p.id === 'T-017');
    expect(t017).toBeDefined();
    expect(validatePrincipleConsumers(t017, spec)).toEqual([]);
  });

  it('T-018..T-024 新原则均带真实消费者，正文不出现外部品牌/专有名词', () => {
    const spec = loadSpec();
    const banned = /\b(?:Apple|Google|Material|M3|HIG|Human Interface|iOS|macOS|Android|UIKit|SwiftUI|Jetpack|Compose|Dynamic Type|SF Symbols|WCAG|Fitts|Hicks)\b/i;
    for (let n = 18; n <= 24; n++) {
      const id = `T-0${n}`;
      const principle = spec.principles.find((p: { id: string }) => p.id === id);
      expect(principle, `${id} 应存在`).toBeDefined();
      expect(principle.status).toBe('candidate');
      expect(validatePrincipleConsumers(principle, spec), id).toEqual([]);
      for (const field of ['rule', 'trigger', 'counterexample', 'revisit_on']) {
        expect(String(principle[field] ?? ''), `${id}.${field}`).not.toMatch(banned);
      }
    }
  });

  it('覆盖账本自动统计 solver 消费与 gap，不假装全覆盖', () => {
    const coverage = buildCoverage(loadSpec());
    expect(coverage.constraints.total).toBe(65);
    expect(coverage.constraints.solverConsumed).toBe(13);
    expect(coverage.constraints.unconsumed.count).toBe(52);
    expect(coverage.constraints.solverConsumerMap['P-009']).toEqual([
      { kind: 'solver', ref: 'resolveAcquisitionIndex' },
      { kind: 'solver', ref: 'resolveIndexLadder' },
    ]);
    expect(coverage.principles.activeUnclosed).toEqual([]);
  });
});

describe('resolveIndexLadder 索引阶梯求解器', () => {
  it('位置只随序号与固定节距变化，与内容高度无关', () => {
    const r = solversModule.resolveIndexLadder({ count: 5, pitchPx: 32, maxBlockPx: 420, insetPx: 12 });
    expect(r.status).toBe('resolved');
    expect(r.value.heightPx).toBe(184);
    expect(r.value.overflow).toBe(false);
    expect(r.value.markCentersPx).toEqual([28, 60, 92, 124, 156]);
    r.value.markCentersPx.slice(1).forEach((y: number, i: number) => {
      expect(y - r.value.markCentersPx[i]).toBe(32);
    });
  });

  it('超过 maxBlock 时轨道内滚动，节距不压缩、不合并', () => {
    const r = solversModule.resolveIndexLadder({ count: 20, pitchPx: 32, maxBlockPx: 420, insetPx: 12 });
    expect(r.status).toBe('resolved');
    expect(r.value.heightPx).toBe(420);
    expect(r.value.overflow).toBe(true);
    expect(r.value.visibleCount).toBe(12);
    expect(r.value.scrollRangePx).toBe(664 - 420);
    expect(r.value.activeScrollTop(19, 0)).toBeGreaterThan(0);
    expect(r.value.pointerIndexAt(0, 0)).toBe(0);
    expect(r.value.pointerIndexAt(419, 0)).toBe(12);
    expect(r.value.pointerIndexAt(419, r.value.scrollRangePx)).toBe(19);
  });

  it('屏幕边缘节距低于 P-010 的 32px 下限时显式 unresolved', () => {
    const r = solversModule.resolveIndexLadder({ count: 5, pitchPx: 16, maxBlockPx: 420, insetPx: 12 });
    expect(r.status).toBe('unresolved');
    expect(r.missing.join(' ')).toContain('B-touch-target-edge');
  });

  it('连续命中带模式允许视觉节距小于 32px：整条轨道独立承担 44×32 目标', () => {
    const r = solversModule.resolveIndexLadder({
      count: 2, pitchPx: 10, maxBlockPx: 420, insetPx: 6, fadePx: 24,
      continuousTarget: true, targetWidthPx: 44,
    });
    expect(r.status).toBe('resolved');
    expect(r.value.heightPx).toBe(32);
    expect(r.value.overflow).toBe(false);
    expect(r.value.markCentersPx).toEqual([11, 21]);
    expect(r.value.target).toEqual({
      mode: 'continuous', perTurnTarget: false, widthPx: 44, heightPx: 32,
      minWidthPx: 44, minHeightPx: 32,
    });
    expect(r.value.pointerIndexAt(0, 0)).toBe(0);
    expect(r.value.pointerIndexAt(31, 0)).toBe(1);
  });

  it('连续命中带模式仍保持固定视觉节距、有界溢出与序号定位', () => {
    const fit = solversModule.resolveIndexLadder({
      count: 23, pitchPx: 10, maxBlockPx: 420, insetPx: 6, fadePx: 24,
      continuousTarget: true, targetWidthPx: 44,
    });
    expect(fit.status).toBe('resolved');
    expect(fit.value.heightPx).toBe(242);
    expect(fit.value.overflow).toBe(false);
    expect(fit.value.markCentersPx.slice(1).every((y: number, i: number) => y - fit.value.markCentersPx[i] === 10)).toBe(true);

    const overflow = solversModule.resolveIndexLadder({
      count: 41, pitchPx: 10, maxBlockPx: 420, insetPx: 6, fadePx: 24,
      continuousTarget: true, targetWidthPx: 44,
    });
    expect(overflow.status).toBe('resolved');
    expect(overflow.value.heightPx).toBe(420);
    expect(overflow.value.overflow).toBe(true);
    expect(overflow.value.contentHeightPx).toBe(422);
    expect(overflow.value.scrollRangePx).toBe(2);
  });

  it('连续命中带自身不足 44px 宽或 32px 高时显式 unresolved', () => {
    const narrow = solversModule.resolveIndexLadder({
      count: 2, pitchPx: 10, maxBlockPx: 420, insetPx: 6, fadePx: 24,
      continuousTarget: true, targetWidthPx: 32,
    });
    expect(narrow.status).toBe('unresolved');
    expect(narrow.missing.join(' ')).toContain('B-touch-target-min');

    const short = solversModule.resolveIndexLadder({
      count: 2, pitchPx: 5, maxBlockPx: 420, insetPx: 2, fadePx: 24,
      continuousTarget: true, targetWidthPx: 44,
    });
    expect(short.status).toBe('unresolved');
    expect(short.missing.join(' ')).toContain('B-touch-target-edge');
  });
});