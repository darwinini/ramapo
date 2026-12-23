// The reading plan on resources.html: today's chapter, and check marks kept on the visitor's own device
(function () {
  'use strict';
  const KEY = 'desire-of-ages-2027';
  const byId = (id) => document.getElementById(id);
  const today = document.documentElement.dataset.today;
  const days = [...document.querySelectorAll('[data-day]')];
  const nameOf = (day) => day.querySelector('.chapter-name').textContent;

  // The button opens today's chapter; before and after the plan it opens the first
  const now = days.findIndex((day) => day.dataset.day === today);
  if (now >= 0) {
    const button = byId('plan-today');
    button.href = days[now].querySelector('a').href;
    button.firstChild.data = 'Read today’s chapter';
    days[now].classList.add('is-today');
    days[now].querySelector('.label').append(' · Today');
  }

  // Phones and tablets open one month at a time: this one, or January
  if (window.matchMedia('(max-width: 899px)').matches) {
    const open = days[Math.max(now, 0)].closest('details');
    document.querySelectorAll('.plan-month').forEach((month) => { month.open = month === open; });
  }

  // Storage can be switched off or full; the page then says that the marks will not last
  const notKept = () => { byId('plan-kept').textContent = 'This browser is not saving your check marks. They will be gone when you close this page.'; };
  const saved = () => new Set(JSON.parse(localStorage.getItem(KEY)) || []);
  let read = new Set();
  try { read = saved(); } catch { notKept(); }
  const count = () => {
    const done = days.filter((day) => read.has(day.dataset.day)).length;
    byId('plan-count').textContent = done + ' of ' + days.length + ' chapters read.';
    byId('plan-bar').value = done;
  };
  days.forEach((day, i) => {
    const label = document.createElement('label');
    label.className = 'plan-check';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = read.has(day.dataset.day);
    box.setAttribute('aria-label', 'I have read chapter ' + (i + 1) + ', ' + nameOf(day));
    box.addEventListener('change', () => {
      const mark = (marks) => { if (box.checked) marks.add(day.dataset.day); else marks.delete(day.dataset.day); };
      mark(read);
      try {
        // Read again first, so a second open copy of the page does not lose its marks
        const all = saved();
        mark(all);
        localStorage.setItem(KEY, JSON.stringify([...all]));
      } catch { notKept(); }
      count();
    });
    label.append(box);
    day.append(label);
  });
  // A page left open overnight moves on to the new day when someone returns to it
  document.addEventListener('visibilitychange', () => {
    const date = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/New_York' });
    if (!document.hidden && date !== today) location.reload();
  });
  byId('plan-progress').hidden = false;
  count();
})();
