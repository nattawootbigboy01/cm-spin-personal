import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:http';
import { chromium } from 'playwright';

const root = process.cwd();
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.css': 'text/css; charset=utf-8'
};
const server = createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep) && file !== path.join(root, 'index.html')) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
const origin = `http://127.0.0.1:${address.port}`;
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });

  // Create a record and verify dashboard counters.
  await page.locator('#url').fill('https://www.facebook.com/share/example-one/');
  await page.locator('#nickname').fill('=1+1');
  await page.locator('#memo').fill('<img src=x onerror=alert(1)>');
  await page.locator('#linkForm button[type=submit]').click();
  await page.getByText('1', { exact: true }).first().waitFor();
  assert.equal(await page.locator('#total').textContent(), '1');
  assert.equal(await page.locator('#list img').count(), 0, 'User text must be escaped, not rendered as HTML');

  // Normalized duplicates must be rejected.
  await page.locator('#url').fill('https://www.facebook.com/share/example-one/?fbclid=tracking');
  await page.locator('#linkForm button[type=submit]').click();
  assert.equal(await page.locator('#total').textContent(), '1');
  assert.match(await page.locator('#toast').textContent(), /มีอยู่ในรายการแล้ว/);

  // Bulk import adds valid URLs once and skips invalid/duplicate lines.
  await page.locator('#bulkUrls').fill([
    'https://www.facebook.com/share/example-two/',
    'https://www.facebook.com/share/example-one/?utm_source=test',
    'not-a-url'
  ].join('\n'));
  await page.locator('#bulkAdd').click();
  assert.equal(await page.locator('#total').textContent(), '2');
  assert.match(await page.locator('#toast').textContent(), /เพิ่ม 1 · ซ้ำ 1 · ไม่ถูกต้อง 1/);

  // Search, edit, and status transition.
  await page.locator('#search').fill('example-two');
  assert.equal(await page.locator('.item').count(), 1);
  await page.locator('#search').fill('');
  const first = page.locator('.item').filter({ hasText: '=1+1' });
  await first.locator('[data-act=edit]').click();
  await page.locator('#nickname').fill('First record');
  await page.locator('#linkForm button[type=submit]').click();
  const edited = page.locator('.item').filter({ hasText: 'First record' });
  await edited.locator('[data-act=next]').click();
  assert.equal(await page.locator('#working').textContent(), '1');

  // CSV export must neutralize formula-like cells.
  const second = page.locator('.item').filter({ hasText: 'example-two' });
  await second.locator('[data-act=edit]').click();
  await page.locator('#nickname').fill('=2+2');
  await page.locator('#linkForm button[type=submit]').click();
  const csvDownloadPromise = page.waitForEvent('download');
  await page.locator('#csvBtn').click();
  const csvDownload = await csvDownloadPromise;
  const csvPath = await csvDownload.path();
  const csv = fs.readFileSync(csvPath, 'utf8');
  assert.match(csv, /'=2\+2/, 'CSV formula prefixes must be neutralized');

  // JSON backup export and import round-trip.
  const jsonDownloadPromise = page.waitForEvent('download');
  await page.locator('#exportBtn').click();
  const jsonDownload = await jsonDownloadPromise;
  const jsonPath = await jsonDownload.path();
  const backup = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  assert.equal(backup.records.length, 2);

  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#importFile').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup))
  });
  await page.waitForFunction(() => document.querySelector('#total').textContent === '2');
  assert.equal(await page.locator('#total').textContent(), '2');

  // Copy all currently visible URLs.
  await page.locator('#copyVisibleBtn').click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(copied, /example-one/);
  assert.match(copied, /example-two/);

  // Simulate storage quota exhaustion: no saved data is lost and bulk input remains.
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    window.__restoreStorage = () => { Storage.prototype.setItem = original; };
    Storage.prototype.setItem = function(key, value) {
      if (key === 'cm_spin_personal_v1') throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.locator('#bulkUrls').fill('https://www.facebook.com/share/example-three/');
  await page.locator('#bulkAdd').click();
  assert.equal(await page.locator('#total').textContent(), '2');
  assert.match(await page.locator('#bulkUrls').inputValue(), /example-three/);
  await page.evaluate(() => window.__restoreStorage());

  // Retry, delete, and restore the deleted record from the previous snapshot.
  await page.locator('#bulkAdd').click();
  assert.equal(await page.locator('#total').textContent(), '3');
  const third = page.locator('.item').filter({ hasText: 'example-three' });
  page.once('dialog', dialog => dialog.accept());
  await third.locator('[data-act=delete]').click();
  assert.equal(await page.locator('#total').textContent(), '2');
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#restoreBtn').click();
  assert.equal(await page.locator('#total').textContent(), '3');

  // Reload persistence and offline app-shell fallback.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 });
  assert.equal(await page.locator('#total').textContent(), '3');
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('h1').waitFor();
  assert.equal(await page.locator('#total').textContent(), '3');
  await context.setOffline(false);

  assert.deepEqual(errors, [], 'Browser must not report uncaught page errors');
  console.log('Browser smoke tests passed: create, duplicate, bulk import, search, edit, status, XSS escaping, CSV, JSON round-trip, restore, persistence, offline fallback.');
  await context.close();
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
