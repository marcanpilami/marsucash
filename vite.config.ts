import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

/** The app only ever talks to its own origin. Not applied in dev, where Vite needs inline scripts. */
const contentSecurityPolicy = [
  "default-src 'none'",
  "script-src 'self'",
  "worker-src 'self'",
  "connect-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const csp: Plugin = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy },
      injectTo: 'head-prepend',
    },
  ],
};

/** Keeps the app itself on the device, so that it opens offline. Accounting data is not handled here. */
const pwa = VitePWA({
  registerType: 'prompt',
  injectRegister: false, // done by UpdateNotice.svelte
  workbox: { globPatterns: ['**/*.{html,js,css,svg,png}'], cleanupOutdatedCaches: true },
  manifest: {
    name: 'Marsucash',
    short_name: 'Marsucash',
    description: 'Rapports GnuCash en lecture seule',
    lang: 'fr',
    // Relative, because the site may be served from a sub-folder
    id: './',
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#f9f9f9',
    theme_color: '#f9f9f9',
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
});

export default defineConfig({
  base: './', // GitHub Pages serves the site from a sub-folder
  plugins: [svelte(), csp, pwa],
  // ECharts alone weighs about 500 kB (170 kB compressed). It is cached after the first visit.
  build: { target: 'safari16.4', chunkSizeWarningLimit: 800 },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
});
