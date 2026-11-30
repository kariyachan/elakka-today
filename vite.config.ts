import { copyFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createRefreshHandler, createRefresher } from './server/refresh.mjs';
import { pwa } from './vite.pwa';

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

/**
 * Identifies this build. On GitHub Actions it includes the commit; locally, a timestamp.
 * Baked into the app as __BUILD_ID__ and written to version.json, which open pages poll
 * to notice when a newer build has been deployed.
 */
const BUILD_TIME = new Date().toISOString();
const BUILD_ID = `${process.env.GITHUB_SHA?.slice(0, 7) ?? 'local'}-${BUILD_TIME.replace(/\D/g, '').slice(0, 14)}`;

function versionFile(): Plugin {
  let outDir = '';
  return {
    name: 'elakka-version-file',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const body = { buildId: BUILD_ID, builtAt: BUILD_TIME, commit: process.env.GITHUB_SHA ?? null };
      await writeFile(path.join(outDir, 'version.json'), `${JSON.stringify(body)}\n`, 'utf8');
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
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
    __BUILD_TIME__: JSON.stringify(BUILD_TIME),
  },
  plugins: [react(), tailwindcss(), refreshApi(), versionFile(), pwa({ buildId: BUILD_ID }), spaFallback404()],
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
