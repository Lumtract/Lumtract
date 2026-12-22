import type { Preview } from '@storybook/nextjs';
import { useEffect } from 'react';
import '../app/globals.css';
import '../src/design/lumtact-tokens.css';
import '../src/design/lumtact-sessions.css';
import '../src/design/lumtact.css';
import './preview.css';
import { DesignContextRoot } from '../src/design/DesignContextRoot';

export const globalTypes = {
  theme: {
    name: 'Theme',
    description: 'Lumtact 主题 token',
    toolbar: {
      icon: 'mirror',
      items: [
        { value: 'dark', title: 'Dark（默认）' },
        { value: 'light', title: 'Light' },
      ],
      dynamicTitle: true,
    },
  },
};

const preview: Preview = {
  decorators: [
    (Story, context) => {
      const theme = context.globals.theme === 'light' ? 'light' : 'dark';
      useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
      }, [theme]);
      return (
        <>
          <DesignContextRoot />
          <Story />
        </>
      );
    },
  ],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
};

export default preview;