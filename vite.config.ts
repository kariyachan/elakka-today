import { copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createRefreshHandler, createRefresher } from './server/refresh.mjs';

/**
 * Dev-server version of the production /api/refresh endpoint, so "Check now" works in
 * `npm run dev`. Automatic 20-minute checks are off in development unless LIVE_FETCH=on.
 */
function refreshApi(): Plugin {
  return {
    name: 'elakka-refresh-api',
    configureServer(server) {
      const refresher = createRefresher({
        dataDir: fileURLToPath(new URL('./public/data', import.meta.url)),
        auto: process.env.LIVE_FETCH === 'on',
      });
      refresher.start();
      const handle = createRefreshHandler(refresher);
      server.middlewares.use('/api/refresh', (req, res) => {
        void handle(req, res);
      });
      server.httpServer?.on('close', () => refresher.stop());
    },
  };
}

/**
 * GitHub Pages serves unknown paths with 404.html. A copy of index.html there lets
 * deep links such as /history load the app, which then routes on the client.
 */
function spaFallback404(): Plugin {
  let outDir = '';
  return {
    name: 'elakka-spa-404',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      await copyFile(path.join(outDir, 'index.html'), path.join(outDir, '404.html'));
    },
  };
}

/** Base path the site is served from: "/" normally, "/<repo>/" on GitHub Pages (set VITE_BASE). */
function basePath(): string {
  const raw = process.env.VITE_BASE?.trim() || '/';
  if (!/^\/[\w./-]*$/.test(raw)) throw new Error(`VITE_BASE must be a path like /my-repo/, got "${raw}"`);
  return raw.endsWith('/') ? raw : `${raw}/`;
}

export default defineConfig({
  base: basePath(),
  plugins: [react(), tailwindcss(), refreshApi(), spaFallback404()],
  server: {
    // Data files change during checks; the app reloads them itself, so don't full-reload the page.
    watch: { ignored: ['**/public/data/**'] },
  },
  build: {
    rollupOptions: {
      output: {
        // Separate vendor chunks so app updates don't invalidate cached libraries.
        manualChunks: {
          echarts: ['echarts/core', 'echarts/charts', 'echarts/components', 'echarts/renderers'],
          react: ['react', 'react-dom', 'react-router-dom'],
        },
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs', 'server/**/*.test.mjs'],
  },
});
