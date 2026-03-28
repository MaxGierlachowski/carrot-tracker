// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';

import node from '@astrojs/node';

// https://astro.build/config
export default defineConfig({
  site: 'https://carrot-tracker.app', // Update with your actual domain

  // Enable server-side rendering for authentication support
  // 'server' mode renders pages on-demand, required for middleware and cookies
  output: 'server',

  // Node adapter for Docker deployment
  adapter: node({
    mode: 'standalone'
  }),

  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'viewport',
  },

  vite: {
    plugins: [tailwindcss()],
  },

  integrations: [react()],
});