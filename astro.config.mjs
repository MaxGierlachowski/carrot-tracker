// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';

import node from '@astrojs/node';

import AstroPWA from '@vite-pwa/astro';

// https://astro.build/config
export default defineConfig({
  site: 'https://carrot-tracker.app', // Update with your actual domain

  // Enable server-side rendering for authentication support
  // 'server' mode renders pages on-demand, required for middleware and cookies
  output: 'server',

  // Security configuration - allow same-origin DELETE/PUT/PATCH requests
  // checkOrigin is disabled because:
  // 1. The app uses Supabase JWT-based authentication (secure)
  // 2. All API routes require authentication via middleware
  // 3. The app runs on a single domain with no cross-origin requirements
  security: {
    checkOrigin: false
  },

  // Node adapter for Docker deployment
  adapter: node({
    mode: 'standalone'
  }),

  // Server configuration for Docker - listen on all interfaces
  server: {
    host: '0.0.0.0',
    port: 4321
  },

  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'viewport',
  },

  vite: {
    plugins: [tailwindcss()],
  },

  integrations: [
    react(),
    AstroPWA({
      // Use 'generateSW' strategy for auto-generated service worker
      strategies: 'generateSW',
      registerType: 'autoUpdate',

      // Manifest configuration
      manifest: {
        name: 'Carrot Tracker',
        short_name: 'Carrot',
        description: 'Personal finance tracker for expenses and income',
        // theme_color matches the light-mode app background. The JS in BaseLayout
        // updates the <meta name="theme-color"> dynamically for dark mode.
        theme_color: '#fafafa',
        background_color: '#fafafa',
        // standalone: keeps status bar and navigation bar visible.
        // We achieve the edge-to-edge look via viewport-fit=cover + gradient overlays
        // in CSS rather than hiding bars with "fullscreen".
        display: 'standalone',
        start_url: '/dashboard',
        scope: '/',
        orientation: 'portrait-primary',
        icons: [
          {
            src: '/icons/icon-72x72.png',
            sizes: '72x72',
            type: 'image/png',
          },
          {
            src: '/icons/icon-96x96.png',
            sizes: '96x96',
            type: 'image/png',
          },
          {
            src: '/icons/icon-128x128.png',
            sizes: '128x128',
            type: 'image/png',
          },
          {
            src: '/icons/icon-144x144.png',
            sizes: '144x144',
            type: 'image/png',
          },
          {
            src: '/icons/icon-152x152.png',
            sizes: '152x152',
            type: 'image/png',
          },
          {
            src: '/icons/icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/icon-384x384.png',
            sizes: '384x384',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/icons/icon-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },

      // Workbox configuration for service worker caching
      workbox: {
        // Cache app shell and static assets
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],

        // Navigation fallback is null since we have SSR auth routes
        navigateFallback: null,

        // Cache runtime routes
        runtimeCaching: [
          {
            // Cache API responses with network-first strategy
            urlPattern: /^\/api\//,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 5 * 60, // 5 minutes
              },
              networkTimeoutSeconds: 10,
            },
          },
          {
            // Cache fonts with cache-first strategy
            urlPattern: /^https:\/\/fonts\./,
            handler: 'CacheFirst',
            options: {
              cacheName: 'fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
            },
          },
        ],
      },

      // Dev options
      devOptions: {
        enabled: false, // Disable in dev to avoid confusion
      },
    }),
  ],
});
