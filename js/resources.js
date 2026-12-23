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

  // Storage can be switched off; the marks then last until the page closes
  let read = new Set();
  try { read = new Set(JSON.parse(localStorage.getItem(KEY)) || []); } catch { /* start empty */ }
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
      if (box.checked) read.add(day.dataset.day); else read.delete(day.dataset.day);
      try { localStorage.setItem(KEY, JSON.stringify([...read])); } catch { /* not kept */ }
      count();
    });
    label.append(box);
    day.append(label);
  });
  byId('plan-progress').hidden = false;
  count();
})();
