#!/usr/bin/env node
/**
 * Lumtract · 推导内核 v2 CLI
 *
 * 用法（仓库根目录）：
 *   npm run kernel -- coverage [--out <file>]
 *   npm run kernel -- surface <surface.json> [--base-dir <dir>] [--out <report.json>]
 *   npm run kernel -- probe --target <file-or-url> --surface <surface.json> --probe <id> [--out <report.json>]
 *   npm run kernel -- spec
 *
 * 退出码：surface unresolved → 1；probe violations → 1、incomplete → 2、pass → 0；其余成功 → 0。
 * surface spec 声明 traits 与每个适用约束的消费者；内核不补猜消费者。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  loadSpec,
  validateSpec,
  buildCoverage,
  compileSurface,
  KERNEL_VERSION,
} from '../src/design/kernel/spec.mjs';
import { runProbe } from '../src/design/kernel/probes.mjs';
import * as solversModule from '../src/design/kernel/solvers.mjs';

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--out', '--base-dir', '--target', '--surface', '--probe', '--width', '--height'].includes(a)) flags[a.slice(2)] = argv[++i];
    else if (a === '--help' || a === '-h') flags.help = true;
    else positional.push(a);
  }
  return { positional, flags };
}

function writeOut(path, text) {
  const out = resolve(process.cwd(), path);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text, 'utf-8');
  return out;
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const cmd = positional[0] ?? 'spec';
  if (flags.help || cmd === 'help') {
    console.log(`Lumtract kernel ${KERNEL_VERSION}`);
    console.log('  npm run kernel -- spec');
    console.log('  npm run kernel -- coverage [--out <file>]');
    console.log('  npm run kernel -- surface <surface.json> [--base-dir <dir>] [--out <report.json>]');
    console.log('  npm run kernel -- probe --target <file-or-url> --surface <surface.json> --probe <id> [--out <report.json>]');
    return;
  }

  if (cmd === 'spec') {
    const spec = loadSpec();
    const problems = validateSpec(spec, { solversModule });
    const out = {
      kernelVersion: KERNEL_VERSION,
      constraints: spec.constraints.length,
      traits: Object.keys(spec.traits),
      principles: spec.principles.length,
      solvers: Object.keys(spec.solverCatalog),
      problems,
    };
    console.log(JSON.stringify(out, null, 2));
    if (problems.length > 0) process.exitCode = 1;
    return;
  }

  if (cmd === 'coverage') {
    const report = buildCoverage(loadSpec());
    const text = JSON.stringify(report, null, 2) + '\n';
    if (flags.out) console.log(`消费账本已写入：${writeOut(flags.out, text)}`);
    else process.stdout.write(text);
    return;
  }

  if (cmd === 'surface') {
    const file = positional[1];
    if (!file) throw new Error('surface 需要 JSON 文件路径');
    const surfaceSpec = JSON.parse(readFileSync(resolve(process.cwd(), file), 'utf-8'));
    const baseDir = flags['base-dir'] ? resolve(process.cwd(), flags['base-dir']) : process.cwd();
    const report = compileSurface(surfaceSpec, { baseDir });
    const text = JSON.stringify(report, null, 2) + '\n';
    if (flags.out) console.log(`surface 报告已写入：${writeOut(flags.out, text)}`);
    console.log(
      `${report.surface.id ?? 'unknown'} → ${report.status}（适用 ${report.applicableConstraints.length}，闭合 ${report.consumed.length}，缺失 ${report.missingConstraints.length}）`,
    );
    if (report.missingConstraints.length) console.log(`缺失：${report.missingConstraints.join(', ')}`);
    if (report.invalidConsumers.length) {
      console.log(`无效消费者：${report.invalidConsumers.map((x) => `${x.constraint}/${x.consumer?.kind}:${x.consumer?.ref}（${x.issue}）`).join('；')}`);
    }
    if (report.issues.length) console.log(`问题：${report.issues.join('；')}`);
    if (!flags.out) process.stdout.write(text);
    if (report.status !== 'resolved') process.exitCode = 1;
    return;
  }

  if (cmd === 'probe') {
    if (!flags.surface) throw new Error('probe 需要 --surface <surface.json>');
    if (!flags.target) throw new Error('probe 需要 --target <file-or-url>');
    if (!flags.probe) throw new Error('probe 需要 --probe <id>（当前支持 V-04 / V-05）');
    const width = flags.width ? Number(flags.width) : undefined;
    const height = flags.height ? Number(flags.height) : undefined;
    if (width !== undefined && (!Number.isFinite(width) || width <= 0)) throw new Error('--width 必须是正数');
    if (height !== undefined && (!Number.isFinite(height) || height <= 0)) throw new Error('--height 必须是正数');
    const surface = JSON.parse(readFileSync(resolve(process.cwd(), flags.surface), 'utf-8'));
    const report = await runProbe({
      target: flags.target,
      surface,
      probeId: flags.probe,
      ...(width ? { width } : {}),
      ...(height ? { height } : {}),
    });
    const text = JSON.stringify(report, null, 2) + '\n';
    if (flags.out) {
      writeOut(flags.out, text);
      const mustPass = report.summary?.mustPass || { checks: 0, passed: 0, failed: 0 };
      console.log(
        `${report.probe?.id || flags.probe} → ${report.verdict}（档 ${report.tier ?? '-'}，目标 ${report.summary.matchedTargets}/${report.summary.targets}，必须过 ${mustPass.passed}/${mustPass.checks}，可商议 ${report.summary.advisories ?? 0}，具名建议 ${report.summary.improvements}）`,
      );
      if (report.errors?.length) console.log(`原因：${report.errors.join('；')}`);
      for (const advisory of report.advisories || []) {
        console.log(`  ${advisory.id} [可商议/${advisory.decision?.status || 'pending'}]  ${advisory.summary}`);
      }
      for (const improvement of report.improvements || []) {
        console.log(`  ${improvement.id}  ${improvement.change}`);
      }
    } else {
      process.stdout.write(text);
    }
    if (report.verdict === 'must-pass') process.exitCode = 1;
    else if (report.verdict === 'incomplete') process.exitCode = 2;
    return;
  }

  throw new Error(`未知子命令：${cmd}`);
}

main().catch((err) => {
  console.error('ERROR:', err.message);
  process.exit(1);
});