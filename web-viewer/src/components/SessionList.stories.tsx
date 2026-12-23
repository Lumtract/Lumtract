import type { Meta, StoryObj } from '@storybook/nextjs';

/**
 * 会话列表（lumtact-sessions.css）走查夹具
 *
 * 覆盖阶段 2 改动的真实样式边界：
 * - 选中项常驻操作区（不依赖 hover）
 * - 未选中项操作区在 hover / focus-within / focus-visible 时出现
 * - 图标按钮 sm 视觉 34px，::after 撑 44px 热区
 * - 键盘焦点可见（2px 外环）
 */
const meta = {
  title: 'Lumtact/06 · Session List 会话列表',
  parameters: {
    docs: {
      description: {
        component:
          '会话索引样式夹具。操作区不得只在 hover 时出现（IX-04 / WCAG 1.4.13）：选中态、键盘焦点与触屏设备均常驻可见。',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

function DemoItem({
  title,
  meta: metaText,
  preview,
  selected = false,
}: {
  title: string;
  meta: string;
  preview: string;
  selected?: boolean;
}) {
  return (
    <div
      className="lumtact-ses__item"
      role="button"
      tabIndex={0}
      aria-selected={selected}
    >
      <div className="lumtact-ses__nm">{title}</div>
      <div className="lumtact-ses__meta">
        <span>{metaText}</span>
        <span className="lumtact-ses__act">
          <button type="button" className="lumtact-btn-icon lumtact-btn-icon--sm" aria-label="重命名会话">
            ✎
          </button>
          <button type="button" className="lumtact-btn-icon lumtact-btn-icon--sm" aria-label="归档会话">
            ▣
          </button>
        </span>
      </div>
      <div className="lumtact-ses__preview">{preview}</div>
    </div>
  );
}

export const Default: Story = {
  render: () => (
    <div style={{ width: 340 }}>
      <div className="lumtact-ses" data-focus-scroll="">
        <div className="lumtact-ses__head">
          <span>会话 · 3</span>
          <button type="button" className="lumtact-btn lumtact-btn--ghost lumtact-btn--sm">
            新对话
          </button>
        </div>
        <DemoItem
          title="水之波光：交互反馈边界"
          meta="14:20 · 12 事件 · ses_8f2a"
          preview="先确认响应上限，再把状态转场拆出去，避免把工程阈值写成生理钻石。"
          selected
        />
        <DemoItem
          title="Cellrix Helix 工作台主题"
          meta="昨天 · 7 事件 · ses_3c91"
          preview="内嵌 WebUI 继承空间/圆角/热区与 data-state 协议，颜色重选。"
        />
        <DemoItem
          title="无标题会话"
          meta="12-18 · 3 事件 · ses_1b07"
          preview="仅移动端可见的输入预览，最多两行。"
        />
      </div>
    </div>
  ),
};