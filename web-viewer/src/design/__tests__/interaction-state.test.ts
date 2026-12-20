import { describe, it, expect } from 'vitest';
import { resolveInteractionState } from '../useInteractionState';

/**
 * IX-03 瞬时状态协议：单状态优先级栈
 * 逻辑层是唯一裁决者；CSS 不得再用多伪类叠加抢裁决权。
 */
describe('resolveInteractionState', () => {
  it('无交互 → default', () => {
    expect(resolveInteractionState({})).toBe('default');
  });

  it('优先级：focus > active > hover > default', () => {
    expect(
      resolveInteractionState({ focus: true, active: true, hover: true }),
    ).toBe('focus');
    expect(resolveInteractionState({ active: true, hover: true })).toBe('active');
    expect(resolveInteractionState({ hover: true })).toBe('hover');
  });

  it('disabled 固定回 default，压过所有瞬时态', () => {
    expect(
      resolveInteractionState({
        disabled: true,
        focus: true,
        active: true,
        hover: true,
      }),
    ).toBe('default');
  });

  it('busy 固定回 default，压过所有瞬时态', () => {
    expect(
      resolveInteractionState({
        busy: true,
        focus: true,
        active: true,
        hover: true,
      }),
    ).toBe('default');
  });
});