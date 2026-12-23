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
    expect(report.verdict).toBe('pass');
    expect(report.summary.targets).toBe(3);
    expect(report.summary.matchedTargets).toBe(3);
    expect(report.summary.violations).toBe(0);
    expect(report.summary.improvements).toBe(0);
    expect(report.summary.skipped).toBe(0);
    expect(report.violations).toEqual([]);
    expect(report.improvements).toEqual([]);
    expect(report.summary.declarationsChecked).toBeGreaterThanOrEqual(3);
  });

  it.skipIf(!CHROME)('注入字面颜色/未批准 token 必须红，并给具名改善项；改后转绿', async () => {
    const target = writeHtml('mutant.html', MUTANT_CSS);
    const report = await runProbe({ target, surface: SURFACE, probeId: 'V-04' });
    expect(report.verdict).toBe('violations');
    expect(report.summary.violations).toBeGreaterThan(0);
    expect(report.summary.improvements).toBe(report.summary.violations);

    const menuBg = report.violations.find((v: any) => v.target === '.menu' && v.property === 'background');
    expect(menuBg).toMatchObject({ reason: 'literal-color', group: 'surface' });
    const menuBorder = report.violations.find((v: any) => v.target === '.menu' && v.property === 'border');
    expect(menuBorder).toMatchObject({ reason: 'literal-color', group: 'border' });
    const menuShadow = report.violations.find((v: any) => v.target === '.menu' && v.property === 'box-shadow');
    expect(menuShadow).toMatchObject({ reason: 'literal-color', group: 'shadow' });
    const modalBg = report.violations.find((v: any) => v.target === '.modal' && v.property === 'background');
    expect(modalBg).toMatchObject({ reason: 'unapproved-token', group: 'surface' });

    for (const improvement of report.improvements) {
      expect(improvement.id).toMatch(/^IMP-V-04\./);
      expect(improvement.violationId).toMatch(/^V-04\./);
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
  it.skipIf(!CHROME)('真实 Chrome：hover 状态破坏形状必须红，并按状态矩阵排序；不改目标文件，修正后转绿', async () => {
    const css = `
.row-good, .row-hover { border-radius: var(--radius-md); }
.row-hover:hover { border-radius: 0px; }
.search-result { border-radius: 0px; }`;
    const target = writeV05Fixture('v05-mutant.html', css);
    const before = readFileSync(target, 'utf8');
    const report = await runProbe({ target, surface: V05_SURFACE, probeId: 'V-05' });

    expect(report.verdict).toBe('violations');
    expect(report.summary.families).toBe(1);
    expect(report.summary.targets).toBe(3);
    expect(report.summary.matchedTargets).toBe(3);
    expect(report.summary.stateCells).toBe(12);
    expect(report.violations).toHaveLength(2);
    expect(report.ranking.map((item: any) => item.target)).toEqual(['.search-result', '.row-hover']);

    const resultViolation = report.violations.find((v: any) => v.target === '.search-result');
    expect(resultViolation).toMatchObject({
      rank: 1,
      family: 'rows',
      channel: 'border-radius',
      reason: 'shape-channel-mismatch',
      mismatchedStates: ['base', 'hover', 'focus-visible', 'selected'],
      observed: { base: '0px', hover: '0px', 'focus-visible': '0px', selected: '0px' },
      expected: { base: '8px', hover: '8px', 'focus-visible': '8px', selected: '8px' },
    });
    expect(resultViolation.stateMatrix.hover.matches).toBe(false);

    const hoverViolation = report.violations.find((v: any) => v.target === '.row-hover');
    expect(hoverViolation).toMatchObject({
      rank: 2,
      mismatchedStates: ['hover'],
      observed: { base: '8px', hover: '0px', 'focus-visible': '8px', selected: '8px' },
    });

    const improvement = report.improvements.find((i: any) => i.target === '.search-result');
    expect(improvement).toMatchObject({
      violationId: resultViolation.id,
      property: 'border-radius',
      replacement: { property: 'border-radius', value: 'var(--radius-md)' },
      currentValue: '0px',
    });
    expect(improvement.change).toContain('只显形+排序');
    expect(improvement.change).not.toContain('apply');
    expect(readFileSync(target, 'utf8')).toBe(before);

    const fixedCss = `
.row-good, .row-hover, .search-result { border-radius: var(--radius-md); }
.row-hover:hover { border-radius: var(--radius-md); }`;
    const fixed = writeV05Fixture('v05-fixed.html', fixedCss);
    const after = await runProbe({ target: fixed, surface: V05_SURFACE, probeId: 'V-05' });
    expect(after.verdict).toBe('pass');
    expect(after.summary.stateCells).toBe(12);
    expect(after.summary.violations).toBe(0);
    expect(after.violations).toEqual([]);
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
