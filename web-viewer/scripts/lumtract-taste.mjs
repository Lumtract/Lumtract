#!/usr/bin/env node
/**
 * Lumtract · 品味原则池工具（裁判要旨）
 *
 * 用法（根目录）：
 *   npm run taste -- list                                # 一览（默认）
 *   npm run taste -- sign T-001 --by "你的名字" [--date YYYY-MM-DD]   # 人类签署：candidate → active
 *
 * 说明：
 *   - 签署是「人类闸门」：AI 只能提议 candidate，不得自行签署或代填 signed_by。
 *   - 签署会写 status / signed_by / signed_at / updated_at，随后自动跑一遍 verify。
 *   - 失效原则不改删原文：把 status 改 retired，并在 revisit_on 写原因。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { loadSpec, validatePrincipleConsumers } from '../src/design/kernel/spec.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(__dirname, '..', '..');
const TASTE_PATH = join(REPO, 'taste', 'principles.json');
const VERIFY = join(__dirname, 'lumtract-verify.mjs');

const readTaste = () => JSON.parse(readFileSync(TASTE_PATH, 'utf-8'));
const writeJson = (p, obj) => writeFileSync(p, JSON.stringify(obj, null, 2) + '\n', 'utf-8');
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const clip = (s, n) => {
  const str = String(s ?? '');
  return [...str].length > n ? [...str].slice(0, n).join('') + '…' : str;
};

function usage() {
  console.log('用法（根目录）：');
  console.log('  npm run taste -- list');
  console.log('  npm run taste -- sign T-001 --by "你的名字" [--date YYYY-MM-DD]');
  console.log('指南：derivations/README.md');
}

function list() {
  const taste = readTaste();
  const ps = taste.principles ?? [];
  const count = (st) => ps.filter((p) => p.status === st).length;
  console.log(`品味原则池 · ${ps.length} 条（active ${count('active')} / candidate ${count('candidate')} / retired ${count('retired')}）`);
  console.log('图例：● active（可作依据）  ○ candidate（仅参考，未签署）  × retired\n');
  const mark = { active: '●', candidate: '○', retired: '×' };
  for (const p of ps) {
    const sign = p.signed_by ? `签署 ${p.signed_by}${p.signed_at ? ' · ' + p.signed_at : ''}` : '未签署';
    console.log(`${mark[p.status] ?? '?'} ${p.id}  [${p.status}]  ${sign}`);
    console.log(`   ${clip(p.rule, 80)}`);
    console.log(`   触发：${clip(p.trigger, 40)} ｜ 依据：${(p.evidence?.constraints ?? []).join(', ') || '—'} ｜ 快照：${(p.evidence?.snapshots ?? []).length} ｜ 消费者：${(p.consumers ?? []).length || '未声明'}`);
  }
  console.log('\n签署：npm run taste -- sign <T-xxx> --by "你的名字"');
}

function sign(id, by, date) {
  if (!id || !/^T-\d{3}$/.test(id)) throw new Error('请给出原则 id，例如 T-001');
  if (!by || !by.trim()) throw new Error('缺少 --by "你的名字"（人类签署者）');
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('--date 须为 YYYY-MM-DD');

  const taste = readTaste();
  const p = (taste.principles ?? []).find((x) => x.id === id);
  if (!p) throw new Error(`找不到原则 ${id}`);
  if (p.status !== 'candidate') throw new Error(`${id} 当前为 ${p.status}，只有 candidate 可签署`);

  // 签署前先做最低闸门自检（与 verify 同口径：证据/反例/复审条件不可缺）
  const evSnaps = p.evidence?.snapshots ?? [];
  if (evSnaps.length === 0 || !p.counterexample || !p.revisit_on) {
    throw new Error(`${id} 缺少 evidence.snapshots / counterexample / revisit_on，不能签署`);
  }
  // 消费闭合闸门：原则被签署为 active 前，必须已经有真实消费者（solver/guide/contract/test/surface）。
  const consumerIssues = validatePrincipleConsumers(p, loadSpec());
  if (consumerIssues.length > 0) {
    throw new Error(`${id} 消费者未闭合，不能签署：\n- ${consumerIssues.join('\n- ')}`);
  }

  p.status = 'active';
  p.signed_by = by.trim();
  p.signed_at = date;
  taste.updated_at = date;
  writeJson(TASTE_PATH, taste);
  console.log(`✓ ${id} → active（signed_by: ${p.signed_by}，signed_at: ${p.signed_at}）`);

  const res = spawnSync(process.execPath, [VERIFY], { encoding: 'utf-8' });
  const tail = (res.stdout || '').trimEnd().split('\n').slice(-8).join('\n');
  if (tail) console.log('\n' + tail);
  if (res.status !== 0) {
    console.error('\nverify 未通过，请检查上面的输出。');
    process.exit(res.status ?? 1);
  }
}

function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0] ?? 'list';
  const opts = { _: [] };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--by' || a === '--date') opts[a.slice(2)] = argv[++i];
    else opts._.push(a);
  }
  if (cmd === 'list' || cmd === '--list') return list();
  if (cmd === 'sign' || cmd === '--sign') {
    return sign(opts._[0], opts.by, opts.date ?? todayStr());
  }
  if (cmd === '--help' || cmd === '-h' || cmd === 'help') return usage();
  usage();
  process.exit(2);
}

try {
  main();
} catch (e) {
  console.error('ERROR:', e.message);
  process.exit(1);
}