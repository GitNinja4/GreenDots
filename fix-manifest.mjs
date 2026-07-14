/**
 * fix-manifest.mjs
 *
 * CRXJS beta.26 writes dist/manifest.json asynchronously after the Vite
 * process exits, so a simple post-build script races against it and loses.
 *
 * This script:
 *   1. Patches the manifest immediately (catches the case where CRXJS already
 *      finished writing before we start).
 *   2. Watches the file for further writes and re-patches if needed.
 *   3. Exits once the manifest has been stable (no rewrites) for 3 seconds.
 */

import { readFileSync, writeFileSync, readdirSync, watchFile, unwatchFile } from 'fs';
import { join } from 'path';

const distDir    = new URL('./dist', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const assetsDir  = join(distDir, 'assets');
const manifestPath = join(distDir, 'manifest.json');

// ── Asset discovery ────────────────────────────────────────────────────────

function discoverAssets() {
  const assets = readdirSync(assetsDir);

  const find = (prefix) => {
    const m = assets.find(f => f.startsWith(prefix) && f.endsWith('.js') && !f.endsWith('.map'));
    if (!m) throw new Error(`fix-manifest: no asset for prefix "${prefix}"`);
    return `assets/${m}`;
  };

  const findRe = (re) => {
    const m = assets.find(f => re.test(f) && f.endsWith('.js') && !f.endsWith('.map'));
    if (!m) throw new Error(`fix-manifest: no asset matching ${re}`);
    return `assets/${m}`;
  };

  return {
    leetcodeLoader:   find('leetcode.ts-loader-'),
    gfgLoader:        find('gfg.ts-loader-'),
    hackerrankLoader: find('hackerrank.ts-loader-'),
    baseContent:      find('base-content-'),
    leetcodeScript:   findRe(/^leetcode\.ts-(?!loader)/),
    gfgScript:        findRe(/^gfg\.ts-(?!loader)/),
    hackerrankScript: findRe(/^hackerrank\.ts-(?!loader)/),
  };
}

// ── Patch function ─────────────────────────────────────────────────────────

function patch(a) {
  let mf;
  try { mf = JSON.parse(readFileSync(manifestPath, 'utf8')); }
  catch { return false; }

  // Check if already patched with current hashes
  const currentLoaders = (mf.content_scripts ?? []).map(s => s.js?.[0]);
  if (currentLoaders[0] === a.leetcodeLoader &&
      currentLoaders[1] === a.gfgLoader &&
      currentLoaders[2] === a.hackerrankLoader) {
    return false; // already correct, no write needed
  }

  mf.content_scripts = [
    { js: [a.leetcodeLoader],   matches: ['https://leetcode.com/*', 'https://www.leetcode.com/*'], run_at: 'document_idle' },
    { js: [a.gfgLoader],        matches: ['https://www.geeksforgeeks.org/*', 'https://geeksforgeeks.org/*', 'https://practice.geeksforgeeks.org/*'], run_at: 'document_idle' },
    { js: [a.hackerrankLoader], matches: ['https://www.hackerrank.com/*', 'https://hackerrank.com/*'], run_at: 'document_idle' },
  ];

  mf.web_accessible_resources = [
    { matches: ['<all_urls>'], resources: ['assets/*'], use_dynamic_url: false },
    { matches: ['https://leetcode.com/*', 'https://www.leetcode.com/*'],
      resources: [a.baseContent, `${a.baseContent}.map`, a.leetcodeScript, `${a.leetcodeScript}.map`], use_dynamic_url: false },
    { matches: ['https://geeksforgeeks.org/*', 'https://practice.geeksforgeeks.org/*', 'https://www.geeksforgeeks.org/*'],
      resources: [a.baseContent, `${a.baseContent}.map`, a.gfgScript, `${a.gfgScript}.map`], use_dynamic_url: false },
    { matches: ['https://hackerrank.com/*', 'https://www.hackerrank.com/*'],
      resources: [a.baseContent, `${a.baseContent}.map`, a.hackerrankScript, `${a.hackerrankScript}.map`], use_dynamic_url: false },
  ];

  writeFileSync(manifestPath, JSON.stringify(mf, null, 2));
  return true;
}

// ── Main ───────────────────────────────────────────────────────────────────

const assets = discoverAssets();

// Initial patch
const patched = patch(assets);
if (patched) {
  console.log('✅ dist/manifest.json patched (initial)');
} else {
  console.log('✅ dist/manifest.json already correct');
}

console.log(`   LeetCode:   ${assets.leetcodeLoader}`);
console.log(`   GFG:        ${assets.gfgLoader}`);
console.log(`   HackerRank: ${assets.hackerrankLoader}`);

// Watch for CRXJS re-writing the file after us
let stableTimer;

watchFile(manifestPath, { interval: 200 }, () => {
  const wasPatched = patch(assets);
  if (wasPatched) {
    console.log('🔄 Re-patched after CRXJS rewrote manifest');
  }
  // Reset stability timer on every change
  clearTimeout(stableTimer);
  stableTimer = setTimeout(() => {
    unwatchFile(manifestPath);
    console.log('✅ Manifest stable — done.');
    process.exit(0);
  }, 3000);
});

// Also exit after a maximum of 15 seconds regardless
setTimeout(() => {
  // Do one final patch before exit
  patch(assets);
  unwatchFile(manifestPath);
  console.log('✅ Manifest patched (timeout exit).');
  process.exit(0);
}, 15000);
