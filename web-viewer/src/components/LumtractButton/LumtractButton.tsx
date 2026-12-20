import React from 'react';

interface ButtonProps {
  mode?: 'solid' | 'glass' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
}

/**
 * LumtractButton · Storybook 视觉实验组件（legacy）
 * ────────────────────────────────────────────────────────
 * 不是公开 API（未在 components/index.ts 导出）；新界面交互基准请用 WaveButton。
 * 状态实现（对齐 feedback-and-states.md）：
 * - 热区：min-h 走 --hit-min（44px），不靠缩小尺寸换密度
 * - focus-visible：2px 外环 + offset（不再 outline: none）
 * - hover：Tailwind v4 默认只在可悬停设备生效
 * - active：仅 motion-safe 缩放；reduced-motion 下不位移
 * TODO: [DEBT] 尚未迁入 data-state 协议（IX-03），当前使用 CSS 伪类作为降级路径
 */
export const LumtractButton = ({
  mode = 'solid',
  size = 'md',
  children,
  onClick,
  disabled = false,
  type = 'button',
}: ButtonProps) => {
  const base =
    'relative inline-flex items-center justify-center min-h-[var(--hit-min)] rounded-xl font-semibold ' +
    'transition-[background-color,border-color,color,box-shadow,transform] duration-200 ' +
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-300 ' +
    'disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none';

  const active = disabled ? '' : 'motion-safe:active:scale-95';

  const styles = {
    // Solid: 高能凝聚态
    solid:
      'bg-blue-500 text-white shadow-[0_0_15px_rgba(59,130,246,0.5)] hover:bg-blue-400 hover:shadow-[0_0_25px_rgba(59,130,246,0.6)] border border-blue-400',

    // Glass: 丁达尔效应 - 模拟光束穿过水体
    glass:
      'bg-blue-500/10 backdrop-blur-md text-white border border-white/10 shadow-[0_0_10px_rgba(255,255,255,0.1)] hover:bg-blue-500/20 hover:shadow-[0_0_20px_rgba(59,130,246,0.4)] hover:border-white/30',

    // Ghost: 能量离散态
    ghost:
      'text-blue-50 hover:text-white hover:bg-blue-500/15 hover:shadow-[0_0_15px_rgba(59,130,246,0.2)]',
  };

  const sizes = {
    sm: 'px-4 py-1.5 text-sm',
    md: 'px-6 py-2.5 text-base',
    lg: 'px-8 py-3 text-lg',
  };

  return (
    <button
      type={type}
      disabled={disabled}
      className={`${base} ${styles[mode]} ${sizes[size]} ${active}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
};