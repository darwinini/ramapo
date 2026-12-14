// npm run verify: checks the files, then opens the page in headless Chrome. No packages, no network.
// The news publishers are answered from made-up stories here, so a slow site of theirs cannot fail our check.
// Optional: node scripts/verify.mjs <folder> checks another checkout of this site.
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';

const root = resolve(process.argv[2] || join(import.meta.dirname, '..'));
const chromePath = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log((ok ? 'ok    ' : 'FAIL  ') + name + (ok || !detail ? '' : ': ' + detail));
};

// Files
const html = readFileSync(join(root, 'index.html'), 'utf8');
for (const file of readdirSync(join(root, 'js'))) {
  const run = spawnSync(process.execPath, ['--check', join(root, 'js', file)], { encoding: 'utf8' });
  check('js/' + file + ' parses', run.status === 0, run.stderr);
}
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
check('ids are unique', new Set(ids).size === ids.length, ids.filter((id, i) => ids.indexOf(id) !== i).join(', '));
const anchors = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]).filter((id) => id !== 'top' && !ids.includes(id));
check('links within the page lead somewhere', !anchors.length, anchors.join(', '));
const files = [...html.matchAll(/(?:src|href|poster|data-thumb|data-full)="(\.\/[^"]+)"/g)].map((m) => m[1]);
const missing = files.filter((file) => !existsSync(join(root, file)));
check('every local file exists', !missing.length, missing.join(', '));
const unsafe = [...html.matchAll(/<a [^>]*target="_blank"[^>]*>/g)].filter((m) => !m[0].includes('noopener'));
check('new-tab links are safe', !unsafe.length);

// Page
if (!existsSync(chromePath)) {
  console.log('FAIL  Chrome not found; set CHROME to its path');
  process.exit(1);
}
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };
const server = createServer((request, response) => {
  const path = resolve(join(root, decodeURIComponent(new URL(request.url, 'http://x').pathname)));
  const file = path === root ? join(root, 'index.html') : path;
  if (!file.startsWith(root + sep) || !existsSync(file)) { response.writeHead(404).end(); return; }
  response.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const home = 'http://127.0.0.1:' + server.address().port + '/';
const profile = mkdtempSync(join(tmpdir(), 'ramapo-verify-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', 'about:blank'], { stdio: 'ignore' });

const madeUpStories = (site, photos) => Array.from({ length: 4 }, (_, i) => ({
  title: { rendered: 'Sample story ' + (i + 1) + ' &amp; <img src=x onerror="window.hacked=1">' },
  excerpt: { rendered: '<p>Sample summary [&hellip;]</p>' },
  link: site + '/sample-' + i + '/',
  date_gmt: '2026-01-0' + (9 - i) + 'T12:00:00',
  _embedded: { 'wp:featuredmedia': [{
    caption: { rendered: i === 0 ? 'Getty Images stock photo' : 'Photo: Sample Person' },
    media_details: { sizes: { m: { width: 768, height: 512, source_url: photos + '/sample.jpg' } } },
  }] },
}));

const openPage = async (port, width, { reduced = false, offline = false, single = false } = {}) => {
  const tab = await (await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' })).json();
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });
  const waiting = new Map();
  const errors = [];
  let count = 0;
  const send = (method, params = {}) => new Promise((done) => { waiting.set(++count, done); socket.send(JSON.stringify({ id: count, method, params })); });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) { waiting.get(message.id)(message.result || {}); waiting.delete(message.id); }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || 'script error');
    if (message.method === 'Fetch.requestPaused') {
      const { requestId, request } = message.params;
      const url = new URL(request.url);
      if (request.url.startsWith(home)) send('Fetch.continueRequest', { requestId });
      else if (offline || !url.pathname.includes('/wp-json/') || (single && url.hostname !== 'www.nadadventist.org')) send('Fetch.failRequest', { requestId, errorReason: 'Failed' });
      else {
        const photos = url.hostname === 'www.nadadventist.org' ? 'https://assets.adventistconnect.org' : url.origin;
        send('Fetch.fulfillRequest', {
          requestId, responseCode: 200,
          responseHeaders: [{ name: 'access-control-allow-origin', value: '*' }, { name: 'content-type', value: 'application/json' }],
          body: Buffer.from(JSON.stringify(madeUpStories(url.origin, photos).slice(0, single ? 2 : 4))).toString('base64'),
        });
      }
    }
  };
  const run = async (code) => {
    const answer = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
    if (answer.exceptionDetails) throw new Error(answer.exceptionDetails.exception?.description);
    return answer.result.value;
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.bringToFront');
  await send('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 700 });
  if (reduced) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Page.navigate', { url: home });
  await wait(1800);
  return { run, errors, close: () => { socket.close(); return fetch('http://127.0.0.1:' + port + '/json/close/' + tab.id); } };
};

try {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 50 && !existsSync(portFile); i++) await wait(200);
  const port = readFileSync(portFile, 'utf8').split('\n')[0];

  for (const width of [320, 390, 768, 1280]) {
    const page = await openPage(port, width);
    const at = ' at ' + width;
    check('no sideways scroll' + at, await page.run('document.documentElement.scrollWidth <= innerWidth'));
    check('search finds prayer' + at, await page.run(`(() => {
      document.querySelector('[data-open-search]').click();
      const input = document.getElementById('search-input');
      input.value = 'prayer'; input.dispatchEvent(new Event('input'));
      const found = document.querySelectorAll('#search-results .result').length;
      document.getElementById('search-dialog').close();
      return found > 0;
    })()`));
    if (await page.run("!!document.getElementById('news-track')")) {
      check('six news stories, stock photos skipped' + at, await page.run("document.querySelectorAll('#news .story').length === 6 && !document.getElementById('news').textContent.includes('Sample story 1 ')"));
      check('publisher text cannot run code' + at, await page.run("!window.hacked && !document.querySelector('#news [onerror]')"));
      const before = await page.run("document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('news-track').scrollIntoView({ block: 'center' }); document.getElementById('news-track').scrollLeft");
      await wait(9500);
      check('news moves on by itself' + at, await page.run("document.getElementById('news-track').scrollLeft") > before);
      await page.run("document.querySelector('#news [data-next]').click()");
      await wait(1200);
      const stopped = await page.run("document.getElementById('news-track').scrollLeft");
      await wait(9000);
      check('news stops once a visitor takes over' + at, await page.run("document.getElementById('news-track').scrollLeft") === stopped);
    }
    check('no script errors' + at, !page.errors.length, page.errors.join(' | '));
    await page.close();
  }

  if (html.includes('id="news-track"')) {
    const calm = await openPage(port, 390, { reduced: true });
    check('news starts paused under reduced motion', await calm.run("document.querySelector('#news [data-toggle]').getAttribute('aria-label').startsWith('Play')"));
    await calm.close();
    const down = await openPage(port, 1280, { offline: true });
    check('publishers down: links stay, empty carousel goes', await down.run("getComputedStyle(document.getElementById('news-track')).display === 'none' && document.querySelectorAll('.news-sources a').length === 3"));
    check('publishers down: the page says so', await down.run("document.getElementById('news-status').textContent.includes('could not load')"));
    check('publishers down: no script errors', !down.errors.length, down.errors.join(' | '));
    await down.close();
    const single = await openPage(port, 390, { single: true });
    await single.run("document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('news-track').scrollIntoView({ block: 'center' })");
    await wait(9000);
    check('one story: shown, no arrows', await single.run("document.querySelectorAll('#news .story').length === 1 && getComputedStyle(document.querySelector('#news [data-controls]')).display === 'none'"));
    check('one story: no script errors', !single.errors.length, single.errors.join(' | '));
    await single.close();
  }
} catch (error) {
  check('page checks ran', false, error.message);
} finally {
  const gone = new Promise((done) => chrome.once('exit', done));
  chrome.kill();
  await gone;
  server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(failed ? failed + ' failed' : 'All checks passed');
process.exit(failed ? 1 : 0);
