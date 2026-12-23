// The calendar on events.html, drawn from the list of events on the same page
(function () {
  'use strict';
  const byId = (id) => document.getElementById(id);
  const today = document.documentElement.dataset.today;
  const pad = (n) => String(n).padStart(2, '0');
  const say = (day, options) => new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
  // What each color in the calendar means. The colors are in css/site.css, under data-kind
  const KINDS = { music: 'Music and special programs', worship: 'Worship and prayer' };
  const make = (tag, className, content = '') => {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = content;
    return el;
  };

  // A month whose events have all ended leaves with them
  document.querySelectorAll('.month').forEach((month) => { if (!month.querySelector('.event')) month.remove(); });
  const events = [...document.querySelectorAll('[data-starts]')].map((row) => ({
    id: row.id,
    starts: row.dataset.starts,
    ends: row.dataset.ends,
    kind: row.dataset.kind,
    picture: row.dataset.picture,
    name: row.querySelector('.event-title').textContent,
    time: (row.querySelector('[data-time]') || { textContent: '' }).textContent,
  }));
  if (!events.length) {
    byId('events-line').textContent = 'New events will be posted here.';
    byId('all-events').remove();
  }

  // From this month to December of the last year that has an event
  const lastYear = Math.max(+today.slice(0, 4), ...events.map((e) => +e.ends.slice(0, 4)));
  const months = [];
  for (let [y, m] = today.split('-').map(Number); y <= lastYear; m === 12 ? (y++, m = 1) : m++) months.push(y + '-' + pad(m));
  const inMonth = (month) => events.filter((e) => e.starts.slice(0, 7) <= month && e.ends.slice(0, 7) >= month);
  const linked = events.find((e) => '#' + e.id === location.hash);
  let shown = (linked && months.find((month) => month >= linked.starts.slice(0, 7))) || months.find((month) => inMonth(month).length) || months[0];

  const drawWeek = (first, length) => {
    const week = make('div', 'week');
    const day = (n) => shown + '-' + pad(n);
    const from = Math.max(first, 1);
    const to = Math.min(first + 6, length);
    const lanes = [];
    const bars = inMonth(shown).filter((e) => e.starts <= day(to) && e.ends >= day(from)).map((e) => {
      const start = e.starts < day(from) ? from : +e.starts.slice(8);
      const end = e.ends > day(to) ? to : +e.ends.slice(8);
      let lane = lanes.findIndex((busyUntil) => busyUntil < start);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = end;
      return { e, lane, columns: (start - first + 1) + ' / ' + (end - first + 2) };
    });
    for (let n = from; n <= to; n++) {
      const here = inMonth(shown).filter((e) => e.starts <= day(n) && e.ends >= day(n));
      const tile = make(here.length ? 'a' : 'span', 'day' + (day(n) === today ? ' is-today' : '') + (day(n) < today ? ' is-past' : ''));
      tile.append(make('span', 'day-number', String(n)));
      if (here.length) {
        tile.href = '#' + here[0].id;
        tile.setAttribute('aria-label', say(day(n), { weekday: 'long', month: 'long', day: 'numeric' }) + ': ' + here.map((e) => e.name + (e.time ? ' at ' + e.time : '')).join(', '));
      }
      tile.style.gridArea = '1 / ' + (n - first + 1) + ' / ' + (lanes.length + 3);
      week.append(tile);
    }
    bars.forEach(({ e, lane, columns }) => {
      const bar = make('a', 'day-event' + (e.ends > e.starts ? ' is-long' : ''));
      bar.href = '#' + e.id;
      bar.dataset.kind = e.kind;
      bar.tabIndex = -1; // the day itself is the keyboard's way in
      bar.setAttribute('aria-hidden', 'true');
      if (e.picture) {
        const picture = make('img', '');
        picture.loading = 'lazy'; // phones hide it, so they never fetch it
        picture.src = e.picture;
        picture.alt = '';
        bar.append(picture);
      }
      if (e.time) bar.append(make('span', 'day-time', e.time));
      bar.append(make('span', 'day-name', e.name));
      bar.style.gridRow = lane + 2;
      bar.style.gridColumn = columns;
      week.append(bar);
    });
    week.style.gridTemplateRows = 'var(--space-5) ' + 'auto '.repeat(lanes.length) + '1fr';
    return week;
  };

  const draw = () => {
    const [y, m] = shown.split('-').map(Number);
    const first = 1 - new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
    byId('calendar-month').textContent = say(shown + '-01', { month: 'long', year: 'numeric' });
    const names = make('div', 'week week-names');
    names.setAttribute('aria-hidden', 'true');
    names.append(...['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name) => make('span', '', name)));
    const weeks = [];
    for (let n = first; n <= length; n += 7) weeks.push(drawWeek(n, length));
    byId('calendar-weeks').replaceChildren(names, ...weeks);
    byId('calendar-kinds').replaceChildren(...Object.entries(KINDS).filter(([kind]) => inMonth(shown).some((e) => e.kind === kind)).map(([kind, name]) => {
      const item = make('li', 'kind', name);
      item.dataset.kind = kind;
      return item;
    }));
    byId('calendar-note').textContent = inMonth(shown).length ? 'Choose an event or a marked day to see its details.' : (shown === months[0] ? 'Nothing more is planned for ' : 'Nothing is planned yet for ') + say(shown + '-01', { month: 'long' }) + '.';
    byId('month-before').disabled = shown === months[0];
    byId('month-after').disabled = shown === months[months.length - 1];
    const strip = byId('month-strip');
    strip.replaceChildren(...months.map((month) => {
      const count = inMonth(month).length;
      const item = make('li', '');
      const button = make('button', 'month-button', say(month + '-01', month.endsWith('-01') ? { month: 'short', year: 'numeric' } : { month: 'short' }));
      button.type = 'button';
      button.append(make('small', '', count ? count + (count > 1 ? ' events' : ' event') : ''));
      button.setAttribute('aria-label', say(month + '-01', { month: 'long', year: 'numeric' }) + (count ? ', ' + count + (count > 1 ? ' events' : ' event') : ''));
      if (month === shown) button.setAttribute('aria-current', 'true');
      button.addEventListener('click', () => { shown = month; draw(); focusMonth(); });
      item.append(button);
      return item;
    }));
    const current = strip.querySelector('[aria-current]');
    strip.scrollLeft = current.offsetLeft - strip.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
  };
  // The month's name is read out as it changes, so focus stays on the arrow until there is no further month
  const focusMonth = () => byId('month-strip').querySelector('[aria-current]').focus({ preventScroll: true });
  const step = (by) => {
    shown = months[months.indexOf(shown) + by];
    draw();
    if (document.activeElement === document.body || document.activeElement.disabled) focusMonth();
  };
  byId('month-before').addEventListener('click', () => step(-1));
  byId('month-after').addEventListener('click', () => step(1));
  byId('calendar').hidden = byId('month-strip').hidden = false;
  draw();
})();
