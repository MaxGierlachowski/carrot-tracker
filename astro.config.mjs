// @ts-check
import { existsSync } from "node:fs";

import node from "@astrojs/node";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { AstroPWAIntegration } from "@vite-pwa/astro";
import { defineConfig } from "astro/config";

// Server code reads its configuration from process.env at runtime (see
// src/server/env.ts): since Astro 6, import.meta.env is inlined at build time,
// so secrets must not go through it. The dev server does not put .env into
// process.env, so load it here. Variables already set in the shell win, and
// production has no .env, so there this is a no-op.
if (existsSync(".env")) process.loadEnvFile(".env");

/**
 * Hosts this app is served from, as Astro remote patterns. A bare hostname
 * leaves protocol and port unconstrained; `**.` matches any subdomain, which
 * is what preview deployments get.
 *
 * Read at build time, so overriding it needs the value present during
 * `docker build` (the Dockerfile takes it as a build argument).
 */
// A blank value counts as unset: an unset Docker build argument arrives as "",
// and treating that as a real list would leave no allowed host at all.
const allowedDomains = (
  process.env.ALLOWED_HOSTS?.trim() || "localhost,127.0.0.1,**.hosting.home.mxgi.io"
)
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean)
  .map((hostname) => ({ hostname }));

// https://astro.build/config
export default defineConfig({
  site: "https://carrot-tracker.app", // Update with your actual domain

  // Enable server-side rendering for authentication support
  // 'server' mode renders pages on-demand, required for middleware and cookies
  output: "server",

  // Cross-site request protection for form-encoded, multipart and body-less
  // mutations. JSON fetches from the app's own islands are unaffected.
  //
  // `allowedDomains` is not optional in a deployment behind a reverse proxy.
  // Astro validates the incoming Host against it, and with the list empty it
  // validates nothing and falls back to "localhost": every origin check then
  // compares the browser's real origin against `https://localhost` and fails,
  // so sign-out, the statement upload and every DELETE answer 403. The dev
  // server builds its URL differently, which is why this only ever appears in
  // production.
  security: {
    checkOrigin: true,
    allowedDomains,
  },

  // Node adapter for Docker deployment
  adapter: node({
    mode: "standalone",
  }),

  // Server configuration for Docker - listen on all interfaces
  server: {
    host: "0.0.0.0",
    port: 4321,
  },

  prefetch: {
    prefetchAll: true,
    defaultStrategy: "viewport",
  },

  vite: {
    plugins: [tailwindcss()],
  },

  integrations: [
    react(),
    AstroPWAIntegration({
      // Use 'generateSW' strategy for auto-generated service worker
      strategies: "generateSW",
      registerType: "autoUpdate",

      // Manifest configuration
      manifest: {
        name: "Carrot Tracker",
        short_name: "Carrot",
        description: "Personal finance tracker for expenses and income",
        // theme_color matches the light-mode app background. The JS in BaseLayout
        // updates the <meta name="theme-color"> dynamically for dark mode.
        theme_color: "#fafafa",
        background_color: "#fafafa",
        // standalone: keeps status bar and navigation bar visible.
        // We achieve the edge-to-edge look via viewport-fit=cover + gradient overlays
        // in CSS rather than hiding bars with "fullscreen".
        display: "standalone",
        start_url: "/dashboard",
        scope: "/",
        orientation: "portrait-primary",
        icons: [
          {
            src: "/icons/icon-72x72.png",
            sizes: "72x72",
            type: "image/png",
          },
          {
            src: "/icons/icon-96x96.png",
            sizes: "96x96",
            type: "image/png",
          },
          {
            src: "/icons/icon-128x128.png",
            sizes: "128x128",
            type: "image/png",
          },
          {
            src: "/icons/icon-144x144.png",
            sizes: "144x144",
            type: "image/png",
          },
          {
            src: "/icons/icon-152x152.png",
            sizes: "152x152",
            type: "image/png",
          },
          {
            src: "/icons/icon-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icons/icon-384x384.png",
            sizes: "384x384",
            type: "image/png",
          },
          {
            src: "/icons/icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/icons/icon-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },

      // Workbox configuration for the generated service worker
      generateSW: {
        // Cache app shell and static assets
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff,woff2}"],

        // Navigation fallback is null since we have SSR auth routes
        navigateFallback: null,

        // Cache runtime routes
        runtimeCaching: [
          {
            // Never cache API responses: they are per-user, and a cached copy
            // could be served to whoever signs in next on a shared device.
            urlPattern: /^\/api\//,
            handler: "NetworkOnly",
          },
          {
            // Cache fonts with cache-first strategy
            urlPattern: /^https:\/\/fonts\./,
            handler: "CacheFirst",
            options: {
              cacheName: "fonts-cache",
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
