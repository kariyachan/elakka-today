import { describe, expect, it } from 'vitest';
import { alertCoreScript, precacheList, serviceWorker } from '../../vite.pwa';
import { isIosSafari } from './index';

describe('service worker price alerts', () => {
  it('compiles the shared alert rules into a self-contained script', async () => {
    const script = await alertCoreScript(process.cwd());
    expect(script).toMatch(/var AlertCore = /);
    expect(script).not.toMatch(/^\s*(import|export)\s/m);
    const sw = serviceWorker('test', '/elakka-today/', ['index.html'], script);
    expect(sw).toContain("self.addEventListener('periodicsync'");
    expect(sw).toContain('const SETTINGS = "elakka-settings"');
    expect(sw).toContain('[PRECACHE, RUNTIME, DATA, SETTINGS]'); // the alert survives new builds
  });
});

describe('precacheList', () => {
  it('keeps the app shell and leaves data, fonts and per-build files to runtime', () => {
    const files = ['index.html', '404.html', 'sw.js', 'version.json', 'manifest.webmanifest', 'favicon.svg', 'assets/index-abc.js', 'assets/index-abc.css', 'assets/inter-latin.woff2', 'data/auctions.json', 'icons/icon-192.png'];
    expect(precacheList(files)).toEqual(['index.html', 'manifest.webmanifest', 'favicon.svg', 'assets/index-abc.js', 'assets/index-abc.css', 'icons/icon-192.png']);
  });
});

describe('isIosSafari', () => {
  it('spots iPhone Safari but not other iOS browsers or Android', () => {
    expect(isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1')).toBe(true);
    expect(isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) CriOS/120.0 Mobile/15E148 Safari/604.1')).toBe(false);
    expect(isIosSafari('Mozilla/5.0 (Linux; Android 14) Chrome/120.0 Mobile Safari/537.36')).toBe(false);
  });
});
