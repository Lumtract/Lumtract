/**
 * Lumtract · 目标探针（真实 Chrome）
 *
 * 活门：
 * - V-04「菜单/弹层硬改底色」：必须过档（must-pass）。读取目标页面里显式声明的
 *   菜单/弹层容器，检查 CSS 声明中 background / border* / box-shadow 是否只引用
 *   声明 token；未过时报告 verdict=must-pass，不接受意图/品味裁决覆盖。
 * - V-05「同类状态家族的形状通道一致性」：可商议档（negotiable）。读目标页
 *   selectors 的 base / hover / focus-visible / selected 状态矩阵，检查
 *   border-radius 是否等于家族声明 token；只显形+排序，输出独立 advisories
 *   与 decision 字段，不计入必须过通过数，不改目标文件。
 *
 * 边界：
 * - 不是新审计层；复用 kernel 的 active surface 声明与目标浏览器能力。
 * - 档位固定、按结构判定：不能把可商议提示自称 must-pass/diamond；措辞不改判。
 * - 档位必须有 tierSource 来源（ADR-0003/0004 硬度-来源一致）：must-pass 须有约束 ID +
 *   硬度 + 来源指针（V-04 = R-001 steel）；negotiable 须指向陶土约束或品味候选
 *   （V-05 = T-005）；缺源/不一致具名 incomplete。
 * - 缺 Chrome、缺探针绑定、目标 selector 不存在时 → incomplete，不冒充 pass。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { KERNEL_VERSION, loadSpec } from './spec.mjs';

export const PROBE_REPORT_SCHEMA = 'lumtract.probe-report/1';
export const SUPPORTED_PROBES = ['V-04', 'V-05'];
export const PROBE_TIERS = Object.freeze({
  'V-04': 'must-pass',
  'V-05': 'negotiable',
});
const TIER_ALIASES = Object.freeze({
  diamond: 'must-pass',
  'must-pass': 'must-pass',
  advisory: 'negotiable',
  negotiable: 'negotiable',
});
let tierSpecCache = null;
const getTierSpec = () => {
  if (!tierSpecCache) tierSpecCache = loadSpec();
  return tierSpecCache;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

const NAMED_COLORS = [
  'black', 'white', 'red', 'green', 'blue', 'yellow', 'orange', 'purple', 'pink',
  'brown', 'gray', 'grey', 'cyan', 'magenta', 'silver', 'maroon', 'navy', 'olive',
  'teal', 'aqua', 'fuchsia', 'lime', 'beige', 'gold', 'coral', 'indigo', 'violet',
];
const COLOR_TOKEN_SOURCE = `#[0-9a-f]{3,8}\\b|\\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\\([^()]*\\)|\\b(?:${NAMED_COLORS.join('|')})\\b`;
const LITERAL_COLOR_RE = new RegExp(COLOR_TOKEN_SOURCE, 'i');
const LITERAL_COLOR_TOKEN_RE = new RegExp(COLOR_TOKEN_SOURCE, 'gi');
const CURRENT_COLOR_RE = /\bcurrentcolor\b/i;
const TRANSPARENT_RE = /\btransparent\b/i;
const ALLOWED_BORDER_PROP_RE = /^border(?:-(?:top|right|bottom|left|block|inline))?(?:-color)?$/;
const AUX_VAR_RE = /^--(?:dsh-px-|sp-|space-|radius-|border-width-)/;

function fail(message) {
  throw new Error(message);
}

export function findChrome() {
  const candidates = [
    process.env.CHROME_BIN,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  const hit = candidates.find((candidate) => fs.existsSync(candidate));
  if (!hit) fail('Chrome/Chromium not found; set CHROME_BIN');
  return hit;
}

class CDP {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data));
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message || JSON.stringify(message.error)));
        else resolve(message.result);
      } else if (message.method) {
        for (const listener of this.listeners.get(message.method) || []) listener(message.params);
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method, listener) {
    const listeners = this.listeners.get(method) || [];
    listeners.push(listener);
    this.listeners.set(method, listeners);
  }

  close() {
    try { this.ws.close(); } catch { /* noop */ }
  }
}

async function launchPage(url, { width = 1440, height = 900 } = {}) {
  const chrome = findChrome();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'lumtract-probe-'));
  const proc = spawn(chrome, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    '--no-default-browser-check', '--disable-background-networking',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`, 'about:blank',
  ], { stdio: 'ignore' });

  let port = null;
  for (let i = 0; i < 100; i++) {
    const portFile = path.join(profile, 'DevToolsActivePort');
    if (fs.existsSync(portFile)) {
      port = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]);
      if (port) break;
    }
    await sleep(50);
  }
  if (!port) {
    try { proc.kill('SIGKILL'); } catch { /* noop */ }
    fail('Chrome DevTools port not ready');
  }

  let target = null;
  for (let i = 0; i < 60; i++) {
    const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((res) => res.json()).catch(() => []);
    target = list.find((item) => item.type === 'page');
    if (target) break;
    await sleep(50);
  }
  if (!target) {
    try { proc.kill('SIGKILL'); } catch { /* noop */ }
    fail('Chrome page target not ready');
  }

  const cdp = new CDP(target.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  const errors = [];
  cdp.on('Runtime.exceptionThrown', (payload) => {
    errors.push(payload.exceptionDetails?.exception?.description || payload.exceptionDetails?.text || 'exception');
  });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width <= 500 });
  await cdp.send('Page.navigate', { url });

  let ready = false;
  for (let i = 0; i < 150; i++) {
    const result = await cdp.send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }).catch(() => null);
    if (result?.result?.value === 'complete') { ready = true; break; }
    await sleep(50);
  }
  if (!ready) {
    cdp.close();
    try { proc.kill('SIGKILL'); } catch { /* noop */ }
    fail('Page did not load');
  }

  return {
    errors,
    async evaluate(expression) {
      const result = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) {
        fail(result.exceptionDetails.exception?.description || result.exceptionDetails.text || 'evaluate failed');
      }
      return result.result.value;
    },
    send(method, params = {}) {
      return cdp.send(method, params);
    },
    async close() {
      cdp.close();
      try { proc.kill('SIGKILL'); } catch { /* noop */ }
      await sleep(60);
      try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* noop */ }
    },
  };
}

/**
 * 浏览器侧提取：读取所有样式规则，针对绑定 selector 的匹配元素，
 * 收集命中的 CSS 声明与 computed style。只在页面里运行，不依赖外部库。
 */
function extractStylesInPage(payload) {
  const { targets, tokenNames } = payload;
  const rules = [];
  const sheetErrors = [];

  // 使用 style.cssText 解析原始声明：CSSOM 对含 var() 的 shorthand 会枚举出空
  // longhand（如 background-color: ''），直接遍历 style 会漏掉真正的 shorthand。
  function parseDeclarations(cssText) {
    const declarations = [];
    let start = 0;
    let depth = 0;
    const push = (segment) => {
      const colon = segment.indexOf(':');
      if (colon < 0) return;
      const property = segment.slice(0, colon).trim().toLowerCase();
      let value = segment.slice(colon + 1).trim();
      if (!property || !value) return;
      const importantMatch = value.match(/!important\s*$/i);
      const important = Boolean(importantMatch);
      if (importantMatch) value = value.slice(0, importantMatch.index).trim();
      if (!value) return;
      declarations.push({ property, value, important });
    };
    for (let i = 0; i <= cssText.length; i++) {
      const ch = cssText[i];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if ((ch === ';' && depth === 0) || i === cssText.length) {
        push(cssText.slice(start, i));
        start = i + 1;
      }
    }
    return declarations;
  }

  function walk(sheetRules, source) {
    for (let i = 0; i < sheetRules.length; i++) {
      const rule = sheetRules[i];
      if (rule.selectorText && rule.style) {
        const declarations = parseDeclarations(rule.style.cssText || '');
        rules.push({ selector: rule.selectorText, source, declarations });
        continue;
      }
      if (rule.cssRules && rule.cssRules.length) {
        if (rule.media && rule.conditionText && !window.matchMedia(rule.conditionText).matches) continue;
        if (rule.constructor && rule.constructor.name === 'CSSSupportsRule' && rule.conditionText && !CSS.supports(rule.conditionText)) continue;
        walk(rule.cssRules, source);
      }
    }
  }

  for (let i = 0; i < document.styleSheets.length; i++) {
    const sheet = document.styleSheets[i];
    const source = sheet.href ? sheet.href : `style[${i}]`;
    try {
      walk(sheet.cssRules, source);
    } catch (error) {
      sheetErrors.push(`${source}: ${String(error && error.message || error)}`);
    }
  }

  const result = [];
  const missingSelectors = [];
  for (const selector of targets) {
    let elements = [];
    try {
      elements = Array.from(document.querySelectorAll(selector));
    } catch (error) {
      missingSelectors.push({ selector, reason: String(error && error.message || error) });
      continue;
    }
    if (elements.length === 0) {
      missingSelectors.push({ selector, reason: 'matched 0 elements' });
      continue;
    }
    const declarationMap = new Map();
    const computedSamples = [];
    for (const element of elements) {
      const computedStyle = window.getComputedStyle(element);
      const tokenValues = {};
      for (const token of tokenNames) tokenValues[token] = computedStyle.getPropertyValue(token).trim();
      const className = element.className && typeof element.className === 'string'
        ? '.' + element.className.trim().split(/\s+/).join('.')
        : '';
      computedSamples.push({
        path: (element.id ? `#${element.id}` : `${element.tagName.toLowerCase()}${className}`) || element.tagName.toLowerCase(),
        computed: {
          backgroundColor: computedStyle.backgroundColor,
          borderTopColor: computedStyle.borderTopColor,
          borderTopWidth: computedStyle.borderTopWidth,
          borderTopStyle: computedStyle.borderTopStyle,
          borderRightColor: computedStyle.borderRightColor,
          borderBottomColor: computedStyle.borderBottomColor,
          borderLeftColor: computedStyle.borderLeftColor,
          boxShadow: computedStyle.boxShadow,
          tokens: tokenValues,
        },
      });

      for (const rule of rules) {
        let matched = false;
        try { matched = element.matches(rule.selector); } catch { matched = false; }
        if (!matched) continue;
        for (const declaration of rule.declarations) {
          const key = `${rule.selector}|${declaration.property}|${declaration.value}|${declaration.important ? '!' : ''}`;
          if (!declarationMap.has(key)) {
            declarationMap.set(key, {
              ruleSelector: rule.selector,
              source: rule.source,
              property: declaration.property,
              value: declaration.value,
              important: declaration.important,
              elementCount: 0,
            });
          }
          declarationMap.get(key).elementCount += 1;
        }
      }

      for (const declaration of parseDeclarations(element.style.cssText || '')) {
        const key = `<inline>|${declaration.property}|${declaration.value}|${declaration.important ? '!' : ''}`;
        if (!declarationMap.has(key)) {
          declarationMap.set(key, {
            ruleSelector: '<inline style>',
            source: 'inline',
            property: declaration.property,
            value: declaration.value,
            important: declaration.important,
            elementCount: 0,
          });
        }
        declarationMap.get(key).elementCount += 1;
      }
    }

    result.push({
      selector,
      matched: elements.length,
      declarations: Array.from(declarationMap.values()),
      computedSamples: computedSamples.slice(0, 3),
    });
  }

  return { targets: result, missingSelectors, rulesScanned: rules.length, sheetErrors };
}

function extractVars(value) {
  return [...String(value).matchAll(/var\(\s*(--[A-Za-z0-9_-]+)/g)].map((match) => match[1]);
}

function groupOf(property) {
  const prop = property.trim().toLowerCase();
  if (prop === 'background' || prop === 'background-color') return 'surface';
  if (prop === 'box-shadow') return 'shadow';
  if (ALLOWED_BORDER_PROP_RE.test(prop)) return 'border';
  return null;
}

/**
 * 单条声明的 V-04 判据。返回 null 表示该声明符合声明 token 来源；
 * 否则返回违和原因。纯函数，方便单测与后续探针复用。
 */
export function auditV04Declaration(declaration, allowedTokens = {}) {
  const property = String(declaration?.property || '').trim().toLowerCase();
  const value = String(declaration?.value || '').trim();
  const group = groupOf(property);
  if (!group) return null;

  const allowed = new Set(allowedTokens[group] || []);
  const vars = extractVars(value);
  const lower = value.toLowerCase();
  const keywordNone = group === 'shadow' || group === 'border' ? (lower === 'none' || /^0(?:px)?$/.test(lower)) : false;
  if (keywordNone) return null;

  const literal = LITERAL_COLOR_RE.exec(value);
  if (literal) {
    return { group, reason: 'literal-color', match: literal[0], vars, allowed: [...allowed] };
  }
  const keyword = CURRENT_COLOR_RE.exec(value) || TRANSPARENT_RE.exec(value);
  if (keyword) {
    return { group, reason: 'unapproved-keyword', match: keyword[0], vars, allowed: [...allowed] };
  }

  if (group === 'surface' || group === 'shadow') {
    if (vars.length === 0) return { group, reason: 'non-token-value', vars, allowed: [...allowed] };
    const unapproved = vars.filter((name) => !allowed.has(name));
    if (unapproved.length > 0) return { group, reason: 'unapproved-token', vars: unapproved, allowed: [...allowed] };
    return null;
  }

  // border 家族只约束颜色来源；宽度/圆角等辅助 token 允许出现。
  if (property.endsWith('-color')) {
    if (vars.length === 0) return { group, reason: 'non-token-value', vars, allowed: [...allowed] };
    const unapproved = vars.filter((name) => !allowed.has(name));
    if (unapproved.length > 0) return { group, reason: 'unapproved-token', vars: unapproved, allowed: [...allowed] };
    return null;
  }
  if (!vars.some((name) => allowed.has(name))) {
    return { group, reason: vars.length > 0 ? 'unapproved-token' : 'non-token-value', vars, allowed: [...allowed] };
  }
  const unapprovedAux = vars.filter((name) => !allowed.has(name) && !AUX_VAR_RE.test(name));
  if (unapprovedAux.length > 0) {
    return { group, reason: 'unapproved-token', vars: unapprovedAux, allowed: [...allowed] };
  }
  return null;
}

function replaceColorValue(value, token) {
  const replacement = `var(${token})`;
  const replaced = value.replace(new RegExp(LITERAL_COLOR_TOKEN_RE.source, 'gi'), replacement);
  if (replaced !== value) return replaced;
  if (CURRENT_COLOR_RE.test(value)) return value.replace(CURRENT_COLOR_RE, replacement);
  if (TRANSPARENT_RE.test(value)) return value.replace(TRANSPARENT_RE, replacement);
  const vars = extractVars(value);
  if (vars.length > 0) return value.replace(`var(${vars[0]}`, `var(${token}`);
  return replacement;
}


/**
 * 分档不靠措辞：V-04 = 必须过（must-pass），V-05 = 可商议（negotiable）。
 * 探针/SDK 只能遵守固定档位，不能自称钻石；必须过也不接受意图/品味裁决覆盖。
 * 档位还必须有来源（ADR-0003 / ADR-0004 硬度-来源一致性），不接受手填无锚档位：
 * - must-pass：constraint ID + hardness（diamond|steel）+ source 指针；
 *   diamond 的来源指针须含 [派生自] 或 [新原语: 认知架构]，钢铁须含钢铁来源；
 *   无依据、缺源、约束不存在或硬度不一致 → 具名 incomplete。
 * - negotiable：tierSource 必须指向陶土约束（registry 中 hardness=clay）或品味候选（T-xxx）。
 * - 探针只读、不代写裁决：surface 的 absorbed/declined 必须带 decidedBy + decidedAt + basis，
 *   缺来源记录 → 具名 incomplete；默认/未写字段的裁决仍是 pending。
 */
function readTierSource(config, probeId) {
  const hasCamel = config?.tierSource !== undefined;
  const hasSnake = config?.tier_source !== undefined;
  if (hasCamel && hasSnake) {
    fail(`tier source ambiguous: surface.probes.${probeId} declares both tierSource and tier_source; use one`);
  }
  const raw = hasCamel ? config.tierSource : config.tier_source;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    fail(`tier source missing: surface.probes.${probeId}.tierSource is required for ${PROBE_TIERS[probeId]} (must-pass needs constraint ID + hardness + source pointer; negotiable needs clay constraint or taste candidate)`);
  }
  return raw;
}

function normalizeMustPassSource(raw, probeId) {
  const spec = getTierSpec();
  const at = `surface.probes.${probeId}.tierSource`;
  const constraintId = typeof raw.constraint === 'string' ? raw.constraint.trim() : '';
  const hardness = typeof raw.hardness === 'string' ? raw.hardness.trim() : '';
  const source = typeof raw.source === 'string' ? raw.source.trim() : '';
  if (!constraintId) fail(`tier source incomplete: ${at}.constraint (constraint ID) is required for must-pass`);
  if (!hardness) fail(`tier source incomplete: ${at}.hardness is required for must-pass`);
  if (!source) fail(`tier source incomplete: ${at}.source (source pointer) is required for must-pass`);
  if (!['diamond', 'steel'].includes(hardness)) {
    fail(`must-pass hardness rejected: ${at}.hardness=${JSON.stringify(hardness)}; clay cannot back must-pass`);
  }
  const constraint = spec.constraintById[constraintId];
  if (!constraint) fail(`tier source constraint not found: ${at}.constraint=${constraintId}`);
  if (constraint.hardness !== hardness) {
    fail(`tier source hardness mismatch: ${at} declares ${probeId} as ${hardness}, but ${constraintId} is ${constraint.hardness}`);
  }
  if (hardness === 'diamond') {
    const newPrimitiveTags = [...source.matchAll(/新原语\s*[:：]\s*([^\]\n]+)/g)].map((m) => m[1].trim());
    if (newPrimitiveTags.some((tag) => /实证发现/.test(tag))) {
      fail(`hardness-source mismatch: ${at}.source [新原语: 实证发现] cannot support diamond`);
    }
    for (const tag of newPrimitiveTags) {
      if (!/^认知架构(?:\b|[-—:：\s]|$)/.test(tag)) {
        fail(`hardness-source mismatch: ${at}.source has unclassified [新原语: ${tag}]; diamond requires [派生自] or [新原语: 认知架构]`);
      }
    }
    if (!/派生自/.test(source) && !newPrimitiveTags.some((tag) => /^认知架构(?:\b|[-—:：\s]|$)/.test(tag))) {
      fail(`hardness-source mismatch: ${at}.source diamond requires a pointer containing [派生自] or [新原语: 认知架构]`);
    }
  } else if (!/钢铁/.test(source)) {
    fail(`hardness-source mismatch: ${at}.source steel requires a steel source pointer ([PHYS] 钢铁)`);
  }
  return { constraint: constraintId, hardness, source };
}

function normalizeNegotiableSource(raw, probeId) {
  const spec = getTierSpec();
  const at = `surface.probes.${probeId}.tierSource`;
  const constraintId = typeof raw.constraint === 'string' ? raw.constraint.trim() : '';
  const candidate = typeof raw.tasteCandidate === 'string'
    ? raw.tasteCandidate.trim()
    : (typeof raw.taste_candidate === 'string' ? raw.taste_candidate.trim() : '');
  const hardness = typeof raw.hardness === 'string' ? raw.hardness.trim() : '';
  const source = typeof raw.source === 'string' ? raw.source.trim() : '';
  if (!constraintId && !candidate) {
    fail(`tier source missing: ${at} must point to a clay constraint or taste candidate for negotiable`);
  }
  if (hardness && hardness !== 'clay') {
    fail(`negotiable hardness rejected: ${at}.hardness=${JSON.stringify(hardness)}; negotiable resolves to clay or a taste candidate`);
  }
  if (constraintId) {
    const constraint = spec.constraintById[constraintId];
    if (!constraint) fail(`tier source constraint not found: ${at}.constraint=${constraintId}`);
    if (constraint.hardness !== 'clay') {
      fail(`negotiable tier source rejected: ${at}.constraint=${constraintId} is ${constraint.hardness}; negotiable must point to clay constraint or taste candidate`);
    }
  }
  if (candidate) {
    if (!/^T-\d{3}$/.test(candidate)) fail(`taste candidate malformed: ${at}.tasteCandidate=${JSON.stringify(candidate)}`);
    const principle = (spec.principles || []).find((item) => item.id === candidate);
    if (!principle) fail(`taste candidate not found: ${at}.tasteCandidate=${candidate}`);
  }
  const normalized = {};
  if (constraintId) normalized.constraint = constraintId;
  if (candidate) normalized.tasteCandidate = candidate;
  if (hardness) normalized.hardness = hardness;
  if (source) normalized.source = source;
  return normalized;
}

function assertTierContract(config, probeId) {
  const tier = PROBE_TIERS[probeId];
  if (!tier) fail(`probe has no fixed tier: ${probeId}`);
  const claimedRaw = config?.tier ?? config?.hardness;
  if (claimedRaw !== undefined) {
    const claimed = TIER_ALIASES[String(claimedRaw)];
    if (!claimed) fail(`unknown tier claim: ${probeId} -> ${JSON.stringify(claimedRaw)}`);
    if (claimed !== tier) {
      fail(`tier claim rejected: ${probeId} is fixed ${tier}; cannot be declared ${JSON.stringify(claimedRaw)}`);
    }
  }
  if (tier === 'must-pass' && config?.decisions !== undefined) {
    const decisions = config.decisions;
    if (!decisions || typeof decisions !== 'object' || Array.isArray(decisions)) {
      fail(`decision override rejected: ${probeId} is must-pass; decisions must not be declared`);
    }
    if (Object.keys(decisions).length > 0) {
      fail(`decision override rejected: ${probeId} is must-pass; intent/taste ruling cannot override diamond`);
    }
  }
  const rawSource = readTierSource(config, probeId);
  const tierSource = tier === 'must-pass'
    ? normalizeMustPassSource(rawSource, probeId)
    : normalizeNegotiableSource(rawSource, probeId);
  return { tier, tierSource };
}

function normalizeDecisions(config, probeId, tier) {
  if (tier === 'must-pass') return {};
  if (config.decisions === undefined) return {};
  if (!config.decisions || typeof config.decisions !== 'object' || Array.isArray(config.decisions)) {
    fail(`surface.probes.${probeId}.decisions must be an object keyed by advisory id`);
  }
  const normalized = {};
  for (const [id, raw] of Object.entries(config.decisions)) {
    if (!id.trim()) fail(`surface.probes.${probeId}.decisions has an empty advisory id`);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      fail(`surface.probes.${probeId}.decisions.${id} must be an object`);
    }
    const status = raw.status ?? 'pending';
    if (!['pending', 'absorbed', 'declined'].includes(status)) {
      fail(`surface.probes.${probeId}.decisions.${id}.status must be pending|absorbed|declined`);
    }
    const basis = raw.basis ?? null;
    if (basis !== null && !['intent', 'taste', 'unspecified'].includes(basis)) {
      fail(`surface.probes.${probeId}.decisions.${id}.basis must be intent|taste|unspecified`);
    }
    const decidedBy = typeof raw.decidedBy === 'string' ? raw.decidedBy.trim() : '';
    const decidedAt = typeof raw.decidedAt === 'string' ? raw.decidedAt.trim() : '';
    if (status !== 'pending') {
      if (!decidedBy) {
        fail(`decision source missing: surface.probes.${probeId}.decisions.${id}.decidedBy (who) is required when status=${status}`);
      }
      if (!decidedAt || !Number.isFinite(Date.parse(decidedAt))) {
        fail(`decision source missing: surface.probes.${probeId}.decisions.${id}.decidedAt (when, ISO date/time) is required when status=${status}`);
      }
      if (basis === null) {
        fail(`decision source missing: surface.probes.${probeId}.decisions.${id}.basis is required when status=${status}`);
      }
    }
    const decision = {
      owner: 'human',
      status,
      basis,
      note: typeof raw.note === 'string' ? raw.note : null,
    };
    if (decidedBy) decision.decidedBy = decidedBy;
    if (decidedAt) decision.decidedAt = decidedAt;
    normalized[id] = decision;
  }
  return normalized;
}

function decisionFor(decisions, advisoryId) {
  return decisions[advisoryId]
    ? { ...decisions[advisoryId] }
    : { owner: 'human', status: 'pending', basis: null, note: null };
}

function normalizeConfig(surface, probeId) {
  if (!SUPPORTED_PROBES.includes(probeId)) fail(`unsupported probe: ${probeId} (supported: ${SUPPORTED_PROBES.join(', ')})`);
  const config = surface?.probes?.[probeId];
  if (!config || typeof config !== 'object') fail(`probe config missing: surface.probes.${probeId}`);
  const { tier, tierSource } = assertTierContract(config, probeId);
  if (!Array.isArray(config.targets) || config.targets.length === 0 || config.targets.some((x) => typeof x !== 'string' || !x.trim())) {
    fail(`surface.probes.${probeId}.targets must be a non-empty string array`);
  }
  const allowedTokens = config.allowedTokens;
  const preferredTokens = config.preferredTokens || {};
  for (const group of ['surface', 'border', 'shadow']) {
    const list = allowedTokens?.[group];
    if (!Array.isArray(list) || list.length === 0 || list.some((x) => typeof x !== 'string' || !x.trim())) {
      fail(`surface.probes.${probeId}.allowedTokens.${group} must be a non-empty token array`);
    }
    if (preferredTokens[group] && !list.includes(preferredTokens[group])) {
      fail(`surface.probes.${probeId}.preferredTokens.${group} must be in allowedTokens.${group}`);
    }
  }
  return {
    id: probeId,
    tier,
    tierSource,
    name: config.name || probeId,
    title: config.title || '',
    targets: config.targets.map((x) => x.trim()),
    decisions: normalizeDecisions(config, probeId, tier),
    allowedTokens,
    preferredTokens: Object.fromEntries(
      ['surface', 'border', 'shadow'].map((group) => [group, preferredTokens[group] || allowedTokens[group][0]]),
    ),
  };
}

function incompleteReport({ probe, surface, targetArg, targetSha, errors, missingSelectors = [] }) {
  return {
    schema: PROBE_REPORT_SCHEMA,
    kernelVersion: KERNEL_VERSION,
    surface: { id: surface?.id ?? null, version: surface?.version ?? null },
    probe: probe || null,
    target: targetArg,
    target_sha256: targetSha ?? null,
    tier: probe?.tier ?? null,
    tierSource: probe?.tierSource ?? null,
    verdict: 'incomplete',
    summary: {
      targets: probe?.targets?.length ?? probe?.targetCount ?? 0,
      matchedTargets: 0,
      declarationsChecked: 0,
      checks: 0,
      mustPass: { checks: 0, passed: 0, failed: 0 },
      advisory: { checks: 0, findings: 0, decisions: { pending: 0, absorbed: 0, declined: 0 } },
      violations: 0,
      advisories: 0,
      improvements: 0,
      skipped: Math.max(1, missingSelectors.length),
    },
    errors: [...errors],
    missingSelectors,
    violations: [],
    advisories: [],
    improvements: [],
  };
}

const V05_ALLOWED_STATES = ['base', 'hover', 'focus-visible', 'selected'];
const V05_SHAPE_CHANNEL = 'border-radius';

function normalizeV05Config(surface, probeId) {
  if (!SUPPORTED_PROBES.includes(probeId)) {
    fail(`unsupported probe: ${probeId} (supported: ${SUPPORTED_PROBES.join(', ')})`);
  }
  const config = surface?.probes?.[probeId];
  if (!config || typeof config !== 'object') fail(`probe config missing: surface.probes.${probeId}`);
  const { tier, tierSource } = assertTierContract(config, probeId);
  if (!Array.isArray(config.families) || config.families.length === 0) {
    fail(`surface.probes.${probeId}.families must be a non-empty array`);
  }
  const seen = new Set();
  const families = config.families.map((family, index) => {
    const pathLabel = `surface.probes.${probeId}.families[${index}]`;
    if (!family || typeof family !== 'object') fail(`${pathLabel} must be an object`);
    const id = typeof family.id === 'string' ? family.id.trim() : '';
    if (!id) fail(`${pathLabel}.id is required`);
    if (seen.has(id)) fail(`duplicate family id: ${id}`);
    seen.add(id);
    if (!Array.isArray(family.selectors) || family.selectors.length === 0
      || family.selectors.some((x) => typeof x !== 'string' || !x.trim())) {
      fail(`${pathLabel}.selectors must be a non-empty string array`);
    }
    const states = Array.isArray(family.states) ? family.states : ['base', 'hover'];
    if (states.length === 0 || states.some((state) => !V05_ALLOWED_STATES.includes(state))) {
      fail(`${pathLabel}.states must be a non-empty subset of ${V05_ALLOWED_STATES.join('/')}`);
    }
    const shapeChannel = family.shapeChannel || V05_SHAPE_CHANNEL;
    if (shapeChannel !== V05_SHAPE_CHANNEL) {
      fail(`unsupported shapeChannel: ${shapeChannel} (supported: ${V05_SHAPE_CHANNEL})`);
    }
    const expectedToken = typeof family.expectedToken === 'string' ? family.expectedToken.trim() : '';
    if (!/^--[A-Za-z0-9_-]+$/.test(expectedToken)) {
      fail(`${pathLabel}.expectedToken must be a CSS custom property such as --radius-md`);
    }
    return {
      id,
      title: family.title || id,
      selectors: family.selectors.map((x) => x.trim()),
      states: [...new Set(states)],
      shapeChannel,
      expectedToken,
    };
  });
  const prepare = Array.isArray(config.prepare) ? config.prepare : [];
  const normalizedPrepare = prepare.map((step, index) => {
    if (!step || typeof step !== 'object' || typeof step.click !== 'string' || !step.click.trim()) {
      fail(`surface.probes.${probeId}.prepare[${index}].click must be a non-empty selector`);
    }
    return { click: step.click.trim() };
  });
  return {
    id: probeId,
    tier,
    tierSource,
    name: config.name || probeId,
    title: config.title || '',
    prepare: normalizedPrepare,
    families,
    decisions: normalizeDecisions(config, probeId, tier),
    targetCount: families.reduce((total, family) => total + family.selectors.length, 0),
  };
}

function formatCorners(corners) {
  if (!Array.isArray(corners) || corners.length === 0) return '';
  return corners.every((corner) => corner === corners[0]) ? corners[0] : corners.join(' ');
}

function sameCorners(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length
    && a.every((value, index) => value === b[index]);
}

async function readNodeCorners(page, nodeId) {
  const result = await page.send('CSS.getComputedStyleForNode', { nodeId });
  const values = new Map((result.computedStyle || []).map((item) => [item.name, item.value]));
  return [
    'border-top-left-radius',
    'border-top-right-radius',
    'border-bottom-right-radius',
    'border-bottom-left-radius',
  ].map((name) => values.get(name) || '');
}

async function resolveTokenShape(page, cache, token) {
  if (cache.has(token)) return cache.get(token);
  const raw = await page.evaluate(`getComputedStyle(document.documentElement).getPropertyValue(${JSON.stringify(token)}).trim()`);
  if (!raw) fail(`shape token missing on target: ${token}`);
  const corners = await page.evaluate(`(() => {
    const el = document.createElement('span');
    el.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;border-radius:var(${token})';
    document.documentElement.appendChild(el);
    const cs = getComputedStyle(el);
    const out = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius];
    el.remove();
    return out;
  })()`);
  if (!Array.isArray(corners) || corners.length !== 4 || corners.some((value) => !value)) {
    fail(`shape token did not resolve to four corners: ${token}`);
  }
  const resolved = { token, raw, corners, shape: formatCorners(corners) };
  cache.set(token, resolved);
  return resolved;
}

async function measureV05Cell(page, { nodeId, selector, index, state }) {
  if (state === 'selected') {
    const previous = await page.evaluate(`(() => {
      const el = document.querySelectorAll(${JSON.stringify(selector)})[${index}];
      if (!el) return { missing: true };
      const old = el.getAttribute('data-selection-state');
      el.setAttribute('data-selection-state', 'selected');
      return { missing: false, old };
    })()`);
    if (!previous || previous.missing) fail(`target element vanished before state read: ${selector}[${index}]`);
    try {
      return await readNodeCorners(page, nodeId);
    } finally {
      const restore = previous.old === null
        ? "el.removeAttribute('data-selection-state')"
        : `el.setAttribute('data-selection-state', ${JSON.stringify(previous.old)})`;
      await page.evaluate(`(() => {
        const el = document.querySelectorAll(${JSON.stringify(selector)})[${index}];
        if (el) ${restore};
      })()`).catch(() => {});
    }
  }
  const forced = state === 'base' ? [] : state === 'hover' ? ['hover'] : ['focus', 'focus-visible'];
  await page.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: forced });
  try {
    return await readNodeCorners(page, nodeId);
  } finally {
    await page.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] }).catch(() => {});
  }
}

async function runV05Probe({ target, surface, probeId = 'V-05', width = 1440, height = 900 } = {}) {
  let probe = null;
  const targetArg = String(target || '');
  let targetSha = null;
  let targetUrl = null;

  try {
    probe = normalizeV05Config(surface, probeId);
    if (!targetArg) fail('target is required');
    const resolved = path.resolve(targetArg);
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      targetUrl = pathToFileURL(resolved).href;
      targetSha = sha256(fs.readFileSync(resolved));
    } else if (/^https?:\/\//.test(targetArg)) {
      targetUrl = targetArg;
    } else {
      fail(`target not readable: ${targetArg}`);
    }
  } catch (error) {
    return incompleteReport({ probe, surface, targetArg, targetSha, errors: [String(error.message || error)] });
  }

  const page = await (async () => {
    try {
      return await launchPage(targetUrl, { width, height });
    } catch (error) {
      return { launchError: String(error.message || error) };
    }
  })();
  if (page.launchError) {
    return incompleteReport({ probe, surface, targetArg, targetSha, errors: [`browser: ${page.launchError}`] });
  }

  try {
    for (const step of probe.prepare) {
      const clicked = await page.evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(step.click)});
        if (!el) return false;
        el.click();
        return true;
      })()`);
      if (!clicked) {
        return incompleteReport({
          probe, surface, targetArg, targetSha,
          errors: [`prepare selector not found: ${step.click}`],
        });
      }
      await sleep(80);
    }

    const selectorEntries = probe.families.flatMap((family) => family.selectors.map((selector) => ({ family: family.id, selector })));
    const waitDeadline = Date.now() + 3000;
    let missing = [];
    for (;;) {
      missing = [];
      for (const entry of selectorEntries) {
        const count = await page.evaluate(`document.querySelectorAll(${JSON.stringify(entry.selector)}).length`);
        if (!count) missing.push({ family: entry.family, selector: entry.selector, reason: 'matched 0 elements' });
      }
      if (missing.length === 0 || Date.now() >= waitDeadline) break;
      await sleep(80);
    }
    if (missing.length > 0) {
      return incompleteReport({
        probe, surface, targetArg, targetSha,
        errors: missing.map((item) => `target selector matched 0 elements: ${item.selector} (${item.family})`),
        missingSelectors: missing,
      });
    }

    await page.send('DOM.enable');
    await page.send('CSS.enable');
    const { root } = await page.send('DOM.getDocument');
    const tokenCache = new Map();
    const families = [];
    const advisories = [];
    let stateCells = 0;

    for (const family of probe.families) {
      const expected = await resolveTokenShape(page, tokenCache, family.expectedToken);
      const familyReport = {
        id: family.id,
        title: family.title,
        shapeChannel: family.shapeChannel,
        expected: { token: expected.token, raw: expected.raw, corners: expected.corners, shape: expected.shape },
        states: family.states,
        selectors: [],
      };

      for (const selector of family.selectors) {
        const { nodeIds } = await page.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector });
        if (!nodeIds || nodeIds.length === 0) {
          return incompleteReport({
            probe, surface, targetArg, targetSha,
            errors: [`target selector matched 0 elements: ${selector} (${family.id})`],
            missingSelectors: [{ family: family.id, selector, reason: 'matched 0 elements' }],
          });
        }
        const perState = Object.fromEntries(family.states.map((state) => [state, []]));
        for (let index = 0; index < nodeIds.length; index += 1) {
          const nodeId = nodeIds[index];
          for (const state of family.states) {
            const corners = await measureV05Cell(page, { nodeId, selector, index, state });
            perState[state].push({ corners, shape: formatCorners(corners) });
            stateCells += 1;
          }
        }

        const observed = {};
        const matrix = {};
        const mismatchedStates = [];
        for (const state of family.states) {
          const unique = new Map();
          for (const cell of perState[state]) {
            const key = cell.corners.join('|');
            if (!unique.has(key)) unique.set(key, { corners: cell.corners, shape: cell.shape, count: 0 });
            unique.get(key).count += 1;
          }
          const variants = [...unique.values()];
          observed[state] = variants.map((variant) => variant.shape).join(' | ');
          const matches = variants.length === 1 && sameCorners(variants[0].corners, expected.corners);
          if (!matches) mismatchedStates.push(state);
          matrix[state] = {
            observed: observed[state],
            expected: expected.shape,
            matches,
            variants: variants.map((variant) => ({ corners: variant.corners, shape: variant.shape, count: variant.count })),
          };
        }

        const selectorReport = {
          selector,
          matchedElements: nodeIds.length,
          status: mismatchedStates.length > 0 ? 'advisory' : 'consistent',
          mismatchedStates,
          matrix,
        };
        familyReport.selectors.push(selectorReport);

        if (mismatchedStates.length > 0) {
          const signature = sha256([
            probeId, family.id, selector, family.shapeChannel, expected.corners.join(' '), mismatchedStates.join(','),
          ].join('|')).slice(0, 8);
          const advisoryId = `V-05.${signature}`;
          const observedAtPriority = observed[mismatchedStates.includes('hover') ? 'hover' : mismatchedStates[0]];
          advisories.push({
            id: advisoryId,
            probe: probeId,
            tier: probe.tier,
            family: family.id,
            target: selector,
            channel: family.shapeChannel,
            reason: 'shape-channel-mismatch',
            observed,
            expected: Object.fromEntries(family.states.map((state) => [state, expected.shape])),
            observedAtPriority,
            mismatchedStates,
            matchedElements: nodeIds.length,
            stateMatrix: matrix,
            summary: `${selector} 在 ${mismatchedStates.join('/')} 状态为 ${observedAtPriority}，偏离 ${family.id} 预期 ${expected.shape}（${expected.token}）`,
            decision: decisionFor(probe.decisions, advisoryId),
          });
        }
      }
      families.push(familyReport);
    }

    const advisoryIds = new Set(advisories.map((advisory) => advisory.id));
    const decisionIdPattern = new RegExp(`^${probeId}\\.[0-9a-f]{8}$`);
    const staleDecisionEntries = Object.entries(probe.decisions).filter(([id]) => !advisoryIds.has(id));
    const malformedDecisionIds = staleDecisionEntries
      .filter(([id]) => !decisionIdPattern.test(id))
      .map(([id]) => id);
    const stalePendingIds = staleDecisionEntries
      .filter(([id, decision]) => decisionIdPattern.test(id) && decision.status === 'pending')
      .map(([id]) => id);
    if (malformedDecisionIds.length > 0 || stalePendingIds.length > 0) {
      const errors = [];
      if (malformedDecisionIds.length > 0) errors.push(`unknown advisory decision id: ${malformedDecisionIds.join(', ')}`);
      if (stalePendingIds.length > 0) errors.push(`stale pending advisory decision id: ${stalePendingIds.join(', ')}`);
      return incompleteReport({ probe, surface, targetArg, targetSha, errors });
    }
    const resolvedDecisions = staleDecisionEntries.map(([id, decision]) => ({ id, ...decision }));

    advisories.sort((a, b) => {
      const hoverDelta = Number(b.mismatchedStates.includes('hover')) - Number(a.mismatchedStates.includes('hover'));
      if (hoverDelta !== 0) return hoverDelta;
      const stateDelta = b.mismatchedStates.length - a.mismatchedStates.length;
      if (stateDelta !== 0) return stateDelta;
      const populationDelta = b.matchedElements - a.matchedElements;
      if (populationDelta !== 0) return populationDelta;
      return `${a.family}|${a.target}`.localeCompare(`${b.family}|${b.target}`);
    });
    advisories.forEach((advisory, index) => { advisory.rank = index + 1; });

    const familyById = new Map(probe.families.map((family) => [family.id, family]));
    const improvements = advisories.map((advisory) => {
      const family = familyById.get(advisory.family);
      const expected = familyReportExpected(families, advisory.family);
      return {
        id: `IMP-${advisory.id}`,
        advisoryId: advisory.id,
        probe: advisory.probe,
        tier: probe.tier,
        title: `${advisory.target} 的 border-radius 对齐 ${family.expectedToken}`,
        target: advisory.target,
        family: advisory.family,
        property: family.shapeChannel,
        currentValue: advisory.observedAtPriority,
        replacement: { property: family.shapeChannel, value: `var(${family.expectedToken})` },
        change: `将 ${advisory.target} 的 border-radius（${advisory.mismatchedStates.join('/')} 状态：${advisory.observedAtPriority}）对齐到 var(${family.expectedToken})（${expected.shape}）；V-05 只显形+排序，不改目标文件；是否吸收由用户裁决`,
        acceptance: `同一探针在修改后的目标重跑：${advisory.target} 在 ${family.states.join('/')} 的状态矩阵全部等于 ${expected.shape}，且不再偏离 ${family.id}`,
      };
    });

    const decisionCounts = advisories.reduce((counts, advisory) => {
      const status = advisory.decision?.status ?? 'pending';
      counts[status] = (counts[status] || 0) + 1;
      return counts;
    }, { pending: 0, absorbed: 0, declined: 0 });

    const pageErrors = [...new Set(page.errors || [])].sort();
    return {
      schema: PROBE_REPORT_SCHEMA,
      kernelVersion: KERNEL_VERSION,
      surface: { id: surface?.id ?? null, version: surface?.version ?? null },
      probe: {
        id: probe.id,
        tier: probe.tier,
        tierSource: probe.tierSource,
        name: probe.name,
        title: probe.title,
        prepare: probe.prepare,
        families: probe.families,
      },
      target: targetArg,
      target_sha256: targetSha,
      tier: probe.tier,
      tierSource: probe.tierSource,
      verdict: advisories.length > 0 ? 'negotiable' : 'pass',
      summary: {
        families: probe.families.length,
        targets: probe.targetCount,
        matchedTargets: selectorEntries.length,
        declarationsChecked: stateCells,
        stateCells,
        checks: selectorEntries.length,
        mustPass: { checks: 0, passed: 0, failed: 0 },
        advisory: {
          checks: selectorEntries.length,
          findings: advisories.length,
          decisions: decisionCounts,
        },
        violations: 0,
        advisories: advisories.length,
        improvements: improvements.length,
        skipped: 0,
      },
      errors: [],
      missingSelectors: [],
      pageErrors,
      families,
      ranking: advisories.map((advisory) => ({
        rank: advisory.rank,
        id: advisory.id,
        tier: advisory.tier,
        family: advisory.family,
        target: advisory.target,
        mismatchedStates: advisory.mismatchedStates,
        observedAtPriority: advisory.observedAtPriority,
        decision: advisory.decision.status,
      })),
      violations: [],
      advisories,
      improvements,
      resolvedDecisions,
    };
  } catch (error) {
    return incompleteReport({ probe, surface, targetArg, targetSha, errors: [String(error.message || error)] });
  } finally {
    await page.close();
  }
}

function familyReportExpected(families, familyId) {
  const family = families.find((item) => item.id === familyId);
  return family?.expected || { shape: '' };
}

export async function runProbe({ target, surface, probeId = 'V-04', width = 1440, height = 900 } = {}) {
  if (probeId === 'V-05') return runV05Probe({ target, surface, probeId, width, height });
  let probe = null;
  let targetArg = String(target || '');
  let targetSha = null;
  let targetUrl = null;
  let targetIsFile = false;

  try {
    probe = normalizeConfig(surface, probeId);
    if (!targetArg) fail('target is required');
    const resolved = path.resolve(targetArg);
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      targetIsFile = true;
      targetUrl = pathToFileURL(resolved).href;
      targetSha = sha256(fs.readFileSync(resolved));
    } else if (/^https?:\/\//.test(targetArg)) {
      targetUrl = targetArg;
    } else {
      fail(`target not readable: ${targetArg}`);
    }
  } catch (error) {
    return incompleteReport({ probe, surface, targetArg, targetSha, errors: [String(error.message || error)] });
  }

  const page = await (async () => {
    try {
      return await launchPage(targetUrl, { width, height });
    } catch (error) {
      return { launchError: String(error.message || error) };
    }
  })();
  if (page.launchError) {
    return incompleteReport({ probe, surface, targetArg, targetSha, errors: [`browser: ${page.launchError}`] });
  }

  try {
    const tokenNames = [...new Set(Object.values(probe.allowedTokens).flat())];
    const payload = { targets: probe.targets, tokenNames };
    const extraction = await page.evaluate(`(${extractStylesInPage.toString()})(${JSON.stringify(payload)})`);
    if (!extraction || !Array.isArray(extraction.targets)) {
      return incompleteReport({ probe, surface, targetArg, targetSha, errors: ['browser extraction returned malformed result'] });
    }
    if (extraction.missingSelectors.length > 0) {
      return incompleteReport({
        probe, surface, targetArg, targetSha,
        errors: extraction.missingSelectors.map((item) => `target selector matched 0 elements: ${item.selector} (${item.reason})`),
        missingSelectors: extraction.missingSelectors,
      });
    }

    const violations = [];
    let declarationsChecked = 0;
    for (const targetInfo of extraction.targets) {
      for (const declaration of targetInfo.declarations) {
        const group = groupOf(declaration.property);
        if (!group) continue;
        declarationsChecked += 1;
        const finding = auditV04Declaration(declaration, probe.allowedTokens);
        if (!finding) continue;
        const signature = sha256([
          probe.id, targetInfo.selector, declaration.ruleSelector, declaration.property, declaration.value,
        ].join('|')).slice(0, 8);
        const sample = targetInfo.computedSamples[0] || null;
        violations.push({
          id: `V-04.${signature}`,
          probe: probe.id,
          tier: probe.tier,
          target: targetInfo.selector,
          ruleSelector: declaration.ruleSelector,
          source: declaration.source,
          property: declaration.property,
          value: declaration.value,
          reason: finding.reason,
          group,
          matched: finding.match ?? null,
          allowedTokens: finding.allowed,
          elementCount: declaration.elementCount,
          matchedElements: targetInfo.matched,
          computedSample: sample,
        });
      }
    }

    violations.sort((a, b) => (
      `${a.target}|${a.ruleSelector}|${a.property}|${a.value}`.localeCompare(`${b.target}|${b.ruleSelector}|${b.property}|${b.value}`)
    ));
    const failedTargetSet = new Set(violations.map((violation) => violation.target));
    const targetCount = extraction.targets.length;
    const failedTargets = extraction.targets.filter((targetInfo) => failedTargetSet.has(targetInfo.selector)).length;
    const passedTargets = targetCount - failedTargets;

    const improvements = violations.map((violation) => {
      const token = probe.preferredTokens[violation.group];
      const fixedValue = violation.group === 'border' && violation.property !== 'border-color' && !violation.property.endsWith('-color')
        ? replaceColorValue(violation.value, token)
        : `var(${token})`;
      const title = `${violation.target} 的 ${violation.property} 改用 var(${token})`;
      return {
        id: `IMP-${violation.id}`,
        violationId: violation.id,
        probe: violation.probe,
        tier: probe.tier,
        title,
        target: violation.target,
        ruleSelector: violation.ruleSelector,
        property: violation.property,
        currentValue: violation.value,
        replacement: { property: violation.property, value: fixedValue },
        change: `将 ${violation.ruleSelector} 的 ${violation.property}: ${violation.value} 改为 ${violation.property}: ${fixedValue}`,
        acceptance: `同一探针在修改后的目标重跑：${violation.target} 的 ${violation.property} 不再命中 ${violation.reason}，且只引用 ${token}`,
      };
    });

    const pageErrors = [...new Set(page.errors || [])].sort();
    return {
      schema: PROBE_REPORT_SCHEMA,
      kernelVersion: KERNEL_VERSION,
      surface: { id: surface?.id ?? null, version: surface?.version ?? null },
      probe: {
        id: probe.id,
        tier: probe.tier,
        tierSource: probe.tierSource,
        name: probe.name,
        title: probe.title,
        targets: probe.targets,
        allowedTokens: probe.allowedTokens,
        preferredTokens: probe.preferredTokens,
      },
      target: targetArg,
      target_sha256: targetSha,
      tier: probe.tier,
      tierSource: probe.tierSource,
      verdict: violations.length > 0 ? 'must-pass' : 'pass',
      summary: {
        targets: probe.targets.length,
        matchedTargets: extraction.targets.length,
        declarationsChecked,
        checks: targetCount,
        mustPass: {
          checks: targetCount,
          passed: passedTargets,
          failed: failedTargets,
        },
        advisory: {
          checks: 0,
          findings: 0,
          decisions: { pending: 0, absorbed: 0, declined: 0 },
        },
        violations: violations.length,
        advisories: 0,
        improvements: improvements.length,
        skipped: 0,
      },
      errors: [],
      missingSelectors: [],
      pageErrors,
      rulesScanned: extraction.rulesScanned,
      sheetErrors: extraction.sheetErrors || [],
      violations,
      advisories: [],
      improvements,
    };
  } catch (error) {
    return incompleteReport({ probe, surface, targetArg, targetSha, errors: [String(error.message || error)] });
  } finally {
    await page.close();
  }
}