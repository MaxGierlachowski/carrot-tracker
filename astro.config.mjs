// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';

// https://astro.build/config
export default defineConfig({
  site: 'https://carrot-tracker.app', // Update with your actual domain
  
  // Enable server-side rendering for authentication support
  // 'server' mode renders pages on-demand, required for middleware and cookies
  output: 'server',
  
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'viewport',
  },

  vite: {
    plugins: [tailwindcss()],
  },

  integrations: [react()],
});