import fs from 'node:fs';
import assert from 'node:assert/strict';

const html = fs.readFileSync('index.html', 'utf8');
const manifest = JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));
const sw = fs.readFileSync('sw.js', 'utf8');

assert.match(html, /<!doctype html>/i, 'index.html must have a doctype');
assert.match(html, /<html lang="th">/, 'Thai document language must be set');
const scriptMatch = html.match(/<script>([\\s\\S]*?)<\\/script>/);
assert.ok(scriptMatch, 'Application script must exist');
new Function(scriptMatch[1]);
new Function(sw);

const requiredIds = [
  'linkForm','url','bulkUrls','bulkAdd','list','search','filterCategory',
  'filterStatus','sortOrder','exportBtn','csvBtn','importBtn','restoreBtn',
  'copyVisibleBtn','total','pending','working','done','issue'
];
for (const id of requiredIds) {
  assert.match(html, new RegExp('id="' + id + '"'), 'Missing UI element: ' + id);
}

assert.equal(manifest.display, 'standalone', 'PWA must be installable');
assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2, 'PWA icons missing');
for (const icon of manifest.icons) {
  const bytes = fs.readFileSync(icon.src.replace(/^\\.\\//, ''));
  assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a', icon.src + ' must be PNG');
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  assert.equal(width, Number.parseInt(icon.sizes, 10), icon.src + ' width mismatch');
  assert.equal(height, Number.parseInt(icon.sizes, 10), icon.src + ' height mismatch');
}
assert.match(sw, /const isPage = event\\.request\\.mode === 'navigate'/, 'Navigation should use network-first updates');
assert.match(sw, /caches\\.match\\('\.\/index\\.html'\)/, 'Offline fallback missing');
assert.match(html, /localStorage\\.setItem\\(KEY,JSON\\.stringify\\(records\\)\\)/, 'Local save missing');
assert.match(html, /URL ซ้ำจะไม่ถูกนำเข้าทับของเดิม/, 'Import dedupe protection missing');
assert.match(html, /restoreBtn/, 'Previous snapshot recovery missing');

console.log('CM-SPIN validation passed');
console.log('App JavaScript: syntax OK');
console.log('Service worker: syntax OK');
console.log('PWA manifest and PNG icons: OK');
console.log('Core UI, backup, import, and offline checks: OK');
