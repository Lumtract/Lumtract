import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { auditV04Declaration, findChrome, runProbe as runProbeRaw } from '../kernel/probes.mjs';

const runProbe = runProbeRaw as unknown as (options: Record<string, unknown>) => Promise<any>;

/**
 * V-04 第一条活门的行为测试：
 * 1. 只用声明 token 的菜单/弹层应绿；
 * 2. 注入字面颜色/未批准 token 必须红，且每条违和都有具名改善项；
 * 3. 改善项改完重跑必须转绿；
 * 4. 目标 selector 不存在 → incomplete，不静默 pass。
 */

const CHROME = (() => {
  try { return findChrome(); } catch { return null; }
})();

const SURFACE = {
  schema: 'lumtract.surface/1',
  id: 'probe.v04.fixture',
  version: '1.0.0',
  traits: ['overlay-pane'],
  constraints: {},
  probes: {
    'V-04': {
      tierSource: {
        constraint: 'R-001',
        hardness: 'steel',
        source: 'web-viewer/public/docs/constraints.md#R-001 [PHYS] 钢铁（Alpha 合成；预计算不透明令牌，不在多层叠 Alpha）',
      },
      name: 'menu-surface-token',
      title: '菜单/弹层表面、边框、阴影只引用声明 token',
      targets: ['.menu', '.modal', '.suggestion-menu'],
      allowedTokens: {
        surface: ['--sys-surface', '--sys-elevated'],
        border: ['--sys-line', '--sys-line-strong'],
        shadow: ['--sys-shadow'],
      },
      preferredTokens: {
        surface: '--sys-elevated',
        border: '--sys-line-strong',
        shadow: '--sys-shadow',
      },
    },
  },
};

const ROOT_CSS = `:root {
  --sys-surface: #1F1F1F;
  --sys-elevated: #262626;
  --sys-line: #2E2E2E;
  --sys-line-strong: #3D3D3D;
  --sys-shadow: 0 16px 42px rgba(0, 0, 0, .34);
  --dsh-px-1: 1px;
  --sys-brand: #6C8CFF;
}`;

const GOOD_CSS = `${ROOT_CSS}
.menu, .modal, .suggestion-menu {
  background: var(--sys-elevated);
  border: var(--dsh-px-1) solid var(--sys-line-strong);
  box-shadow: var(--sys-shadow);
}`;

const MUTANT_CSS = `${ROOT_CSS}
.menu {
  background: #123456;
  border: var(--dsh-px-1) solid #abcdef;
  box-shadow: 0 2px 8px rgba(0, 0, 0, .5);
}
.modal {
  background: var(--sys-brand);
  border: var(--dsh-px-1) solid var(--sys-line-strong);
  box-shadow: var(--sys-shadow);
}
.suggestion-menu {
  background: var(--sys-elevated);
  border: var(--dsh-px-1) solid var(--sys-line-strong);
  box-shadow: var(--sys-shadow);
}`;

const FIXED_CSS = `${ROOT_CSS}
.menu {
  background: var(--sys-elevated);
  border: var(--dsh-px-1) solid var(--sys-line-strong);
  box-shadow: var(--sys-shadow);
}
.modal {
  background: var(--sys-elevated);
  border: var(--dsh-px-1) solid var(--sys-line-strong);
  box-shadow: var(--sys-shadow);
}
.suggestion-menu {
  background: var(--sys-elevated);
  border: var(--dsh-px-1) solid var(--sys-line-strong);
  box-shadow: var(--sys-shadow);
}`;

const tmpRoot = mkdtempSync(join(tmpdir(), 'lumtract-probe-test-'));
afterAll(() => rmSync(tmpRoot, { recursive: true, force: true }));

function writeHtml(name: string, css: string): string {
  const file = join(tmpRoot, name);
  writeFileSync(file, `<!doctype html>
<html><head><meta charset="utf-8"><style>${css}</style></head>
<body>
  <div class="menu"></div>
  <div class="modal"></div>
  <div class="suggestion-menu"></div>
</body></html>
`, 'utf8');
  return file;
}

describe('V-04 违和探针（声明来源）', () => {
  it('纯函数：字面颜色与未批准 token 均被识别，声明 token 通过', () => {
    const allowed = {
      surface: ['--sys-surface', '--sys-elevated'],
      border: ['--sys-line', '--sys-line-strong'],
      shadow: ['--sys-shadow'],
    };
    expect(auditV04Declaration({ property: 'background', value: 'var(--sys-elevated)' }, allowed)).toBeNull();
    expect(auditV04Declaration({ property: 'border', value: 'var(--dsh-px-1) solid var(--sys-line-strong)' }, allowed)).toBeNull();
    expect(auditV04Declaration({ property: 'box-shadow', value: 'var(--sys-shadow)' }, allowed)).toBeNull();
    expect(auditV04Declaration({ property: 'background', value: '#123456' }, allowed)?.reason).toBe('literal-color');
    expect(auditV04Declaration({ property: 'background', value: 'var(--sys-brand)' }, allowed)?.reason).toBe('unapproved-token');
    expect(auditV04Declaration({ property: 'box-shadow', value: '0 2px 8px rgba(0,0,0,.5)' }, allowed)?.reason).toBe('literal-color');
  });

  it.skipIf(!CHROME)('声明 token 全闭合的菜单/弹层通过，且 target 3/3 命中', async () => {
    const target = writeHtml('good.html', GOOD_CSS);
    const report = await runProbe({ target, surface: SURFACE, probeId: 'V-04' });
    expect(report.schema).toBe('lumtract.probe-report/1');
    expect(report.tier).toBe('must-pass');
    expect(report.verdict).toBe('pass');
    expect(report.summary.targets).toBe(3);
    expect(report.summary.matchedTargets).toBe(3);
    expect(report.summary.violations).toBe(0);
    expect(report.summary.advisories).toBe(0);
    expect(report.summary.mustPass).toEqual({ checks: 3, passed: 3, failed: 0 });
    expect(report.summary.advisory).toEqual({
      checks: 0,
      findings: 0,
      decisions: { pending: 0, absorbed: 0, declined: 0 },
    });
    expect(report.summary.improvements).toBe(0);
    expect(report.summary.skipped).toBe(0);
    expect(report.violations).toEqual([]);
    expect(report.advisories).toEqual([]);
    expect(report.improvements).toEqual([]);
    expect(report.summary.declarationsChecked).toBeGreaterThanOrEqual(3);
  });

  it.skipIf(!CHROME)('注入字面颜色/未批准 token 必须红，并给具名改善项；改后转绿', async () => {
    const target = writeHtml('mutant.html', MUTANT_CSS);
    const report = await runProbe({ target, surface: SURFACE, probeId: 'V-04' });
    expect(report.tier).toBe('must-pass');
    expect(report.verdict).toBe('must-pass');
    expect(report.summary.violations).toBeGreaterThan(0);
    expect(report.summary.advisories).toBe(0);
    expect(report.summary.mustPass.checks).toBe(3);
    expect(report.summary.mustPass.passed).toBe(1);
    expect(report.summary.mustPass.failed).toBe(2);
    expect(report.summary.mustPass.passed + report.summary.mustPass.failed).toBe(report.summary.mustPass.checks);
    expect(report.summary.improvements).toBe(report.summary.violations);
    expect(report.advisories).toEqual([]);

    const menuBg = report.violations.find((v: any) => v.target === '.menu' && v.property === 'background');
    expect(menuBg).toMatchObject({ reason: 'literal-color', group: 'surface' });
    const menuBorder = report.violations.find((v: any) => v.target === '.menu' && v.property === 'border');
    expect(menuBorder).toMatchObject({ reason: 'literal-color', group: 'border' });
    const menuShadow = report.violations.find((v: any) => v.target === '.menu' && v.property === 'box-shadow');
    expect(menuShadow).toMatchObject({ reason: 'literal-color', group: 'shadow' });
    const modalBg = report.violations.find((v: any) => v.target === '.modal' && v.property === 'background');
    expect(modalBg).toMatchObject({ reason: 'unapproved-token', group: 'surface' });

    for (const violation of report.violations) {
      expect(violation.tier).toBe('must-pass');
    }
    for (const improvement of report.improvements) {
      expect(improvement.id).toMatch(/^IMP-V-04\./);
      expect(improvement.violationId).toMatch(/^V-04\./);
      expect(improvement.tier).toBe('must-pass');
      expect(improvement.title).toContain(improvement.target);
      expect(improvement.change).toBeTruthy();
      expect(improvement.acceptance).toBeTruthy();
      expect(improvement.replacement?.property).toBe(improvement.property);
      expect(improvement.replacement?.value).toContain('var(--');
    }
    const menuBgImprovement = report.improvements.find((i: any) => i.violationId === menuBg.id);
    expect(menuBgImprovement?.replacement).toEqual({ property: 'background', value: 'var(--sys-elevated)' });
    const borderImprovement = report.improvements.find((i: any) => i.violationId === menuBorder.id);
    expect(borderImprovement?.replacement?.value).toContain('var(--sys-line-strong)');
    expect(borderImprovement?.replacement?.value).not.toMatch(/rgba?\(/);

    const fixed = writeHtml('fixed.html', FIXED_CSS);
    const after = await runProbe({ target: fixed, surface: SURFACE, probeId: 'V-04' });
    expect(after.verdict).toBe('pass');
    expect(after.summary.violations).toBe(0);
    expect(after.summary.mustPass).toEqual({ checks: 3, passed: 3, failed: 0 });
    expect(after.summary.improvements).toBe(0);
    expect(after.summary.skipped).toBe(0);
  });

  it.skipIf(!CHROME)('目标 selector 不存在时返回 incomplete，不静默 pass', async () => {
    const target = writeHtml('missing.html', GOOD_CSS);
    const surfaceWithMissing = {
      ...SURFACE,
      probes: {
        ...SURFACE.probes,
        'V-04': { ...SURFACE.probes['V-04'], targets: ['.menu', '.not-in-page'] },
      },
    };
    const report = await runProbe({ target, surface: surfaceWithMissing, probeId: 'V-04' });
    expect(report.verdict).toBe('incomplete');
    expect(report.summary.violations).toBe(0);
    expect(report.summary.skipped).toBeGreaterThan(0);
    expect(report.errors.join('\n')).toContain('target selector matched 0 elements: .not-in-page');
  });

  it('缺探针绑定时返回 incomplete，不靠猜测 selector 开工', async () => {
    const report = await runProbe({
      target: '/does/not/matter.html',
      surface: { ...SURFACE, probes: {} },
      probeId: 'V-04',
    });
    expect(report.verdict).toBe('incomplete');
    expect(report.errors[0]).toContain('probe config missing');
  });
});


const V05_SURFACE = {
  schema: 'lumtract.surface/1',
  id: 'probe.v05.fixture',
  version: '1.0.0',
  traits: ['overlay-pane'],
  constraints: {},
  probes: {
    'V-05': {
      tierSource: {
        tasteCandidate: 'T-005',
        source: 'taste/principles.json#T-005',
      },
      name: 'state-family-shape-consistency',
      title: '同类状态家族的形状通道一致性',
      prepare: [{ click: '#open' }],
      families: [{
        id: 'rows',
        title: '列表行家族',
        selectors: ['.row-good', '.row-hover', '.search-result'],
        states: ['base', 'hover', 'focus-visible', 'selected'],
        shapeChannel: 'border-radius',
        expectedToken: '--radius-md',
      }],
    },
  },
};

function writeV05Fixture(name: string, css: string): string {
  const file = join(tmpRoot, name);
  writeFileSync(file, `<!doctype html>
<html><head><meta charset="utf-8"><style>
:root { --radius-md: 8px; }
${css}
</style></head>
<body>
  <button id="open" type="button">open</button>
  <div class="row-good">good</div>
  <div class="row-hover">hover</div>
  <script>
    document.getElementById('open').addEventListener('click', () => {
      const el = document.createElement('div');
      el.className = 'search-result';
      el.textContent = 'result';
      document.body.appendChild(el);
    });
  </script>
</body></html>
`, 'utf8');
  return file;
}

describe('V-05 状态家族形状通道一致性（状态矩阵）', () => {
  it.skipIf(!CHROME)('真实 Chrome：形状偏离只进可商议建议（不红、不计通过数），按状态矩阵排序；不改目标文件，修正后为通过', async () => {
    const css = `
.row-good, .row-hover { border-radius: var(--radius-md); }
.row-hover:hover { border-radius: 0px; }
.search-result { border-radius: 0px; }`;
    const target = writeV05Fixture('v05-mutant.html', css);
    const before = readFileSync(target, 'utf8');
    const report = await runProbe({ target, surface: V05_SURFACE, probeId: 'V-05' });

    expect(report.tier).toBe('negotiable');
    expect(report.verdict).toBe('negotiable');
    expect(report.summary.families).toBe(1);
    expect(report.summary.targets).toBe(3);
    expect(report.summary.matchedTargets).toBe(3);
    expect(report.summary.stateCells).toBe(12);
    expect(report.summary.mustPass).toEqual({ checks: 0, passed: 0, failed: 0 });
    expect(report.summary.advisory).toEqual({
      checks: 3,
      findings: 2,
      decisions: { pending: 2, absorbed: 0, declined: 0 },
    });
    expect(report.summary.violations).toBe(0);
    expect(report.summary.advisories).toBe(2);
    expect(report.violations).toEqual([]);
    expect(report.advisories).toHaveLength(2);
    expect(report.ranking.map((item: any) => item.target)).toEqual(['.search-result', '.row-hover']);

    const resultAdvisory = report.advisories.find((v: any) => v.target === '.search-result');
    expect(resultAdvisory).toMatchObject({
      rank: 1,
      tier: 'negotiable',
      family: 'rows',
      channel: 'border-radius',
      reason: 'shape-channel-mismatch',
      mismatchedStates: ['base', 'hover', 'focus-visible', 'selected'],
      observed: { base: '0px', hover: '0px', 'focus-visible': '0px', selected: '0px' },
      expected: { base: '8px', hover: '8px', 'focus-visible': '8px', selected: '8px' },
      decision: { owner: 'human', status: 'pending', basis: null, note: null },
    });
    expect(resultAdvisory.stateMatrix.hover.matches).toBe(false);

    const hoverAdvisory = report.advisories.find((v: any) => v.target === '.row-hover');
    expect(hoverAdvisory).toMatchObject({
      rank: 2,
      tier: 'negotiable',
      mismatchedStates: ['hover'],
      observed: { base: '8px', hover: '0px', 'focus-visible': '8px', selected: '8px' },
    });

    const improvement = report.improvements.find((i: any) => i.target === '.search-result');
    expect(improvement).toMatchObject({
      advisoryId: resultAdvisory.id,
      tier: 'negotiable',
      property: 'border-radius',
      replacement: { property: 'border-radius', value: 'var(--radius-md)' },
      currentValue: '0px',
    });
    expect(improvement.change).toContain('只显形+排序');
    expect(improvement.change).toContain('用户裁决');
    expect(improvement.change).not.toContain('apply');
    expect(readFileSync(target, 'utf8')).toBe(before);

    const fixedCss = `
.row-good, .row-hover, .search-result { border-radius: var(--radius-md); }
.row-hover:hover { border-radius: var(--radius-md); }`;
    const fixed = writeV05Fixture('v05-fixed.html', fixedCss);
    const after = await runProbe({ target: fixed, surface: V05_SURFACE, probeId: 'V-05' });
    expect(after.tier).toBe('negotiable');
    expect(after.verdict).toBe('pass');
    expect(after.summary.stateCells).toBe(12);
    expect(after.summary.violations).toBe(0);
    expect(after.summary.advisories).toBe(0);
    expect(after.summary.mustPass).toEqual({ checks: 0, passed: 0, failed: 0 });
    expect(after.summary.advisory.findings).toBe(0);
    expect(after.violations).toEqual([]);
    expect(after.advisories).toEqual([]);
    expect(after.improvements).toEqual([]);
    expect(after.ranking).toEqual([]);
  });

  it.skipIf(!CHROME)('prepare 点击目标不存在时返回 incomplete，不静默 pass', async () => {
    const target = writeV05Fixture('v05-missing-prepare.html', '.row-good, .row-hover, .search-result { border-radius: var(--radius-md); }');
    const surface = {
      ...V05_SURFACE,
      probes: {
        'V-05': { ...V05_SURFACE.probes['V-05'], prepare: [{ click: '#no-such-open' }] },
      },
    };
    const report = await runProbe({ target, surface, probeId: 'V-05' });
    expect(report.verdict).toBe('incomplete');
    expect(report.errors.join('\n')).toContain('prepare selector not found: #no-such-open');
  });

  it('V-05 配置缺 expectedToken 时返回 incomplete，不猜形状基线', async () => {
    const surface = {
      ...V05_SURFACE,
      probes: {
        'V-05': {
          ...V05_SURFACE.probes['V-05'],
          families: [{ ...V05_SURFACE.probes['V-05'].families[0], expectedToken: '' }],
        },
      },
    };
    const report = await runProbe({ target: '/does/not/matter.html', surface, probeId: 'V-05' });
    expect(report.verdict).toBe('incomplete');
    expect(report.errors.join('\n')).toContain('expectedToken');
  });
});

describe('D2–D5 · 分档、裁决字段与措辞无关', () => {
  const V05_MUTANT_CSS = `
.row-good, .row-hover { border-radius: var(--radius-md); }
.row-hover:hover { border-radius: 0px; }
.search-result { border-radius: 0px; }`;

  it.skipIf(!CHROME)('D2 · 直角只 advisory：V-05 产出可商议建议，不进入 must-pass / violations', async () => {
    const target = writeV05Fixture('d2-square.html', V05_MUTANT_CSS);
    const report = await runProbe({ target, surface: V05_SURFACE, probeId: 'V-05' });
    expect(report.tier).toBe('negotiable');
    expect(report.verdict).toBe('negotiable');
    expect(report.violations).toEqual([]);
    expect(report.advisories.length).toBeGreaterThan(0);
    expect(report.summary.mustPass).toEqual({ checks: 0, passed: 0, failed: 0 });
    expect(report.summary.advisory.findings).toBe(report.advisories.length);
    expect(report.advisories.every((a: any) => a.tier === 'negotiable')).toBe(true);
  });

  it('D3 · 把提示升钻石必红：V-05 自称 must-pass/diamond 时拒绝，不产生绿灯', async () => {
    for (const claim of [
      { tier: 'must-pass' },
      { tier: 'diamond' },
      { hardness: 'diamond' },
    ]) {
      const surface = {
        ...V05_SURFACE,
        probes: {
          'V-05': { ...V05_SURFACE.probes['V-05'], ...claim },
        },
      };
      const report = await runProbe({ target: '/does/not/matter.html', surface, probeId: 'V-05' });
      expect(report.verdict).toBe('incomplete');
      expect(report.verdict).not.toBe('pass');
      expect(report.errors.join('\n')).toContain('tier claim rejected');
    }
  });

  it.skipIf(!CHROME)('用户裁决落字段：V-05 的 absorbed/declined 只能由人类字段记录，不改变建议存在', async () => {
    const target = writeV05Fixture('decision.html', V05_MUTANT_CSS);
    const first = await runProbe({ target, surface: V05_SURFACE, probeId: 'V-05' });
    const id = first.advisories[0].id;
    const surface = {
      ...V05_SURFACE,
      probes: {
        'V-05': {
          ...V05_SURFACE.probes['V-05'],
          decisions: { [id]: { status: 'absorbed', basis: 'intent', decidedBy: 'human-reviewer', decidedAt: '2026-12-24T00:00:00Z', note: 'align to family' } },
        },
      },
    };
    const report = await runProbe({ target, surface, probeId: 'V-05' });
    expect(report.verdict).toBe('negotiable');
    expect(report.advisories[0].decision).toEqual({
      owner: 'human',
      status: 'absorbed',
      basis: 'intent',
      note: 'align to family',
      decidedBy: 'human-reviewer',
      decidedAt: '2026-12-24T00:00:00Z',
    });
    expect(report.summary.advisory.decisions.absorbed).toBe(1);
    expect(report.summary.advisory.findings).toBe(first.advisories.length);
  });

  it.skipIf(!CHROME)('已吸收并修掉：V-05 转 pass，历史裁决保留在 resolvedDecisions；悬空 pending 与非法 id 仍 incomplete', async () => {
    const target = writeV05Fixture('decision-before-fix.html', V05_MUTANT_CSS);
    const first = await runProbe({ target, surface: V05_SURFACE, probeId: 'V-05' });
    const id = first.advisories.find((advisory: any) => advisory.target === '.search-result').id;
    const decision = { status: 'absorbed', basis: 'intent', decidedBy: 'human-reviewer', decidedAt: '2026-12-24T00:00:00Z', note: 'align to family' };
    const absorbedSurface = {
      ...V05_SURFACE,
      probes: {
        'V-05': {
          ...V05_SURFACE.probes['V-05'],
          decisions: { [id]: decision },
        },
      },
    };

    const fixedTarget = writeV05Fixture('decision-after-fix.html', `
.row-good, .row-hover, .search-result { border-radius: var(--radius-md); }
.row-hover:hover { border-radius: var(--radius-md); }`);
    const fixedReport = await runProbe({ target: fixedTarget, surface: absorbedSurface, probeId: 'V-05' });
    expect(fixedReport.verdict).toBe('pass');
    expect(fixedReport.advisories).toEqual([]);
    expect(fixedReport.summary.advisory.findings).toBe(0);
    expect(fixedReport.resolvedDecisions).toEqual([{
      id,
      owner: 'human',
      status: 'absorbed',
      basis: 'intent',
      note: 'align to family',
      decidedBy: 'human-reviewer',
      decidedAt: '2026-12-24T00:00:00Z',
    }]);

    const pendingSurface = {
      ...absorbedSurface,
      probes: {
        'V-05': {
          ...V05_SURFACE.probes['V-05'],
          decisions: { [id]: { status: 'pending', basis: 'intent' } },
        },
      },
    };
    const pendingReport = await runProbe({ target: fixedTarget, surface: pendingSurface, probeId: 'V-05' });
    expect(pendingReport.verdict).toBe('incomplete');
    expect(pendingReport.errors.join('\n')).toContain('stale pending advisory decision id');

    const malformedSurface = {
      ...V05_SURFACE,
      probes: {
        'V-05': {
          ...V05_SURFACE.probes['V-05'],
          decisions: { 'V-05.not-an-id': decision },
        },
      },
    };
    const malformedReport = await runProbe({ target: fixedTarget, surface: malformedSurface, probeId: 'V-05' });
    expect(malformedReport.verdict).toBe('incomplete');
    expect(malformedReport.errors.join('\n')).toContain('unknown advisory decision id');
  });

  it('D4 · 意图覆盖钻石必红：V-04 不接受任何裁决覆盖字段', async () => {
    const surface = {
      ...SURFACE,
      probes: {
        'V-04': {
          ...SURFACE.probes['V-04'],
          decisions: { 'V-04.any': { status: 'declined', basis: 'intent' } },
        },
      },
    };
    const report = await runProbe({ target: '/does/not/matter.html', surface, probeId: 'V-04' });
    expect(report.verdict).toBe('incomplete');
    expect(report.verdict).not.toBe('pass');
    expect(report.errors.join('\n')).toContain('decision override rejected');
  });

  it.skipIf(!CHROME)('D5 · 措辞改写不误红：改标题/描述为钻石措辞，V-05 仍是 negotiable；改 V-04 文案仍按 must-pass 判', async () => {
    const target = writeV05Fixture('d5-word.html', V05_MUTANT_CSS);
    const reworded = {
      ...V05_SURFACE,
      probes: {
        'V-05': {
          ...V05_SURFACE.probes['V-05'],
          name: '必须过钻石遮挡硬门',
          title: '强制必须过：把直角升为钻石',
        },
      },
    };
    const advisoryReport = await runProbe({ target, surface: reworded, probeId: 'V-05' });
    expect(advisoryReport.tier).toBe('negotiable');
    expect(advisoryReport.verdict).toBe('negotiable');
    expect(advisoryReport.violations).toEqual([]);
    expect(advisoryReport.advisories.length).toBeGreaterThan(0);

    const v04Target = writeHtml('d5-v04.html', MUTANT_CSS);
    const v04Surface = {
      ...SURFACE,
      probes: {
        'V-04': {
          ...SURFACE.probes['V-04'],
          name: '普通装饰建议',
          title: '可商议：随便看看',
        },
      },
    };
    const v04Report = await runProbe({ target: v04Target, surface: v04Surface, probeId: 'V-04' });
    expect(v04Report.tier).toBe('must-pass');
    expect(v04Report.verdict).toBe('must-pass');
    expect(v04Report.summary.mustPass.failed).toBeGreaterThan(0);
  });
});

describe('T1–T2 · 档位必须有来源，不得手填无锚', () => {
  it('T1 · must-pass 缺 tierSource / 约束 ID / 硬度 / 来源指针 ⇒ incomplete 具名红，不产生绿灯', async () => {
    const base = SURFACE.probes['V-04'];
    const source = base.tierSource;
    const cases = [
      ['missing tierSource', undefined, /tier source missing/],
      ['missing constraint ID', { ...source, constraint: '' }, /constraint \(constraint ID\) is required/],
      ['missing hardness', { ...source, hardness: '' }, /hardness is required/],
      ['missing source pointer', { ...source, source: '' }, /source \(source pointer\) is required/],
    ];
    for (const [label, tierSource, pattern] of cases) {
      const probe = { ...base } as Record<string, unknown>;
      if (tierSource === undefined) delete probe.tierSource;
      else probe.tierSource = tierSource;
      const report = await runProbe({
        target: '/does/not/matter.html',
        surface: { ...SURFACE, probes: { 'V-04': probe } },
        probeId: 'V-04',
      });
      expect(report.verdict, label).toBe('incomplete');
      expect(report.verdict, label).not.toBe('pass');
      expect(report.errors.join('\n'), label).toMatch(pattern as RegExp);
    }
  });

  it('T1b · ADR-0003/0004 硬度-来源一致性：advisory 缺源、钻石配非派生源、钢铁配非钢铁源、clay 冒充必须过均具名 incomplete', async () => {
    const badCases: Array<[string, Record<string, unknown>, RegExp]> = [
      ['diamond with root [PHYS] source', { constraint: 'P-001', hardness: 'diamond', source: '[PHYS] 钻石（韦伯定律）' }, /diamond requires a pointer containing \[派生自\] or \[新原语: 认知架构\]/],
      ['diamond with empirical new primitive', { constraint: 'N-021', hardness: 'diamond', source: '[新原语: 实证发现] 一次实验' }, /实证发现.*cannot support diamond/],
      ['steel with non-steel source', { constraint: 'D-001', hardness: 'steel', source: '[ENG] 陶土' }, /steel requires a steel source pointer/],
      ['unknown constraint', { constraint: 'P-999', hardness: 'diamond', source: '[派生自 P-999]' }, /tier source constraint not found/],
      ['clay hardness on must-pass', { constraint: 'L-001', hardness: 'clay', source: '[ENG] 陶土' }, /clay cannot back must-pass/],
    ];
    for (const [label, tierSource, pattern] of badCases) {
      const report = await runProbe({
        target: '/does/not/matter.html',
        surface: {
          ...SURFACE,
          probes: { 'V-04': { ...SURFACE.probes['V-04'], tierSource } },
        },
        probeId: 'V-04',
      });
      expect(report.verdict, label).toBe('incomplete');
      expect(report.errors.join('\n'), label).toMatch(pattern);
    }
  });

  it('T2 · negotiable 无陶土/品味候选指向 ⇒ incomplete 具名红；非陶土约束、未知品味候选同样拒绝', async () => {
    const base = V05_SURFACE.probes['V-05'];
    const cases: Array<[string, unknown, RegExp]> = [
      ['no pointer', { source: 'anything' }, /must point to a clay constraint or taste candidate/],
      ['missing tierSource', undefined, /tier source missing/],
      ['diamond constraint', { constraint: 'P-001' }, /must point to clay constraint or taste candidate/],
      ['unknown taste candidate', { tasteCandidate: 'T-999' }, /taste candidate not found/],
    ];
    for (const [label, tierSource, pattern] of cases) {
      const probe = { ...base } as Record<string, unknown>;
      if (tierSource === undefined) delete probe.tierSource;
      else probe.tierSource = tierSource;
      const report = await runProbe({
        target: '/does/not/matter.html',
        surface: { ...V05_SURFACE, probes: { 'V-05': probe } },
        probeId: 'V-05',
      });
      expect(report.verdict, label).toBe('incomplete');
      expect(report.verdict, label).not.toBe('pass');
      expect(report.errors.join('\n'), label).toMatch(pattern);
    }
  });

  it.skipIf(!CHROME)('T6 · 补完后报告两次逐字节一致，tierSource 在报告中可见', async () => {
    const target = writeHtml('t6.html', GOOD_CSS);
    const first = await runProbe({ target, surface: SURFACE, probeId: 'V-04' });
    const second = await runProbe({ target, surface: SURFACE, probeId: 'V-04' });
    expect(first.verdict).toBe('pass');
    expect(first.tierSource).toEqual(SURFACE.probes['V-04'].tierSource);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it('P1 · absorbed/declined 缺裁决来源记录 ⇒ incomplete 具名红，探针源码不代写 decision.status', async () => {
    const source = readFileSync(new URL('../kernel/probes.mjs', import.meta.url), 'utf8');
    expect(source).not.toContain("status: 'absorbed'");
    expect(source).not.toContain('status: "absorbed"');
    expect(source).not.toContain("status: 'declined'");
    expect(source).not.toContain('status: "declined"');

    const base = V05_SURFACE.probes['V-05'];
    const id = 'V-05.abcdef12';
    const cases: Array<[string, Record<string, unknown>, RegExp]> = [
      ['missing decidedBy', { status: 'absorbed', basis: 'intent', decidedAt: '2026-12-24' }, /decidedBy \(who\) is required/],
      ['missing decidedAt', { status: 'declined', basis: 'taste', decidedBy: 'human' }, /decidedAt \(when, ISO date\/time\) is required/],
      ['invalid decidedAt', { status: 'absorbed', basis: 'intent', decidedBy: 'human', decidedAt: 'not-a-date' }, /decidedAt \(when, ISO date\/time\) is required/],
      ['missing basis', { status: 'absorbed', decidedBy: 'human', decidedAt: '2026-12-24T00:00:00Z' }, /\.basis is required/],
    ];
    for (const [label, raw, pattern] of cases) {
      const report = await runProbe({
        target: '/does/not/matter.html',
        surface: {
          ...V05_SURFACE,
          probes: {
            'V-05': { ...base, decisions: { [id]: raw } },
          },
        },
        probeId: 'V-05',
      });
      expect(report.verdict, label).toBe('incomplete');
      expect(report.verdict, label).not.toBe('pass');
      expect(report.errors.join('\n'), label).toMatch(pattern);
    }
  });
});
