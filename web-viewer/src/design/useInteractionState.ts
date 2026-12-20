'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * 瞬时交互状态协议（IX-03）
 * ────────────────────────────────────────────────────────
 * 逻辑层裁决唯一瞬时态，CSS 只消费 `[data-state]`：
 *   focus > active > hover > default
 *
 * disabled / busy 不参与瞬时状态栈：它们走原生 `disabled`、
 * `aria-disabled`、`aria-busy`，并把 data-state 固定为 default。
 * 这样「能不能操作」由语义属性表达，「现在处于什么交互」由 data-state 表达，
 * 两者不互相污染。
 */

export type InteractionState = 'default' | 'hover' | 'active' | 'focus';

export interface InteractionStateFlags {
  disabled?: boolean;
  busy?: boolean;
  focus?: boolean;
  active?: boolean;
  hover?: boolean;
}

/** 纯函数裁决：单测覆盖优先级，不依赖 DOM */
export function resolveInteractionState({
  disabled = false,
  busy = false,
  focus = false,
  active = false,
  hover = false,
}: InteractionStateFlags): InteractionState {
  if (disabled || busy) return 'default';
  if (focus) return 'focus';
  if (active) return 'active';
  if (hover) return 'hover';
  return 'default';
}

export interface UseInteractionStateOptions {
  disabled?: boolean;
  busy?: boolean;
}

export interface UseInteractionStateResult<T extends HTMLElement> {
  state: InteractionState;
  /** 挂到目标元素上的 ref callback（可与其他 ref 组合） */
  setRef: (node: T | null) => void;
}

interface Flags {
  focus: boolean;
  active: boolean;
  hover: boolean;
}

export function useInteractionState<T extends HTMLElement = HTMLElement>({
  disabled = false,
  busy = false,
}: UseInteractionStateOptions = {}): UseInteractionStateResult<T> {
  const [node, setNode] = useState<T | null>(null);
  const [flags, setFlags] = useState<Flags>({
    focus: false,
    active: false,
    hover: false,
  });

  const setRef = useCallback((el: T | null) => setNode(el), []);

  useEffect(() => {
    if (!node) return;

    const setFlag = (key: keyof Flags, value: boolean) => {
      setFlags((prev) => (prev[key] === value ? prev : { ...prev, [key]: value }));
    };

    const hoverCapable = () => {
      if (typeof window === 'undefined') return false;
      return window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
    };

    const onPointerEnter = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (hoverCapable()) setFlag('hover', true);
    };
    const onPointerLeave = () => setFlag('hover', false);
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      setFlag('active', true);
    };
    const clearActive = () => setFlag('active', false);
    const onFocus = () => {
      let focusVisible = true;
      try {
        focusVisible = node.matches(':focus-visible');
      } catch {
        // 旧引擎不支持 :focus-visible 时退化为显示焦点外环
      }
      if (focusVisible) setFlag('focus', true);
    };
    const onBlur = () => {
      setFlag('focus', false);
      setFlag('active', false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') setFlag('active', true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') setFlag('active', false);
    };
    const onWindowBlur = () => {
      setFlag('active', false);
      setFlag('hover', false);
    };

    node.addEventListener('pointerenter', onPointerEnter);
    node.addEventListener('pointerleave', onPointerLeave);
    node.addEventListener('pointerdown', onPointerDown);
    node.addEventListener('focus', onFocus);
    node.addEventListener('blur', onBlur);
    node.addEventListener('keydown', onKeyDown);
    node.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerup', clearActive);
    window.addEventListener('pointercancel', clearActive);
    window.addEventListener('blur', onWindowBlur);

    return () => {
      node.removeEventListener('pointerenter', onPointerEnter);
      node.removeEventListener('pointerleave', onPointerLeave);
      node.removeEventListener('pointerdown', onPointerDown);
      node.removeEventListener('focus', onFocus);
      node.removeEventListener('blur', onBlur);
      node.removeEventListener('keydown', onKeyDown);
      node.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerup', clearActive);
      window.removeEventListener('pointercancel', clearActive);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [node]);

  return {
    state: resolveInteractionState({ disabled, busy, ...flags }),
    setRef,
  };
}