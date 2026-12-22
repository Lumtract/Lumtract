'use client';

import { useEffect } from 'react';
import {
  resolveDesignContext,
  resolveTargetSize,
  resolveTextScale,
  solveForeground,
} from './generative.mjs';

/**
 * Lumtract · 运行时上下文入口
 * ────────────────────────────────────────────────────────
 * 原则只有在「别处会读」时才算被消费。本组件把系统/用户上下文
 * 解析成 CSS 变量，组件样式直接消费，而不是每个组件各自写媒体查询：
 *
 *   prefers-contrast / prefers-reduced-motion / pointer / 主题 / 根字号
 *     → resolveDesignContext
 *     → --lumtract-text-scale   （字体角色随用户尺度缩放）
 *     → --hit-min               （P-010 边界求解）
 *     → --text-* / --line-*     （增强对比时由 solveForeground 求解）
 *
 * 默认上下文下不改变任何现有值；求解失败（unresolved）保留原 token 回退。
 */

const COLOR_TARGETS = [
  ['--text-1', 'text'],
  ['--text-2', 'text'],
  ['--line', 'nonText'],
  ['--line-strong', 'nonText'],
] as const;

const RUNTIME_VARS = [
  '--lumtract-text-scale',
  '--hit-min',
  ...COLOR_TARGETS.map(([name]) => name),
] as const;

export function DesignContextRoot() {
  useEffect(() => {
    const root = document.documentElement;
    const mqContrast = window.matchMedia('(prefers-contrast: more)');
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mqCoarse = window.matchMedia('(pointer: coarse)');

    const apply = () => {
      // 先撤掉本组件的覆盖，让 getComputedStyle 读到当前主题的真实 token。
      for (const name of RUNTIME_VARS) root.style.removeProperty(name);
      const cs = getComputedStyle(root);

      const appearance = root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      const rootFontPx = parseFloat(cs.fontSize);
      const scale = resolveTextScale(rootFontPx);
      const textScale = scale.status === 'resolved' && scale.value ? scale.value : 1;

      const context = resolveDesignContext({
        appearance,
        contrast: mqContrast.matches ? 'more' : 'standard',
        reducedMotion: mqMotion.matches,
        textScale,
        inputModality: mqCoarse.matches ? 'touch' : 'pointer',
      });

      root.style.setProperty('--lumtract-text-scale', String(context.textScale));

      const target = resolveTargetSize(context);
      if (target.status === 'resolved' && typeof target.valuePx === 'number') {
        root.style.setProperty('--hit-min', `${target.valuePx}px`);
      }

      if (context.contrast === 'more') {
        const background = cs.getPropertyValue('--bg-surface').trim();
        if (background) {
          for (const [name, role] of COLOR_TARGETS) {
            const seed = cs.getPropertyValue(name).trim();
            if (!seed) continue;
            const solved = solveForeground({
              background,
              seed,
              role,
              context,
            });
            if (solved.status === 'resolved' && solved.value) {
              root.style.setProperty(name, solved.value);
            }
          }
        }
      }
    };

    const observer = new MutationObserver(apply);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme', 'class'] });

    apply();
    mqContrast.addEventListener('change', apply);
    mqMotion.addEventListener('change', apply);
    mqCoarse.addEventListener('change', apply);

    return () => {
      observer.disconnect();
      mqContrast.removeEventListener('change', apply);
      mqMotion.removeEventListener('change', apply);
      mqCoarse.removeEventListener('change', apply);
      for (const name of RUNTIME_VARS) root.style.removeProperty(name);
    };
  }, []);

  return null;
}