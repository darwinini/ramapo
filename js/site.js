(function () {
  'use strict';
  const byId = (id) => document.getElementById(id);

  // Lake video: plays silently on a loop on wider screens, unless the visitor prefers reduced motion or is saving data.
  // Phones keep the still picture, so 1.5 MB does not download before anyone asks; the button plays it
  const video = byId('hero-video');
  const toggle = byId('hero-video-toggle');
  const syncVideo = () => {
    toggle.setAttribute('aria-label', (video.paused ? 'Play' : 'Pause') + ' background video');
    toggle.querySelector('.icon-play').toggleAttribute('hidden', !video.paused);
    toggle.querySelector('.icon-pause').toggleAttribute('hidden', video.paused);
  };
  const playVideo = () => video.play().catch(syncVideo);
  video.addEventListener('play', syncVideo);
  video.addEventListener('pause', syncVideo);
  toggle.addEventListener('click', () => (video.paused ? playVideo() : video.pause()));
  const saveData = navigator.connection && navigator.connection.saveData;
  if (!saveData && window.matchMedia('(min-width: 700px) and (prefers-reduced-motion: no-preference)').matches) playVideo();

  // "About" folds away under the welcome letter; the menu, search and shared links open it
  const about = byId('about');
  const openAbout = () => { if (location.hash === '#about') about.open = true; };
  window.addEventListener('hashchange', openAbout);
  document.querySelectorAll('a[href="#about"]').forEach((link) => link.addEventListener('click', () => { about.open = true; }));
  openAbout();

  // The events that have ended are gone already (js/shared.js).
  const [feature, ...later] = document.querySelectorAll('.feature');
  later.forEach((el) => el.remove());
  const eventList = document.querySelector('.event-list');
  if (feature) {
    feature.hidden = false;
    if (eventList) eventList.querySelectorAll('.event').forEach((row) => { if (row.href === feature.href) row.closest('li').remove(); });
  }
  if (eventList && !eventList.children.length) eventList.remove();
  if (!document.querySelector('.feature, .event')) byId('events-line').textContent = 'New events will be posted here.';

  // Carousels: the top of the page and the news. With one slide there is nothing to turn, so the arrows stay hidden.
  // Moves on every 8 seconds, only while on screen and nobody is reading, touching or tabbing through it
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('[data-carousel]').forEach((root) => {
    const track = root.querySelector('[data-track]');
    const controls = root.querySelector('[data-controls]');
    const button = root.querySelector('[data-toggle]');
    if (track.children.length < 2) return;
    let rotating = !saveData && !calm.matches;
    let onScreen = false;
    const setRotating = (on) => {
      rotating = on;
      button.setAttribute('aria-label', (on ? 'Pause' : 'Play') + ' rotating ' + controls.dataset.name);
      button.querySelector('.icon-play').toggleAttribute('hidden', on);
      button.querySelector('.icon-pause').toggleAttribute('hidden', !on);
    };
    const stepWidth = () => (track.children.length > 1 ? track.children[1].offsetLeft - track.children[0].offsetLeft : 0);
    // While stories are still arriving, the last stop is the last story, not the empty cards after it
    const lastStop = () => {
      const empty = track.querySelectorAll(':scope > [aria-hidden]').length;
      return Math.max(0, track.scrollWidth - track.clientWidth - empty * stepWidth());
    };
    const move = (direction) => {
      if (track.children.length < 2) return;
      const step = stepWidth();
      const page = step * Math.max(1, Math.round(track.clientWidth / step));
      const end = lastStop();
      const atEdge = direction > 0 ? track.scrollLeft >= end - 2 : track.scrollLeft <= 2;
      const left = atEdge ? (direction > 0 ? 0 : end) : Math.min(end, track.scrollLeft + direction * page);
      track.scrollTo({ left, behavior: calm.matches ? 'auto' : 'smooth' });
    };
    // Choosing a direction or swiping means the visitor is in charge, so rotation stops
    const arrows = [[root.querySelector('[data-prev]'), -1], [root.querySelector('[data-next]'), 1]];
    arrows.forEach(([arrow, direction]) => arrow.addEventListener('click', () => {
      if (arrow.getAttribute('aria-disabled') === 'true') return;
      setRotating(false);
      move(direction);
    }));
    // With everything already in view the arrows are dimmed. They stay focusable, so nobody loses their place when more stories arrive.
    // After a swipe onto the empty cards they work, to lead back
    const syncArrows = () => arrows.forEach(([arrow]) => arrow.setAttribute('aria-disabled', String(lastStop() <= 2 && track.scrollLeft <= 2)));
    track.addEventListener('scroll', syncArrows, { passive: true });
    new MutationObserver(syncArrows).observe(track, { childList: true, subtree: true, attributeFilter: ['aria-hidden'] });
    new ResizeObserver(syncArrows).observe(track);
    button.addEventListener('click', () => setRotating(!rotating));
    track.addEventListener('touchstart', () => setRotating(false), { passive: true });
    track.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) setRotating(false); }, { passive: true });
    new IntersectionObserver((entries) => { onScreen = entries[entries.length - 1].isIntersecting; }, { threshold: 0.5 }).observe(track);
    setInterval(() => {
      const busy = track.matches(':hover, :focus-within') || document.hidden || document.querySelector('dialog[open]') || root.hasAttribute('data-loading');
      if (rotating && onScreen && !busy) move(1);
    }, 8000);
    // One dot for each slide, so a phone showing one at a time still says how many there are
    const dots = root.querySelector('[data-dots]');
    if (dots) {
      const mark = () => {
        const step = track.children.length > 1 ? track.children[1].offsetLeft - track.children[0].offsetLeft : 1;
        const current = Math.round(track.scrollLeft / step);
        [...dots.children].forEach((dot, i) => dot.classList.toggle('is-current', i === current));
      };
      const draw = () => { dots.replaceChildren(...[...track.children].map(() => document.createElement('i'))); mark(); };
      new MutationObserver(draw).observe(track, { childList: true });
      track.addEventListener('scroll', mark, { passive: true });
      draw();
    }
    setRotating(rotating);
    syncArrows();
    controls.hidden = false;
  });

  // Prayer request: a form that hands the request to the visitor's own email
  const prayerDialog = byId('prayer-dialog');
  const prayerForm = byId('prayer-form');
  const prayerResult = byId('prayer-result');
  const openPrayer = () => {
    if (prayerDialog.open) return;
    prayerForm.hidden = false;
    prayerResult.hidden = true;
    prayerDialog.showModal();
  };
  document.querySelectorAll('[data-open-prayer]').forEach((button) => button.addEventListener('click', openPrayer));
  // A shared link, the other pages' menus and search all end in #prayer: open the form itself
  // Back takes #prayer away again: close the form with it, unless a request is half written (as in js/shared.js)
  const openLinkedPrayer = () => {
    if (location.hash === '#prayer') openPrayer();
    else if (prayerDialog.open && (prayerForm.hidden || !byId('prayer-text').value.trim())) prayerDialog.close();
  };
  window.addEventListener('hashchange', openLinkedPrayer);
  openLinkedPrayer();
  // On arrival the browser jumps to #prayer after the form opens, which takes the focus out of it: give it back
  window.addEventListener('load', () => {
    if (prayerDialog.open && !prayerDialog.contains(document.activeElement)) byId('prayer-title').focus();
  });
  // A request is private: clear it on close so the next person on a shared phone cannot read it
  prayerDialog.addEventListener('close', () => {
    // Drop #prayer, so a reload after closing stays closed and the same link opens the form again
    if (location.hash === '#prayer') history.replaceState(history.state, '', location.pathname + location.search);
    // A link, or the phone menu that has folded away, leaves no button to go back to: continue from the one in the Prayer requests section
    if (document.activeElement === document.body) document.querySelector('#prayer [data-open-prayer]').focus({ preventScroll: true });
    prayerForm.reset();
    prayerEmail.href = churchEmail;
  });
  // There is no server here, so the request is written into the visitor's own email, addressed to the church
  const prayerEmail = byId('prayer-email');
  const churchEmail = prayerEmail.href;
  prayerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const kind = prayerForm.elements.kind.value;
    const name = byId('prayer-name').value.trim();
    const body = byId('prayer-text').value.trim() + (name ? '\n\n' + name : '');
    prayerEmail.href = churchEmail + '?subject=' + encodeURIComponent(kind) + '&body=' + encodeURIComponent(body.replace(/\r?\n/g, '\r\n'));
    prayerForm.hidden = true;
    prayerResult.hidden = false;
    prayerResult.focus();
    prayerEmail.click();
  });
  byId('prayer-back').addEventListener('click', () => {
    prayerForm.hidden = false;
    prayerResult.hidden = true;
    byId('prayer-text').focus();
  });
})();
