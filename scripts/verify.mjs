// npm run verify: checks the files, then opens the page in headless Chrome. No packages, no network.
// The news publishers are answered from made-up stories here, so a slow site of theirs cannot fail our check.
// Optional: node scripts/verify.mjs <folder> checks another checkout of this site.
// Optional: PART=small, large, pages, news or text opens only those pages, so the five can run side by side.
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { PAGES, stamped } from './stamp.mjs';

const root = resolve(process.argv[2] || join(import.meta.dirname, '..'));
const chromePath = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const parts = ['small', 'large', 'pages', 'news', 'text'];
const part = process.env.PART;
if (part && !parts.includes(part)) throw new Error('PART is one of ' + parts.join(', '));
const runs = (name) => !part || part === name;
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
const eventsHtml = readFileSync(join(root, 'events.html'), 'utf8');
const resourcesHtml = readFileSync(join(root, 'resources.html'), 'utf8');
const idsOf = (page) => [...page.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
for (const [name, page] of [['events page', eventsHtml], ['resources page', resourcesHtml]]) {
  const own = idsOf(page);
  check(name + ': ids are unique', new Set(own).size === own.length);
  const lost = [...page.matchAll(/href="(\.\/)?#([^"]+)"/g)].filter(([, front, id]) => !id.startsWith('i-') && !(front ? ids : own).includes(id)).map((m) => m[0]);
  check(name + ': links lead somewhere, here and on the front page', !lost.length, lost.join(', '));
}
const notes = (page) => new Map([...page.matchAll(/href="([^"]+)"[^>]*data-flyer="[^"]*"(?: data-note="([^"]*)")?/g)].map((m) => [m[1], m[2] || '']));
const frontNotes = notes(html);
const uneven = [...notes(eventsHtml)].filter(([flyer, note]) => frontNotes.has(flyer) && frontNotes.get(flyer) !== note).map(([flyer]) => flyer);
check('a correction to a flyer is the same on both pages', frontNotes.size > 0 && !uneven.length, uneven.join(', '));
const domain = readFileSync(join(root, 'CNAME'), 'utf8').trim();
const closed = [['', html], ['events.html', eventsHtml], ['resources.html', resourcesHtml]].filter(([path, page]) => /name="robots"/.test(page)
  || !page.includes('<link rel="canonical" href="https://' + domain + '/' + path + '">') || !/name="description" content="[^"]{50,160}"/.test(page));
check('every page is open to search engines, with a description and its address on ' + domain, domain === 'ramaposda.org' && !closed.length, closed.map(([path]) => path || 'index.html').join(', '));
const gone = readFileSync(join(root, '404.html'), 'utf8');
const astray = [...gone.matchAll(/(?:href|src)="\.\/([^"?#]*)[^"#]*(?:#([^"]+))?"/g)].filter(([, file, id]) => (file && !existsSync(join(root, file))) || (id && !ids.includes(id)));
check('the not-found page works at any address and its links lead somewhere', gone.includes('<base href="/">') && !astray.length, astray.map((m) => m[0]).join(', '));
const moved = [...gone.matchAll(/^ +'([a-z0-9-]+)': '\.\/([^'#]*)(?:#([^']+))?',$/gm)];
const stray = moved.filter(([, , file, id]) => (file && !existsSync(join(root, file))) || (id && !ids.includes(id)));
check('every address of the old Wix site leads somewhere', moved.length === 17 && !stray.length, moved.length + ' found besides /donate; ' + stray.map((m) => m[0].trim()).join(', '));
const chapters = [...resourcesHtml.matchAll(/data-day="([^"]+)"><a href="(https:\/\/m\.egwwritings\.org\/en\/book\/130\.\d+)"[^>]*><span class="label tabular">([^<]+)/g)];
check('reading plan: 87 chapters, one a day from January 1, each with its own link', chapters.length === 87 && new Set(chapters.map((m) => m[2])).size === 87
  && chapters.every((m, i) => m[1] === new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10) && new Date(m[1]).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }) === m[3]));
const studies = (page) => (page.split('<ul class="studies">')[1] || '').split('</ul>')[0].replace(/ data-[a-z]+="[^"]*"/g, '');
check('Bible studies are the same on the front page and the resources page', studies(html).length > 1000 && studies(html) === studies(resourcesHtml));
const css = readFileSync(join(root, 'css', 'site.css'), 'utf8');
const files = [
  ...[...(html + eventsHtml + resourcesHtml).matchAll(/(?:src|href|poster|data-thumb|data-full|data-picture)="\.\/([^"#][^"]*)"/g)].map((m) => m[1]),
  ...[...html.matchAll(/srcset="([^"]+)"/g)].flatMap((m) => m[1].split(',').map((part) => part.trim().split(' ')[0].replace('./', ''))),
  ...[...css.matchAll(/url\("\.\.\/([^"]+)"\)/g)].map((m) => m[1]),
];
// Git's own list, because GitHub Pages cares about capital letters and a Mac does not
const inGit = new Set(spawnSync('git', ['-C', root, 'ls-files'], { encoding: 'utf8' }).stdout.split('\n'));
const missing = files.map((file) => file.split('?')[0]).filter((file) => !inGit.has(file));
check('every local file is in git', files.length > 0 && !missing.length, missing.join(', '));
check('styles and scripts carry their current version', PAGES.every((name) => stamped(root, name) === readFileSync(join(root, name), 'utf8'))
  && [...(html + eventsHtml + resourcesHtml).matchAll(/(?:href|src)=["']([^"']*\.(?:css|js)(?:\?[^"']*)?)["']/g)].every((m) => /\?v=\w{8}$/.test(m[1])), 'run npm run stamp');
const undated = [...html.matchAll(/<a class="feature"[^>]*>|<li[^>]*><a class="event"/g)].filter((m) => !/data-ends="\d{4}-\d{2}-\d{2}"/.test(m[0]));
check('every event has its last day', !undated.length, undated.join(', '));
// A mistyped date would hide an event early, so it must match the words beside it and the order of the list
const rows = [...html.matchAll(/<li data-ends="([^"]+)"><a class="event" href="([^"]+)"[\s\S]*?class="label tabular">([^<]+)</g)];
const features = [...html.matchAll(/<a class="feature" data-ends="([^"]+)" href="([^"]+)"[^>]*>[\s\S]*?class="label tabular">([^<]+)</g)];
const say = (ends, options) => new Date(ends + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
const wrong = [...rows, ...features].filter(([, ends, , label]) => {
  const month = (label.match(/[A-Z][a-z]{2}(?= \d)/g) || []).pop();
  const lastDay = (label.split(' · ')[0].match(/\d+/g) || []).pop();
  const weekday = label.match(/^\w+day/);
  return say(ends, { month: 'short', day: 'numeric' }) !== month + ' ' + lastDay || (weekday && say(ends, { weekday: 'long' }) !== weekday[0]);
});
check('each last day matches the date shown', !wrong.length && rows.length + features.length === [...html.matchAll(/class="(?:feature|event)"/g)].length, wrong.map((m) => m[1] + ' ' + m[3]).join(', '));
const inOrder = (list) => list.every((m, i) => !i || list[i - 1][1] <= m[1]);
check('events are in date order, and each hidden large one also has its row', inOrder(rows) && inOrder(features)
  && features.every((m, i) => (i ? / hidden>/.test(m[0]) && rows.some((row) => row[1] === m[1] && row[2] === m[2]) : !/ hidden>/.test(m[0]))));
// The events page is the full list, so everything on the front page must be there with the same last day.
// The Christmas calendar is the one exception: its programs are listed one by one
const full = [...eventsHtml.replace(/<span class="nowrap">([^<]+)<\/span>/g, '$1').matchAll(/data-starts="([^"]+)" data-ends="([^"]+)"><a class="event" href="([^"]+)"[\s\S]*?class="label tabular">([^<]+)/g)];
const absent = [...rows, ...features].filter((m) => !m[2].includes('christmas-calendar') && !full.some((e) => e[2] === m[1] && e[3] === m[2]));
check('events page: has every event of the front page, with the same last day', full.length === [...eventsHtml.matchAll(/class="event"/g)].length && !absent.length, absent.map((m) => m[2]).join(', '));
const misfiled = eventsHtml.split('<section class="month"').slice(1).flatMap((part) => {
  const heading = part.match(/<h2[^>]*>([^<]+)/)[1];
  return [...part.matchAll(/data-starts="([^"]+)"/g)].filter((m) => say(m[1], { month: 'long', year: 'numeric' }) !== heading).map((m) => m[1] + ' under ' + heading);
});
const menus = [['index.html', html], ['events.html', eventsHtml], ['resources.html', resourcesHtml]].map(([path, page]) => [path, (page.match(/id="site-nav"[^]*?<\/nav>/) || [''])[0]]);
const giving = (html.match(/href="(https:[^"]+)"[^>]*>Donate online/) || [])[1];
for (const [name, to] of [['Events', './events.html'], ['Give', giving]]) {
  const astray = menus.filter(([, menu]) => ((menu.match(new RegExp('<a href="([^"]*)"[^>]*>' + name + '<')) || [])[1] !== to || !to)).map(([path]) => path);
  check('"' + name + '" in the menu goes straight to its page, from every page', !astray.length, astray.join(', '));
}
const silent = menus.filter(([, menu]) => !/target="_blank" rel="noopener noreferrer">Give<span class="visually-hidden"> \(opens in a new tab\)</.test(menu)).map(([path]) => path);
check('"Give" in the menu opens a new tab, and says so', !silent.length, silent.join(', '));
check('page not found: "Give online" and the old address /donate go straight to the giving page', !!giving && gone.includes("'donate': '" + giving + "',") && new RegExp('href="' + giving + '" target="_blank" rel="noopener noreferrer">Give online [^]*?\\(opens in a new tab\\)</span></a>').test(gone));
check('events page: each event is listed under its own month', !misfiled.length, misfiled.join(', '));
const misdated = full.filter(([, starts, ends, , label], i) => {
  const [, month, first, lastMonth, last] = label.match(/([A-Z][a-z]{2}) (\d+)(?:–(?:([A-Z][a-z]{2}) )?(\d+))?/) || [];
  const weekday = label.match(/^\w+day/);
  return say(starts, { month: 'short', day: 'numeric' }) !== month + ' ' + first || say(ends, { month: 'short', day: 'numeric' }) !== (lastMonth || month) + ' ' + (last || first) || starts > ends
    || (weekday && say(starts, { weekday: 'long' }) !== weekday[0]) || (i && full[i - 1][1] > starts);
});
check('events page: dates match the words beside them, in order', !misdated.length, misdated.map((m) => m[4]).join(', '));
const kindsUsed = [...eventsHtml.matchAll(/<li id="[^"]+" data-kind="([^"]+)"/g)].map((m) => m[1]);
const kindNames = readFileSync(join(root, 'js/events.js'), 'utf8').match(/const KINDS = \{(.*)\}/)?.[1] ?? '';
const siteCss = readFileSync(join(root, 'css/site.css'), 'utf8');
check('events page: every event has a kind with a name, and every kind but worship, the default, has its own color', kindsUsed.length > 0 && kindsUsed.length === full.length && kindsUsed.every((kind) => kindNames.includes(kind + ':') && (kind === 'worship' || siteCss.includes(`[data-kind="${kind}"] {`))));
const unsafe = [...(html + eventsHtml + resourcesHtml).matchAll(/<a [^>]*target="_blank"[^>]*>/g)].filter((m) => !m[0].includes('noopener'));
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
  if (!file.startsWith(root + sep) || !existsSync(file)) { response.writeHead(404, { 'content-type': 'text/html' }).end(readFileSync(join(root, '404.html'))); return; }
  response.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const home = 'http://127.0.0.1:' + server.address().port + '/';
const profile = mkdtempSync(join(tmpdir(), 'ramapo-verify-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', 'about:blank'], { stdio: 'ignore' });

// Six posts that must never appear, then a stock photo, then good ones
const madeUpStories = (site, photos, few) => {
  const post = (title, changes = {}, photo = photos + '/sample.webp', caption = 'Photo: Sample Person') => ({
    title: { rendered: title },
    excerpt: { rendered: '<p>Sample summary <img src=x onerror="window.hacked=1"><script>window.hacked=1</script></p>' },
    link: site + '/sample/',
    date_gmt: '2026-01-09T12:00:00',
    _embedded: { 'wp:featuredmedia': [{ caption: { rendered: caption }, media_details: { sizes: { m: { width: 768, height: 512, source_url: photo } } } }] },
    ...changes,
  });
  const good = (n) => post('Sample story ' + n + ' &amp; <img src=x onerror="window.hacked=1">');
  const stock = post('Bad stock photo', {}, undefined, 'Getty Images');
  if (few) return [stock, good(1)];
  return [
    null,
    {},
    post('Bad link', { link: 'javascript:window.hacked=1' }),
    post('Bad site', { link: site + '.example.com/sample/' }),
    post('Bad photo', {}, 'https://example.com/sample.webp'),
    post('Bad date', { date_gmt: 'soon' }),
    stock, good(1), good(2), good(3), good(4),
  ];
};

const openPage = async (port, width, { reduced = false, offline = false, oneDown = false, single = false, slow = false, blocked = '', now = '2026-12-22T17:00:00Z', zone = '', path = '' } = {}) => {
  const tab = await (await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' })).json();
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });
  const waiting = new Map();
  const errors = [];
  const asked = [];
  let count = 0;
  const send = (method, params = {}) => new Promise((done) => { waiting.set(++count, done); socket.send(JSON.stringify({ id: count, method, params })); });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) { waiting.get(message.id)(message.result || {}); waiting.delete(message.id); }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || 'script error');
    if (message.method === 'Fetch.requestPaused') {
      const { requestId, request } = message.params;
      const url = new URL(request.url);
      if (url.pathname.includes('/wp-json/')) asked.push(url.searchParams.get('for'));
      if (blocked && url.pathname.endsWith(blocked)) send('Fetch.failRequest', { requestId, errorReason: 'Failed' });
      else if (request.url.startsWith(home)) send('Fetch.continueRequest', { requestId });
      // A stand-in, so the checks never visit the real giving page
      else if (request.url === giving) send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/html' }], body: btoa('<title>Giving</title>') });
      else if (offline) send('Fetch.failRequest', { requestId, errorReason: 'Failed' });
      else if (url.pathname === '/sample.webp') {
        send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'image/webp' }], body: readFileSync(join(root, 'assets/photo-table-800.webp')).toString('base64') });
      } else if (!url.pathname.includes('/wp-json/')) send('Fetch.failRequest', { requestId, errorReason: 'Failed' });
      else if ((oneDown || single) && url.hostname !== 'www.nadadventist.org') {
        setTimeout(() => send('Fetch.fulfillRequest', { requestId, responseCode: 503, responseHeaders: [{ name: 'access-control-allow-origin', value: '*' }] }), slow ? 6000 : 0);
      }
      else {
        const photos = url.hostname === 'www.nadadventist.org' ? 'https://assets.adventistconnect.org' : url.origin;
        // The slow publisher answers late, with the newer stories
        const late = slow && url.hostname !== 'www.nadadventist.org';
        const body = JSON.stringify(madeUpStories(url.origin, photos, single));
        setTimeout(() => send('Fetch.fulfillRequest', {
          requestId, responseCode: 200,
          responseHeaders: [{ name: 'access-control-allow-origin', value: '*' }, { name: 'content-type', value: 'application/json' }],
          body: Buffer.from(late ? body.replaceAll('2026-01-09', '2026-02-09') : body).toString('base64'),
        }), late ? 6000 : 0);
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
  if (zone) await send('Emulation.setTimezoneOverride', { timezoneId: zone });
  // A fixed day, so the checks do not change as events end
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const Real = Date; const gap = Real.parse('${now}') - Real.now();
    window.Date = class extends Real { constructor(...given) { if (given.length) super(...given); else super(Real.now() + gap); } static now() { return Real.now() + gap; } }; }` });
  await send('Page.navigate', { url: home + path });
  await wait(1800);
  return { run, errors, asked, close: () => { socket.close(); return fetch('http://127.0.0.1:' + port + '/json/close/' + tab.id); } };
};

// Each kind must be on the page, so a renamed class cannot pass unseen. Solid backgrounds only
async function checkLinks(page, at, kinds) {
  const weak = await page.run(`(() => {
    const parts = (color) => (color.match(/[\\d.]+/g) || []).map(Number);
    const light = (color) => { const [r, g, b] = parts(color).slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const kinds = ${JSON.stringify(kinds)};
    const missing = kinds.filter((kind) => !document.querySelector(kind));
    if (missing.length) return 'none found: ' + missing.join(', ');
    const links = [...document.querySelectorAll(kinds.join())];
    const weak = links.filter((link) => {
      let behind = link;
      while (behind && parts(getComputedStyle(behind).backgroundColor)[3] === 0) behind = behind.parentElement;
      const [high, low] = [light(getComputedStyle(link).color), light(getComputedStyle(behind || document.body).backgroundColor)].sort((a, b) => b - a);
      return (high + 0.05) / (low + 0.05) < 7;
    });
    return weak.map((link) => link.textContent.trim() || link.className).join(', ');
  })()`);
  check('links reach 7:1 contrast' + at, !weak, weak);
  // Firefox splits the words at a line-break hint that sits directly in a flex link, and puts the gap between them twice.
  // Chrome, which runs these checks, does not, so this looks for the cause and not for the gap
  const split = await page.run(`[...document.querySelectorAll('wbr')].map((hint) => hint.parentElement).filter((el) => getComputedStyle(el).display.includes('flex')).map((el) => el.textContent.trim()).join(', ')`);
  check('no line-break hint splits a link in Firefox' + at, !split, split);
}

const tooLong = setTimeout(() => { console.log('FAIL  stopped after six minutes'); chrome.kill(); process.exit(1); }, 360000);

try {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 50 && !existsSync(portFile); i++) await wait(200);
  const port = readFileSync(portFile, 'utf8').split('\n')[0];

  for (const width of [...(runs('small') ? [320, 390] : []), ...(runs('large') ? [768, 1280] : [])]) {
    const page = await openPage(port, width);
    const at = ' at ' + width;
    check('no sideways scroll' + at, await page.run('document.documentElement.scrollWidth <= innerWidth'));
    await checkLinks(page, at, ['.text-link', '.inline-link', '.pill']);
    check('every pop-up window has the same 16px corners' + at, await page.run("[...document.querySelectorAll('dialog')].length === 3 && [...document.querySelectorAll('dialog')].every((dialog) => getComputedStyle(dialog).borderRadius === '16px')"));
    check('search finds the Bible studies' + at, await page.run(`(() => {
      document.querySelector('[data-open-search]').click();
      const input = document.getElementById('search-input');
      const count = (words) => { input.value = words; input.dispatchEvent(new Event('input', { bubbles: true })); return document.querySelectorAll('#search-results .result').length; };
      const found = [count('bible studies'), count('picture of god')];
      document.getElementById('search-dialog').close();
      return found[0] >= 3 && found[1] >= 1;
    })()`));
    const cutTimes = await page.run(`(() => {
      document.querySelector('[data-open-search]').click();
      const labels = [...document.querySelectorAll('#search-results .label')];
      const cut = labels.filter((label) => [...label.firstChild.data.matchAll(/\\d+(:\\d\\d)?\\s[AP]M/g)].some((time) => {
        const range = document.createRange();
        range.setStart(label.firstChild, time.index);
        range.setEnd(label.firstChild, time.index + time[0].length);
        return new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size > 1;
      }));
      const timed = labels.filter((label) => /[AP]M/.test(label.textContent)).length;
      document.getElementById('search-dialog').close();
      return timed ? cut.map((label) => label.textContent).join(', ') : 'no times found';
    })()`);
    check('search keeps each time on one line' + at, !cutTimes, cutTimes);
    check('the flyer correction shows on its own flyer only, a tap outside keeps a half-written prayer request, and the request reaches the email' + at, await page.run(`(async () => {
      const flyer = document.getElementById('flyer-dialog');
      const note = document.getElementById('flyer-note');
      const prayer = document.getElementById('prayer-dialog');
      const text = document.getElementById('prayer-text');
      const tapOutside = () => prayer.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 1, clientY: 1 }));
      // The check gives the first flyer a note of its own, so it holds on days when no flyer needs one
      const links = [...document.querySelectorAll('[data-flyer]')];
      links[0].dataset.note = 'Sample correction';
      const right = links.every((link) => {
        link.click();
        const ok = note.hidden === !link.dataset.note && note.textContent === (link.dataset.note || '');
        flyer.close();
        return ok;
      });
      delete links[0].dataset.note;
      document.querySelector('[data-open-prayer]').click();
      text.value = 'test';
      tapOutside();
      const kept = prayer.open;
      const email = document.getElementById('prayer-email');
      let opened = false;
      email.addEventListener('click', (e) => { e.preventDefault(); opened = true; }, { once: true });
      document.getElementById('prayer-name').value = 'A & B';
      document.getElementById('prayer-form').requestSubmit();
      const written = email.href === 'mailto:ramaposdachurch@gmail.com?subject=Prayer%20request&body=test%0D%0A%0D%0AA%20%26%20B';
      const cleared = new Promise((done) => prayer.addEventListener('close', done, { once: true }));
      tapOutside();
      const closed = !prayer.open;
      await cleared;
      return right && kept && opened && written && closed && !text.value && !email.href.includes('?');
    })()`));
    check('a flyer says it is loading, then shows; a missing one says so' + at, await page.run(`(async () => {
      const loading = document.getElementById('flyer-loading');
      const image = document.getElementById('flyer-image');
      const error = document.getElementById('flyer-error');
      const dialog = document.getElementById('flyer-dialog');
      const link = document.querySelector('.feature[data-flyer]');
      const real = link.getAttribute('href');
      const settle = () => new Promise((done) => { image.addEventListener('load', done, { once: true }); image.addEventListener('error', done, { once: true }); });
      // A fresh address, so the picture is not already in the browser's memory
      // The announcement needs the region on the page before its words change
      const present = getComputedStyle(loading).display !== 'none' && !loading.hidden && loading.getAttribute('role') === 'status';
      link.setAttribute('href', real + '?fresh=' + Math.random());
      link.click();
      const said = loading.textContent === 'Loading the flyer…' && loading.offsetHeight > 0;
      await settle();
      const shown = !loading.textContent && loading.offsetHeight === 0 && !image.hidden && image.naturalWidth > 0;
      dialog.close();
      link.setAttribute('href', './assets/flyers/missing.webp');
      link.click();
      await settle();
      const failed = !loading.textContent && !error.hidden && image.hidden;
      dialog.close();
      link.setAttribute('href', real);
      return present && said && shown && failed;
    })()`));
    check('the About menu link opens the fold, without an underline on its heading' + at, await page.run(`(() => {
      const about = document.getElementById('about');
      const closedAtFirst = !about.open;
      document.querySelector('a[href="#about"]').click();
      const heading = about.querySelector('h3');
      const ok = closedAtFirst && about.open && location.hash === '#about' && getComputedStyle(heading).textDecorationLine === 'none';
      about.open = false;
      history.replaceState(null, '', location.pathname);
      return ok;
    })()`));
    check('search finds the Adventist Youth club' + at, await page.run(`(() => {
      document.querySelector('[data-open-search]').click();
      const input = document.getElementById('search-input');
      input.value = 'adventist youth'; input.dispatchEvent(new Event('input'));
      const found = [...document.querySelectorAll('#search-results .result')].some((r) => (r.getAttribute('href') || '').endsWith('#ministry-ay'));
      document.getElementById('search-dialog').close();
      return found;
    })()`));
    check('the lake video ' + (width < 700 ? 'waits for the button on a phone' : 'plays by itself') + at, await page.run("document.getElementById('hero-video').paused") === width < 700);
    check('search finds prayer' + at, await page.run(`(() => {
      document.querySelector('[data-open-search]').click();
      const input = document.getElementById('search-input');
      input.value = 'prayer'; input.dispatchEvent(new Event('input'));
      const found = document.querySelectorAll('#search-results .result').length;
      document.getElementById('search-dialog').close();
      return found > 0;
    })()`));
    {
      check('six good stories, every bad one refused' + at, await page.run("document.querySelectorAll('#news .story').length === 6 && !document.getElementById('news').textContent.includes('Bad ')"));
      check('stories link only to their publisher' + at, await page.run("[...document.querySelectorAll('#news .story')].every((a) => ['www.nadadventist.org', 'atlanticuniongleaner.org'].includes(new URL(a.href).hostname))"));
      check('publishers are asked under our own address' + at, page.asked.length === 2 && page.asked.every((name) => name === new URL(home).origin), page.asked.join(', '));
      check('carousel: ' + (width < 700 ? 'one story' : 'three stories') + ' across with no part of another, a dot for each, rounded cards' + at, await page.run(`(() => {
        const track = document.getElementById('news-track').getBoundingClientRect();
        const cards = [...document.querySelectorAll('#news .story')];
        const boxes = cards.map((card) => card.getBoundingClientRect());
        const inView = boxes.filter((box) => box.left >= track.left && box.right <= track.right + 1).length;
        const touched = boxes.filter((box) => box.right > track.left + 1 && box.left < track.right - 1).length;
        return inView === ${width < 700 ? 1 : 3} && touched === inView && document.querySelectorAll('#news .dots i').length === 6 && boxes.every((box) => box.top === boxes[0].top) && parseFloat(getComputedStyle(cards[0]).borderRadius) >= 16;
      })()`));
      check('publisher text cannot run code' + at, await page.run("!window.hacked && !document.querySelector('#news [onerror]')"));
      const before = await page.run("document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('news-track').scrollIntoView({ block: 'center' }); document.getElementById('news-track').scrollLeft");
      // The timer is 8 seconds; a busy computer may run late
      let moved = 0;
      for (let i = 0; i < 36; i++) {
        await wait(500);
        if (await page.run("document.getElementById('news-track').scrollLeft") > before) break;
        // News rests while it is off the screen, and was once found there under heavy load (cause unknown): bring it back
        if (await page.run("(() => { const track = document.getElementById('news-track'); const box = track.getBoundingClientRect(); if (box.top >= 0 && box.bottom <= innerHeight) return false; track.scrollIntoView({ block: 'center' }); return true; })()")) moved++;
      }
      if (moved) console.log('note  the news was not fully on the screen ' + moved + ' time(s)' + at);
      check('story photos load' + at, await page.run("document.querySelector('#news .story img').naturalWidth > 0"));
      check('news moves on by itself' + at, await page.run("document.getElementById('news-track').scrollLeft") > before, await page.run(`(() => {
        const track = document.getElementById('news-track');
        return JSON.stringify({ before: ${before}, now: track.scrollLeft, top: Math.round(track.getBoundingClientRect().top), hidden: document.hidden, hover: track.matches(':hover'), focus: document.activeElement.id, dialog: !!document.querySelector('dialog[open]'), loading: track.closest('[data-carousel]').hasAttribute('data-loading'), button: document.querySelector('#news [data-toggle]').getAttribute('aria-label') });
      })()`));
      await page.run("document.querySelector('#news [data-next]').click()");
      await wait(1200);
      const stopped = await page.run("document.getElementById('news-track').scrollLeft");
      await wait(9000);
      check('news stops once a visitor takes over' + at, await page.run("document.getElementById('news-track').scrollLeft") === stopped);
    }
    if (width === 1280) {
      check('search previews a story with its photo', await page.run(`(() => {
        document.querySelector('[data-open-search]').click();
        const input = document.getElementById('search-input');
        input.value = 'sample'; input.dispatchEvent(new Event('input'));
        const shown = !!document.querySelector('#search-preview img[src$="sample.webp"]');
        document.getElementById('search-dialog').close();
        return shown;
      })()`));
    }
    check('no script errors' + at, !page.errors.length, page.errors.join(' | '));
    await page.close();
  }

  if (runs('large')) {
    // Each event's last day, read from the page itself: still there late that evening in New York, gone the next day
    const lastDays = [...new Set([...html.matchAll(/data-ends="([^"]+)"/g)].map((m) => m[1]))].sort();
    const dayAfter = (day) => new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
    const seen = `(() => {
      const rows = [...document.querySelectorAll('.event')];
      const large = [...document.querySelectorAll('.feature')];
      return {
        ends: [...document.querySelectorAll('[data-ends]')].map((el) => el.dataset.ends),
        large: large.map((el) => el.getAttribute('href') + (el.offsetHeight > 0 ? '' : ' unseen')),
        twice: rows.some((row) => large.some((el) => el.href === row.href)),
        line: document.getElementById('events-line').textContent,
        fits: document.documentElement.scrollWidth <= innerWidth,
      };
    })()`;
    for (const day of lastDays) {
      // Midnight in New York is 04:00 or 05:00 UTC, by the season
      const summer = new Date(day + 'T17:00:00Z').toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }) === '13';
      const midnight = Date.parse(dayAfter(day) + (summer ? 'T04:00:00Z' : 'T05:00:00Z'));
      // The visitor's own clock must not matter: Tokyo is hours ahead of New York, Honolulu hours behind
      for (const [minute, gone, zone] of [[-1, false, 'Asia/Tokyo'], [1, true, 'Pacific/Honolulu']]) {
        const page = await openPage(port, 390, { now: new Date(midnight + minute * 60000).toISOString(), zone });
        const found = await page.run(seen);
        const next = features.find((m) => (gone ? m[1] > day : m[1] >= day));
        const right = found.ends.every((end) => (gone ? end > day : end >= day)) && (gone || found.ends.includes(day))
          && found.large.join() === (next ? next[2] : '') && !found.twice && found.fits
          && (found.line === 'New events will be posted here.') === !found.ends.length;
        check('events ending ' + day + (gone ? ' are gone the next day, and the next one is large' : ' stay until midnight in New York'), right && !page.errors.length, JSON.stringify(found) + page.errors.join(' | '));
        await page.close();
      }
    }
  }

  if (runs('pages')) {
  for (const width of [320, 390, 768, 1280]) {
    const page = await openPage(port, width, { path: 'events.html' });
    await checkLinks(page, ' on the events page at ' + width, ['.site-nav [aria-current]', '.text-link', '.inline-link', '.pill']);
    const at = ' at ' + width;
    check('events page: no sideways scroll, no script errors' + at, await page.run('document.documentElement.scrollWidth <= innerWidth') && !page.errors.length, page.errors.join(' | '));
    check('events page: the calendar opens on this month, with today marked' + at, await page.run(`document.getElementById('calendar-month').textContent === 'December 2026' && document.querySelector('.day.is-today').textContent === '22' && document.querySelectorAll('.day').length === 31`));
    check('events page: every event shows on the calendar in its month, each day leads to its details' + at, await page.run(`(() => {
      const seen = new Set();
      let last = '';
      while (last !== document.getElementById('calendar-month').textContent) {
        last = document.getElementById('calendar-month').textContent;
        document.querySelectorAll('.day-event').forEach((bar) => seen.add(bar.getAttribute('href')));
        if ([...document.querySelectorAll('a.day')].some((day) => !document.querySelector(day.getAttribute('href')))) return false;
        document.getElementById('month-after').click();
      }
      return last === 'December 2027' && document.getElementById('month-after').disabled && [...document.querySelectorAll('[data-starts]')].every((row) => seen.has('#' + row.id));
    })()`));
    check('events page: the colors are explained, and each event wears the color of its kind' + at, await page.run(`(() => {
      document.querySelector('[aria-label^="December 2026"]').click();
      const bars = [...document.querySelectorAll('.day-event')];
      const kinds = [...document.querySelectorAll('#calendar-kinds .kind')];
      const tint = (el) => getComputedStyle(el).getPropertyValue('--tint').trim();
      return kinds.length === new Set(bars.map((bar) => bar.dataset.kind)).size && new Set(kinds.map(tint)).size === kinds.length
        && bars.every((bar) => bar.dataset.kind === document.querySelector(bar.getAttribute('href')).dataset.kind && kinds.some((kind) => kind.dataset.kind === bar.dataset.kind && tint(kind) === tint(bar)));
    })()`));
    check('events page: a month can be chosen; a long event covers all its days' + at, await page.run(`(() => {
      document.querySelector('[aria-label^="January 2027"]').click();
      const days = [...document.querySelectorAll('a.day')].map((day) => +day.textContent);
      return document.getElementById('calendar-month').textContent === 'January 2027' && document.activeElement.getAttribute('aria-current') === 'true' && String(days) === '6,7,8,9,10,11,12,13,14,15,16';
    })()`));
    check('events page: days are easy to tap, no word is cut' + at, await page.run(`(() => {
      const wide = [...document.querySelectorAll('a.day')].every((day) => { const box = day.getBoundingClientRect(); return box.width >= 38 && box.height >= 44; });
      return wide && [...document.querySelectorAll('.day-event span')].every((word) => word.scrollWidth <= word.clientWidth + 1);
    })()`));
    // Safari hyphenates names with capitals, such as "Pro-gram", where the whole word fits on the next line. Chrome does not, so this looks for the setting
    check('events page: event names are not hyphenated' + at, await page.run("(() => { const names = [...document.querySelectorAll('.day-event span')]; return names.length > 0 && names.every((name) => getComputedStyle(name).hyphens !== 'auto'); })()"));
    check('events page: a day reached by keyboard wears a full ring, over the events that cross it; today is ringed' + at, await page.run(`(() => {
      document.querySelector('a.day').focus({ focusVisible: true });
      const ring = getComputedStyle(document.querySelector('a.day:focus-visible'), '::after');
      const drawn = ring.content !== 'none' && ring.outlineStyle === 'solid' && parseFloat(ring.outlineWidth) >= 2 && +ring.zIndex > +getComputedStyle(document.querySelector('.day-event')).zIndex;
      document.querySelector('[aria-label^="December 2026"]').click();
      const ringed = getComputedStyle(document.querySelector('.is-today .day-number')).boxShadow !== 'none';
      document.querySelector('[aria-label^="January 2027"]').click();
      return drawn && ringed;
    })()`));
    check('events page: with text at twice its size, nothing is cut or runs off the screen' + at, await page.run(`(() => {
      document.documentElement.style.fontSize = '200%';
      const fits = [...document.querySelectorAll('.events-top h1, .calendar-head h2, .calendar-head button, .week-names span, #calendar-kinds li, .day, .day-event, .day-event span, .month .event, .month .event-text')].every((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth);
      const heading = parseFloat(getComputedStyle(document.querySelector('.calendar-head h2')).fontSize);
      document.documentElement.style.fontSize = '';
      return fits && heading >= 28;
    })()`));
    check('events page: the menu and a flyer open' + at, await page.run(`(() => {
      const menu = document.getElementById('menu-button');
      const works = !menu.offsetHeight || (menu.click(), document.getElementById('site-nav').classList.contains('is-open'));
      document.querySelector('.event').click();
      const dialog = document.getElementById('flyer-dialog');
      const open = dialog.open;
      dialog.close();
      return works && open;
    })()`));
    await page.close();
  }
  for (const [width, now, button, open, marked] of [[320, '2026-12-22T17:00:00Z', 'Read chapter 1', 1, 0], [390, '2027-02-12T17:00:00Z', 'Read today’s chapter', 1, 1], [768, '2027-03-28T17:00:00Z', 'Read today’s chapter', 1, 1], [1280, '2027-04-02T17:00:00Z', 'Read chapter 1', 3, 0]]) {
    const page = await openPage(port, width, { path: 'resources.html', now });
    await checkLinks(page, ' on the resources page at ' + width, ['.site-nav [aria-current]', '.text-link', '.pill']);
    const at = ' at ' + width + ' on ' + now.slice(0, 10);
    check('resources page: no sideways scroll, no script errors' + at, await page.run('document.documentElement.scrollWidth <= innerWidth') && !page.errors.length, page.errors.join(' | '));
    const found = await page.run(`({ button: document.getElementById('plan-today').firstChild.data, open: document.querySelectorAll('.plan-month[open]').length, marked: [...document.querySelectorAll('.is-today')].map((day) => day.dataset.day).join(), same: !document.querySelector('.is-today') || document.querySelector('.is-today a').href === document.getElementById('plan-today').href, shown: !document.querySelector('.is-today') || !!document.querySelector('.is-today').offsetHeight })`);
    check('reading plan: the button and the marked day follow the date' + at, found.button === button && found.open === open && found.marked === (marked ? now.slice(0, 10) : '') && found.same && found.shown, JSON.stringify(found));
    check('reading plan: a check mark counts and is kept' + at, await page.run(`(() => {
      const box = document.querySelector('.plan-check input');
      const was = document.getElementById('plan-count').textContent;
      box.click();
      const kept = localStorage.getItem('desire-of-ages-2027') === '["2027-01-01"]' && document.getElementById('plan-count').textContent === '1 of 87 chapters read.' && document.getElementById('plan-bar').value === 1;
      box.click();
      return kept && was === '0 of 87 chapters read.' && document.getElementById('plan-count').textContent === was;
    })()`));
    await page.close();
  }
  {
    const page = await openPage(port, 390, { path: 'events.html#ten-days-of-prayer' });
    check('events page: a link to one event opens its month; the arrow keeps its place', await page.run(`(() => {
      const month = document.getElementById('calendar-month');
      const opened = month.textContent;
      const after = document.getElementById('month-after');
      after.focus();
      after.click();
      return opened === 'January 2027' && month.textContent === 'February 2027' && document.activeElement === after;
    })()`));
    await page.close();
  }
  {
    const first = await openPage(port, 390, { path: 'resources.html' });
    await first.run("document.querySelector('.plan-check input').click()");
    const second = await openPage(port, 390, { path: 'resources.html' });
    check('reading plan: check marks are there on the next visit', await second.run("document.querySelector('.plan-check input').checked && document.getElementById('plan-count').textContent === '1 of 87 chapters read.'"));
    check('reading plan: it says so when the browser cannot save the marks', await second.run(`(() => {
      Storage.prototype.setItem = () => { throw new Error('full'); };
      const before = document.getElementById('plan-kept').textContent;
      document.querySelectorAll('.plan-check input')[1].click();
      return before.includes('kept on this device') && document.getElementById('plan-kept').textContent.includes('not saving');
    })()`));
    await second.close();
    await first.run("window.old = true; Date.prototype.toLocaleDateString = () => '2027-01-02'; document.dispatchEvent(new Event('visibilitychange'))");
    await wait(1500);
    check('reading plan: a page left open moves on to the new day', await first.run("!window.old && !!document.querySelector('.plan-check')"));
    await first.close();
  }
  for (const width of [320, 1280]) {
    const page = await openPage(port, width, { path: 'old/contact' });
    check('an old address shows the not-found page, styled, with a way home at ' + width, await page.run(`(() => {
      const button = document.querySelector('main .button');
      return !!document.querySelector('h1') && button.href === location.origin + '/' && button.offsetHeight >= 44
        && document.querySelector('.logo img').naturalWidth > 0 && document.documentElement.scrollWidth <= innerWidth;
    })()`) && !page.errors.length, page.errors.join(' | '));
    await page.close();
  }
  await Promise.all([['donate', giving], ['Contact/', '/#find-us'], ['events/', '/events.html'], ['events-1/the-christmas-story', '/events.html'], ['constructor', '/constructor']].map(async ([from, to]) => {
    const page = await openPage(port, 390, { path: from });
    const landed = await page.run("(location.origin === '" + new URL(home).origin + "' ? '' : location.origin) + location.pathname + location.hash");
    check('the old address /' + from + ' ends at ' + to, landed === to && !page.errors.length, landed + ' ' + page.errors.join(' | '));
    await page.close();
  }));
  for (const [now, left, months, line] of [['2027-01-05T17:00:00Z', 2, 1, false], ['2027-01-20T17:00:00Z', 0, 0, true]]) {
    const page = await openPage(port, 390, { path: 'events.html', now });
    const found = await page.run(`({ rows: document.querySelectorAll('.event').length, months: document.querySelectorAll('.month').length, line: document.getElementById('events-line').textContent, month: document.getElementById('calendar-month').textContent })`);
    check('events page: ended events are gone on ' + now.slice(0, 10), found.rows === left && found.months === months && (found.line === 'New events will be posted here.') === line && found.month === 'January 2027' && !page.errors.length, JSON.stringify(found) + page.errors.join(' | '));
    await page.close();
  }
  }

  // A reader who doubles the text size: nothing may run off the screen, into its margin or be cut, no word is broken
  // in the middle, and the menu stays in reach. The news is loaded, and the menu, "About" and every window are opened
  if (runs('text')) {
    const measure = `((area) => {
      const cut = [];
      const words = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
      while (words.nextNode()) {
        const node = words.currentNode;
        const parent = node.parentElement;
        // The strip of months is made to scroll sideways; a search result ends its one-line summary in "…"
        if (!node.data.trim() || parent.closest('.visually-hidden, .skip-link, script, style, .month-strip') || getComputedStyle(parent).textOverflow === 'ellipsis' || (area === document.body && parent.closest('dialog'))) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const { left, right, width } = range.getBoundingClientRect();
        if (!width) continue;
        const label = node.data.trim().slice(0, 30);
        for (const word of node.data.matchAll(/[\\p{L}\\p{N}’']+/gu)) {
          range.setStart(node, word.index);
          range.setEnd(node, word.index + word[0].length);
          if (new Set([...range.getClientRects()].map((line) => Math.round(line.top))).size > 1) cut.push('broken: ' + word[0]);
        }
        const wrap = parent.closest('.wrap');
        if (wrap && !parent.closest('[data-track], .site-nav')) {
          const room = wrap.getBoundingClientRect();
          const { paddingLeft, paddingRight } = getComputedStyle(wrap);
          if (right > room.right - parseFloat(paddingRight) + 1 || left < room.left + parseFloat(paddingLeft) - 1) cut.push('in the margin: ' + label);
        }
        // Cards beyond the edge of a carousel are reached by its arrows; words inside each card must still fit the card
        for (let box = parent; box && box !== document.documentElement && !box.matches('[data-track]'); box = box.parentElement) {
          const edge = box.getBoundingClientRect();
          if (getComputedStyle(box).overflowX !== 'visible' && (right > edge.right + 1 || left < edge.left - 1)) { cut.push('cut: ' + label); break; }
        }
      }
      return cut;
    })`;
    for (const width of [320, 360, 390, 700, 705, 768, 900, 1100, 1280]) {
      await Promise.all(PAGES.map(async (path) => {
        const page = await openPage(port, width, { path, reduced: true });
        const found = await page.run(`(async () => {
          const measure = ${measure};
          // At both sizes: an arrow with no room beside the words must be gone, not on a line of its own
          const strayArrows = () => [...document.querySelectorAll('.month .event')].filter((card) => {
            const box = card.getBoundingClientRect();
            const arrow = card.querySelector('.icon').getBoundingClientRect();
            return arrow.height && Math.abs(arrow.top + arrow.bottom - box.top - box.bottom) > 2;
          }).length;
          const astray = strayArrows();
          const cards = [...document.querySelectorAll('.month .event')];
          const noArrow = innerWidth >= 700 && innerWidth < 900 && cards.some((card) => !card.querySelector('.icon').getBoundingClientRect().height);
          // The front page heading against the largest section heading: never smaller from 150%, larger at 200%
          const headings = () => ['#hero-title', 'main h2'].map((name) => Math.max(0, ...[...document.querySelectorAll(name)].filter((el) => el.offsetWidth).map((el) => parseFloat(getComputedStyle(el).fontSize))));
          document.documentElement.style.fontSize = '150%';
          const [heroAtHalf, sectionAtHalf] = headings();
          document.documentElement.style.fontSize = '200%';
          const about = document.getElementById('about');
          if (about) about.open = true;
          // Long words that real headlines have used
          const headline = document.querySelector('.story-title');
          if (headline) headline.textContent = 'Thanksgiving Communities Congregation';
          const menu = document.getElementById('menu-button');
          const opens = !menu || !menu.offsetWidth || (menu.click(), document.getElementById('site-nav').offsetHeight > 0);
          await new Promise((done) => setTimeout(done, 300));
          const room = document.documentElement.clientWidth;
          const problems = measure(document.body);
          if (astray) problems.push('at the usual size, arrows not halfway down their card: ' + astray);
          if (noArrow) problems.push('at the usual size, a card with room for its arrow has none');
          if (strayArrows()) problems.push('arrows not halfway down their card: ' + strayArrows());
          const size = (el) => parseFloat(getComputedStyle(el).fontSize);
          const title = document.querySelector('h1');
          if (size(title) <= size(document.querySelector('main p'))) problems.push('the page heading is no larger than the text: ' + size(title));
          const [hero, section] = headings();
          if (hero && heroAtHalf < sectionAtHalf - 0.1) problems.push('at 150%, a section heading is larger than the front page heading: ' + sectionAtHalf + ' and ' + heroAtHalf);
          if (hero && hero <= section) problems.push('the front page heading is not the largest: ' + hero + ' and ' + section);
          for (const phrase of document.querySelectorAll('#hero-title span')) {
            const lines = Math.round(phrase.getBoundingClientRect().height / parseFloat(getComputedStyle(phrase).lineHeight));
            if (lines > 2) problems.push('a hero phrase takes ' + lines + ' lines: ' + phrase.textContent);
          }
          for (const card of document.querySelectorAll('.month .event')) {
            const gap = card.querySelector('.event-text').getBoundingClientRect().top - card.querySelector('img').getBoundingClientRect().bottom;
            if (gap >= 0 && Math.abs(gap - parseFloat(getComputedStyle(card).rowGap)) > 1) problems.push('uneven gap under a flyer: ' + Math.round(gap));
          }
          const off = [...document.querySelectorAll('.header-row > *, .news .carousel-controls button')].filter((el) => el.offsetWidth && el.getBoundingClientRect().right > room);
          if (off.length) problems.push('off the screen: ' + off.map((el) => el.className).join(', '));
          for (const opener of ['.event', '[data-open-prayer]', '[data-open-search]'].map((name) => document.querySelector(name)).filter(Boolean)) {
            opener.click();
            await new Promise((done) => setTimeout(done, 300));
            const dialog = document.querySelector('dialog[open]');
            if (!dialog) { problems.push('no window opened'); continue; }
            if (dialog.scrollWidth > dialog.clientWidth) problems.push(dialog.id + ' is ' + (dialog.scrollWidth - dialog.clientWidth) + ' too wide');
            const typing = dialog.querySelector('#search-input');
            if (typing && typing.clientWidth < 5 * parseFloat(getComputedStyle(typing).fontSize)) problems.push('no room to type a search');
            problems.push(...measure(dialog).map((problem) => dialog.id + ' ' + problem));
            // The prayer window's second screen, shown once a request is written
            const sent = dialog.querySelector('#prayer-result');
            if (sent) {
              document.getElementById('prayer-form').hidden = true;
              sent.hidden = false;
              problems.push(...measure(dialog).map((problem) => 'prayer sent ' + problem));
              for (const pill of sent.querySelectorAll('.pill')) if (getComputedStyle(pill).textAlign !== 'center') problems.push('words not centered: ' + pill.textContent);
            }
            dialog.close();
          }
          return { over: document.documentElement.scrollWidth - room, opens, stories: document.querySelectorAll('.story').length, problems };
        })()`);
        const loaded = path !== 'index.html' || found.stories > 0;
        check('text at twice its size: ' + path + ' and its windows fit, the top bar and menu included, at ' + width, found.over <= 0 && found.opens && loaded && !found.problems.length, JSON.stringify(found));
        await page.close();
      }));
    }
    for (const width of [320, 1280]) {
      const page = await openPage(port, width, { path: '#ministry-kids', reduced: true, offline: true });
      const found = await page.run(`(() => {
        const bar = document.querySelector('.site-header').getBoundingClientRect().bottom;
        const heading = document.querySelector('#ministries h2').getBoundingClientRect();
        return { row: document.getElementById('ministry-kids').getBoundingClientRect().top - bar, headingTop: heading.top - bar, headingBottom: heading.bottom - bar };
      })()`);
      check('a link to a ministry stops with no heading half behind the top bar at ' + width, found.row >= 0 && found.row < 60 && (found.headingTop >= 0 || found.headingBottom <= 2), JSON.stringify(found));
      await page.close();
    }
  }

  if (runs('news')) {
  {
    const still = await openPage(port, 1280, { reduced: true });
    check('the lake video stays still under reduced motion on a computer', await still.run("document.getElementById('hero-video').paused"));
    await still.close();
    const calm = await openPage(port, 390, { reduced: true });
    check('news starts paused under reduced motion', await calm.run("document.querySelector('#news [data-toggle]').getAttribute('aria-label').startsWith('Play')"));
    await calm.run("document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('news-track').scrollIntoView({ block: 'center' })");
    await wait(9000);
    check('news stays still under reduced motion', await calm.run("document.getElementById('news-track').scrollLeft") === 0);
    await calm.close();
    for (const looking of [true, false]) {
      const slow = await openPage(port, 1280, { slow: true });
      const order = () => slow.run("[...document.querySelectorAll('#news .story [data-source]')].map((name) => name.textContent[0]).join('')");
      const where = looking ? ' while being looked at' : ' while out of view';
      const first = await order();
      check('one publisher slow: the other is shown at once' + where, first === 'NNN', first);
      if (looking) await slow.run("document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('news-track').scrollIntoView({ block: 'center' })");
      await wait(6000);
      const last = await order();
      check('one publisher slow: ' + (looking ? 'cards in view stay put' : 'newest first') + where, last === (looking ? 'NNNAAA' : 'AAANNN'), last);
      check('one publisher slow: the page settles' + where, await slow.run("!document.getElementById('news').hasAttribute('data-loading') && document.getElementById('news-status').textContent.startsWith('The latest from our')"));
      check('one publisher slow: no script errors' + where, !slow.errors.length, slow.errors.join(' | '));
      await slow.close();
    }
    // On a wide screen the first three stories fill the view, so the arrows are dimmed and a press leaves the rotation alone
    const early = await openPage(port, 1280, { slow: true });
    const arrows = "[...document.querySelectorAll('#news [data-prev], #news [data-next]')]";
    const dimmed = arrows + ".map((arrow) => arrow.getAttribute('aria-disabled') + ' ' + (getComputedStyle(arrow.querySelector('.icon')).opacity < 1)).join()";
    const pressed = await early.run(`(() => {
      ${arrows}.forEach((arrow) => arrow.click());
      return ${dimmed} + ' ' + document.getElementById('news-track').scrollLeft + ' ' + document.querySelector('#news [data-toggle]').getAttribute('aria-label').split(' ')[0];
    })()`);
    check('one publisher slow: on a wide screen the arrows wait, dimmed, and a press does not stop the rotation', pressed === 'true true,true true 0 Pause', pressed);
    const back = await early.run(`(async () => {
      const track = document.getElementById('news-track');
      const nextFrames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const ends = [];
      for (const arrow of ${arrows}) {
        track.scrollTo({ left: track.scrollWidth, behavior: 'instant' });
        await nextFrames();
        const from = track.scrollLeft;
        arrow.click();
        for (let i = 0; i < 40 && track.scrollLeft > 2; i++) await new Promise((done) => setTimeout(done, 50));
        ends.push(from > 100 && track.scrollLeft <= 2);
      }
      return document.getElementById('news').hasAttribute('data-loading') + ' ' + ends.join();
    })()`);
    check('one publisher slow: after a swipe onto the empty cards, both arrows lead back to the stories', back === 'true true,true', back);
    await wait(6000);
    const after = await early.run(dimmed);
    check('one publisher slow: the arrows wake when the other stories arrive', after === 'false false,false false', after);
    await early.close();
    // Reduced motion makes each turn immediate, so every stop can be read right after the press
    const phone = await openPage(port, 390, { slow: true, reduced: true });
    const stops = await phone.run(`(() => {
      const track = document.getElementById('news-track');
      return ['next', 'next', 'next', 'prev'].map((way) => {
        document.querySelector('#news [data-' + way + ']').click();
        return Math.round(track.scrollLeft / (track.children[1].offsetLeft - track.children[0].offsetLeft));
      }).join();
    })()`);
    check('one publisher slow: on a phone the arrows stop at the stories that have arrived', stops === '1,2,0,2', stops);
    await phone.close();
    const late = await openPage(port, 1280, { slow: true, oneDown: true });
    check('one publisher fails late: the other is already shown', await late.run("document.querySelectorAll('#news .story').length === 3 && document.querySelectorAll('#news .story-waiting').length === 3"));
    await wait(6000);
    check('one publisher fails late: stories stay, empty cards go, and the page says so', await late.run("document.querySelectorAll('#news .story').length === 3 && !document.querySelector('#news .story-waiting') && document.getElementById('news-status').textContent.includes('could not load stories from the Atlantic Union Gleaner')"));
    check('one publisher fails late: no script errors', !late.errors.length, late.errors.join(' | '));
    await late.close();
    const partial = await openPage(port, 1280, { oneDown: true });
    check('one publisher down: three stories, no arrows, and the page says so', await partial.run("document.querySelectorAll('#news .story').length === 3 && getComputedStyle(document.querySelector('#news [data-controls]')).display === 'none' && document.getElementById('news-status').textContent.includes('could not load stories from the Atlantic Union Gleaner')"));
    check('one publisher down: no script errors', !partial.errors.length, partial.errors.join(' | '));
    await partial.close();
    const broken = await openPage(port, 390, { path: 'events.html', blocked: '/js/events.js' });
    check('events page: if the calendar script fails, the list moves up into its place', await broken.run(`new Promise((done) => setTimeout(() => done(document.querySelector('.month h2').getBoundingClientRect().top < 500), 3500))`));
    await broken.close();
    const linked = await openPage(port, 390, { path: '#prayer' });
    const steps = await linked.run(`(async () => {
      const prayer = document.getElementById('prayer-dialog');
      // An event that never comes must fail the check, not hang it. Each step settles for a moment: a dialog reports its
      // closing a little late, and a form reopened before that would be cleared by it
      const soon = (start) => new Promise((done) => { setTimeout(done, 3000); start(done); });
      const close = () => soon((done) => { prayer.addEventListener('close', () => setTimeout(done, 100), { once: true }); prayer.close(); });
      const follow = (go) => soon((done) => { addEventListener('hashchange', () => setTimeout(done, 100), { once: true }); go(); });
      const inside = () => prayer.open && document.activeElement.id === 'prayer-title';
      const focus = document.activeElement.id || document.activeElement.tagName;
      const arrived = inside() && !document.getElementById('prayer-form').hidden;
      await close();
      const dropped = location.hash === '' && document.activeElement.matches('#prayer [data-open-prayer]');
      // Without these, Back would leave the page and end the check without a name
      if (!arrived || !dropped) return { arrived, dropped, focus };
      await follow(() => { location.hash = 'prayer'; });
      const again = inside();
      // The close event comes a moment after the form closes; left over, it would upset the next step
      const shut = soon((done) => prayer.addEventListener('close', done, { once: true }));
      await follow(() => history.back());
      const back = !prayer.open;
      await shut;
      await follow(() => { location.hash = 'prayer'; });
      document.getElementById('prayer-text').value = 'half written';
      await follow(() => history.back());
      const kept = prayer.open && document.getElementById('prayer-text').value === 'half written';
      await close();
      document.querySelector('[data-open-search]').click();
      const input = document.getElementById('search-input');
      input.value = 'prayer requests';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await follow(() => document.querySelector('#search-results a[href="#prayer"]').click());
      const found = inside() && !document.getElementById('search-dialog').open;
      await close();
      return { arrived, dropped, again, back, kept, found };
    })()`);
    check('a link to #prayer opens the form at its title; closing leads to the button, Back closes it but keeps a half-written request, and the link and search open it again', Object.values(steps).every((step) => step && step !== 'BODY'), JSON.stringify(steps));
    check('a link to #prayer: no script errors', !linked.errors.length, linked.errors.join(' | '));
    await linked.close();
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
  }
} catch (error) {
  check('page checks ran', false, error.message);
} finally {
  clearTimeout(tooLong);
  const gone = new Promise((done) => chrome.once('exit', done));
  chrome.kill();
  await gone;
  server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(failed ? failed + ' failed' : part ? 'Only the part "' + part + '" passed; a full check needs all of: ' + parts.join(', ') : 'All checks passed');
process.exit(failed ? 1 : 0);
