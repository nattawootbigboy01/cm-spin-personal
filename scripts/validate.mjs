import fs from 'node:fs';
import assert from 'node:assert/strict';

const html = fs.readFileSync('index.html', 'utf8');
const manifest = JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));
const sw = fs.readFileSync('sw.js', 'utf8');
const exchangeClient = fs.readFileSync('invite-exchange.js', 'utf8');
const functionsBackend = fs.readFileSync('functions/index.js', 'utf8');
const browserTest = fs.readFileSync('tests/browser-smoke.mjs', 'utf8');

assert.match(html, /<!doctype html>/i, 'index.html must have a doctype');
assert.ok(html.includes('<html lang="th">'), 'Thai document language must be set');
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(scriptMatch, 'Application script must exist');
new Function(scriptMatch[1]);
new Function(sw);
new Function(exchangeClient);
new Function(functionsBackend);

const requiredIds = [
  'linkForm','url','bulkUrls','bulkAdd','list','search','filterCategory',
  'filterStatus','sortOrder','exportBtn','csvBtn','importBtn','restoreBtn',
  'copyVisibleBtn','total','pending','working','done','issue',
  'exchangeCard','exchangeState','exchangeOwnUrl','exchangeSubmit','exchangeClaim','exchangeMessage','exchangeReceivedUrl','exchangeOpen'
];
for (const id of requiredIds) {
  assert.ok(html.includes('id="' + id + '"'), 'Missing UI element: ' + id);
}

assert.equal(manifest.display, 'standalone', 'PWA must be installable');
assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2, 'PWA icons missing');
for (const icon of manifest.icons) {
  const file = icon.src.startsWith('./') ? icon.src.slice(2) : icon.src;
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a', file + ' must be PNG');
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const expected = Number.parseInt(icon.sizes, 10);
  assert.equal(width, expected, file + ' width mismatch');
  assert.equal(height, expected, file + ' height mismatch');
}
assert.ok(sw.includes("'./invite-exchange.js'"), 'Invite exchange client must be cached for PWA');
assert.ok(exchangeClient.includes('signInAnonymously'), 'Invite exchange must use anonymous auth');
assert.ok(functionsBackend.includes('exports.submitInvite'), 'Invite submit callable missing');
assert.ok(functionsBackend.includes('exports.claimInvite'), 'Invite claim callable missing');
assert.ok(functionsBackend.includes('exports.markInviteOpened'), 'Invite open tracking callable missing');
assert.ok(sw.includes("const isPage = event.request.mode === 'navigate'"), 'Navigation should use network-first updates');
assert.ok(sw.includes("caches.match('./index.html')"), 'Offline fallback missing');
assert.ok(html.includes('localStorage.setItem(KEY,serialized)'), 'Local save missing');
assert.ok(html.includes('URL ซ้ำจะไม่ถูกนำเข้าทับของเดิม'), 'Import dedupe protection missing');
assert.ok(html.includes('restoreBtn'), 'Previous snapshot recovery missing');
assert.ok(html.includes("if(/^\\s*[=+@-]/.test(s))"), 'CSV formula injection guard must cover whitespace-prefixed formulas');
assert.ok(browserTest.includes('navigator.serviceWorker.controller'), 'Browser test must verify service worker control');
assert.ok(browserTest.includes('setOffline(true)'), 'Browser test must verify offline fallback');
assert.ok(html.includes('lastSavedRecords'), 'Failed storage writes must retain the last saved data');

console.log('CM-SPIN validation passed');
console.log('App JavaScript: syntax OK');
console.log('Service worker: syntax OK');
console.log('PWA manifest and PNG icons: OK');
console.log('Core UI, backup, import, and offline checks: OK');
