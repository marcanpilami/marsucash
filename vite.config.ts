import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Plugin } from 'vite';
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

export default defineConfig({
  base: './', // GitHub Pages serves the site from a sub-folder
  plugins: [svelte(), csp],
  // ECharts alone weighs about 500 kB (170 kB compressed). It is cached after the first visit.
  build: { target: 'safari16.4', chunkSizeWarningLimit: 800 },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
});
