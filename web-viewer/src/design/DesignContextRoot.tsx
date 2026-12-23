'use client';

import { useEffect } from 'react';
import {
  CONTEXT_COLOR_TARGETS,
  CONTEXT_TOKEN_NAMES,
  resolveContextTokens,
} from './context-tokens';
import type { ContextColorName } from './context-tokens';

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

export function DesignContextRoot() {
  useEffect(() => {
    const root = document.documentElement;
    const mqContrast = window.matchMedia('(prefers-contrast: more)');
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mqCoarse = window.matchMedia('(pointer: coarse)');

    const apply = () => {
      // 先撤掉本组件的覆盖，让 getComputedStyle 读到当前主题的真实 token。
      for (const name of CONTEXT_TOKEN_NAMES) root.style.removeProperty(name);
      const cs = getComputedStyle(root);

      const appearance = root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      const rootFontPx = parseFloat(cs.fontSize);
      const background = cs.getPropertyValue('--bg-surface').trim();
      const seeds: Partial<Record<ContextColorName, string>> = {};
      for (const [name] of CONTEXT_COLOR_TARGETS) {
        const value = cs.getPropertyValue(name).trim();
        if (value) seeds[name] = value;
      }

      const solved = resolveContextTokens({
        context: {
          appearance,
          contrast: mqContrast.matches ? 'more' : 'standard',
          reducedMotion: mqMotion.matches,
          inputModality: mqCoarse.matches ? 'touch' : 'pointer',
        },
        rootFontSizePx: rootFontPx,
        colors: { background, seeds },
      });

      for (const [name, value] of Object.entries(solved.cssVars)) {
        root.style.setProperty(name, value);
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
      for (const name of CONTEXT_TOKEN_NAMES) root.style.removeProperty(name);
    };
  }, []);

  return null;
}