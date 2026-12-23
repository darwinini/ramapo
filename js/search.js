/* Search. The page is the index: every element marked data-find becomes a result, with its own
   heading, text and picture (data-thumb) or icon (data-icon). Edit the page and search follows. */
(function () {
  'use strict';
  const dialog = document.getElementById('search-dialog');
  const input = document.getElementById('search-input');
  const results = document.getElementById('search-results');
  const preview = document.getElementById('search-preview');
  const status = document.getElementById('search-status');
  const wide = window.matchMedia('(min-width: 1100px)');
  const GROUPS = ['Events', 'Worship times', 'Church', 'Ministries', 'News'];

  // "Oración" finds "oracion", "Men’s" finds "mens"
  const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ'’]/g, '');
  const words = (s) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
  const text = (el, selector) => {
    const found = el.querySelector(selector);
    return found ? found.textContent.trim() : '';
  };

  // Read each time search opens, because the news arrives after the page does
  let items = [];
  const readPage = () => Array.from(document.querySelectorAll('[data-find]'), (el) => {
    const title = text(el, '.event-title, .feature-title, h3, h2');
    const when = text(el, '.label, .time');
    const detail = text(el, '.muted, blockquote, p');
    return {
      el, title, when, detail,
      group: el.dataset.find,
      thumb: el.dataset.thumb,
      full: el.dataset.full || (el.dataset.flyer ? el.getAttribute('href') : ''),
      icon: el.dataset.icon,
      titleWords: words(title),
      otherWords: words([when, detail, el.dataset.keys, el.dataset.find].join(' ')),
    };
  });

  // True when the words differ by one added, missing or changed letter
  const oneTypo = (a, b) => {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
  };

  // Every typed word must match; a title match outranks a detail match, a typo comes last
  const score = (item, terms) => {
    let total = 0;
    for (const term of terms) {
      if (item.titleWords.some((w) => w.startsWith(term))) total += 10;
      else if (item.otherWords.some((w) => w.startsWith(term))) total += 4;
      else if (term.length > 3 && item.titleWords.concat(item.otherWords).some((w) => oneTypo(w, term))) total += 1;
      else return 0;
    }
    return total;
  };

  const make = (tag, className, content) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (content) el.textContent = content;
    return el;
  };
  const makeIcon = (name) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    use.setAttribute('href', '#i-' + name);
    svg.append(use);
    return svg;
  };
  const makePicture = (item) => {
    const box = make('span', 'picture' + ('emblem' in item.el.dataset ? ' is-emblem' : ''));
    if (item.thumb) {
      const img = make('img');
      img.src = item.thumb;
      img.alt = '';
      img.width = 176;
      img.height = 176;
      box.append(img);
    } else {
      box.append(makeIcon(item.icon));
    }
    return box;
  };

  // Underline the part of each title word that was typed
  const makeTitle = (title, terms) => {
    const el = make('span', 'event-title');
    title.split(/(\s+)/).forEach((word) => {
      const term = terms.find((t) => fold(word).startsWith(t));
      if (!term) { el.append(word); return; }
      // Count folded letters, so the apostrophe in "Men’s" does not cut the mark short
      let end = 1;
      while (end < word.length && fold(word.slice(0, end)).length < term.length) end++;
      el.append(make('mark', '', word.slice(0, end)), word.slice(end));
    });
    return el;
  };

  const showPreview = (item) => {
    preview.replaceChildren();
    preview.hidden = !item;
    // Phones never show the preview, so they should not download it
    if (!item || !wide.matches) return;
    if (item.full) {
      const img = make('img');
      img.src = item.full;
      img.alt = '';
      preview.append(img);
    } else {
      const box = make('span', 'preview-icon');
      box.append(makeIcon(item.icon));
      preview.append(box, make('span', 'event-title', item.title), make('p', 'muted', item.detail));
    }
  };

  const choose = (item) => {
    dialog.close();
    if (item.el.dataset.flyer) { item.el.click(); return; }
    location.hash = item.el.id;
    item.el.scrollIntoView();
    item.el.setAttribute('tabindex', '-1');
    item.el.focus({ preventScroll: true });
  };

  const makeRow = (item, terms) => {
    const row = make('a', 'result');
    row.href = item.el.dataset.flyer ? item.el.getAttribute('href') : '#' + item.el.id;
    row.setAttribute('aria-label', [item.when, item.title, item.detail].filter(Boolean).join('. '));
    const copy = make('span', 'event-text');
    // The no-break space keeps "3:00 PM" on one line
    if (item.when) copy.append(make('span', 'label tabular', item.when.replace(/ (?=[AP]M\b)/g, '\u00a0')));
    copy.append(makeTitle(item.title, terms), make('span', 'muted result-detail', item.detail));
    row.append(makePicture(item), copy);
    row.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      choose(item);
    });
    row.addEventListener('mouseenter', () => showPreview(item));
    row.addEventListener('focus', () => showPreview(item));
    const li = make('li');
    li.append(row);
    return li;
  };

  const makeGroup = (name, list, terms) => {
    const section = make('section');
    const rows = make('ul');
    list.forEach((item) => rows.append(makeRow(item, terms)));
    section.append(make('h2', 'result-group', name), rows);
    return section;
  };

  const render = () => {
    const query = input.value.trim();
    const terms = words(query);
    results.replaceChildren();
    results.scrollTop = 0;

    // Before typing: what is coming up, and the things people ask for most
    if (!terms.length) {
      const events = items.filter((i) => i.group === 'Events').slice(0, 3);
      const church = ['time-worship', 'prayer', 'give'].map((id) => items.find((i) => i.el.id === id));
      results.append(makeGroup('Coming up', events, []), makeGroup('Often needed', church, []));
      showPreview(events[0]);
      status.textContent = query ? 'No results' : '';
      return;
    }

    const found = items.map((item) => ({ item, points: score(item, terms) })).filter((r) => r.points);
    const best = (name) => Math.max(0, ...found.filter((r) => r.item.group === name).map((r) => r.points));
    let first = null;
    GROUPS.filter(best).sort((a, b) => best(b) - best(a)).forEach((name) => {
      const list = found.filter((r) => r.item.group === name).sort((a, b) => b.points - a.points);
      first = first || list[0].item;
      results.append(makeGroup(name, list.map((r) => r.item), terms));
    });
    status.textContent = found.length === 1 ? '1 result' : (found.length || 'No') + ' results';

    if (!found.length) {
      const help = make('p', 'muted', 'Try a shorter word, such as “prayer” or “worship”, or email ');
      const mail = make('a', 'inline-link', 'ramaposdachurch@gmail.com');
      mail.href = 'mailto:ramaposdachurch@gmail.com';
      help.append(mail, '.');
      const empty = make('div', 'search-empty');
      empty.append(make('p', 'event-title', 'Nothing found for “' + query + '”'), help);
      results.append(empty);
      showPreview(null);
      return;
    }
    showPreview(first);
  };

  const open = () => {
    input.value = '';
    items = readPage();
    render();
    dialog.showModal();
    results.scrollTop = 0;
    input.focus();
  };

  document.querySelectorAll('[data-open-search]').forEach((b) => b.addEventListener('click', open));
  input.addEventListener('input', render);
  document.getElementById('search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const first = results.querySelector('.result');
    if (first && words(input.value).length) first.click();
  });

  // Down and Up move between the field and the results
  dialog.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const stops = [input, ...results.querySelectorAll('.result')];
    const at = stops.indexOf(document.activeElement);
    if (at < 0) return;
    e.preventDefault();
    stops[Math.min(stops.length - 1, Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1)))].focus();
  });
})();
