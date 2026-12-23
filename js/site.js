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

  // Menu on phones and tablets
  const menuButton = byId('menu-button');
  const nav = byId('site-nav');
  const setMenu = (open) => {
    nav.classList.toggle('is-open', open);
    menuButton.setAttribute('aria-expanded', String(open));
  };
  menuButton.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a, button')) setMenu(false);
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.site-header')) setMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) {
      setMenu(false);
      menuButton.focus();
    }
  });

  // "About" folds away under the welcome letter; the menu, search and shared links open it
  const about = byId('about');
  const openAbout = () => { if (location.hash === '#about') about.open = true; };
  window.addEventListener('hashchange', openAbout);
  document.querySelectorAll('a[href="#about"]').forEach((link) => link.addEventListener('click', () => { about.open = true; }));
  openAbout();

  // Events leave by themselves the day after their last day (data-ends), by the date in New York.
  // The first featured event still to come is the large one, so it does not also need its row
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/New_York' }); // 2026-12-27
  document.querySelectorAll('[data-ends]').forEach((el) => { if (el.dataset.ends < today) el.remove(); });
  const [feature, ...later] = document.querySelectorAll('.feature');
  later.forEach((el) => el.remove());
  const eventList = document.querySelector('.event-list');
  if (feature) {
    feature.hidden = false;
    if (eventList) eventList.querySelectorAll('.event').forEach((row) => { if (row.href === feature.href) row.closest('li').remove(); });
  }
  if (eventList && !eventList.children.length) eventList.remove();
  if (!document.querySelector('.feature, .event')) byId('events-line').textContent = 'New events will be posted here.';

  // Dialogs: the browser holds focus inside, closes on Escape and returns focus
  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (e) => {
      const box = dialog.getBoundingClientRect();
      const outside = e.target === dialog &&
        (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom);
      // A stray tap outside must not wipe a request someone is writing; Escape and the close button still work
      const writing = [...dialog.querySelectorAll('textarea')].some((field) => !field.closest('[hidden]') && field.value.trim());
      if ((outside && !writing) || e.target.closest('[data-close]')) dialog.close();
    });
  });

  // Flyers: plain links to the image, opened in a dialog when scripts run
  const flyerDialog = byId('flyer-dialog');
  const flyerImage = byId('flyer-image');
  const flyerError = byId('flyer-error');
  const flyerFull = byId('flyer-full');
  const flyerLoading = byId('flyer-loading');
  const flyerLoaded = () => { flyerLoading.textContent = ''; };
  flyerImage.addEventListener('load', flyerLoaded);
  flyerImage.addEventListener('error', () => {
    if (!flyerImage.getAttribute('src')) return;
    flyerLoaded();
    flyerImage.hidden = true;
    flyerFull.hidden = true;
    flyerError.hidden = false;
  });
  document.querySelectorAll('[data-flyer]').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      flyerError.hidden = true;
      flyerImage.hidden = false;
      flyerFull.hidden = false;
      flyerImage.removeAttribute('src');
      flyerLoading.textContent = 'Loading the flyer…';
      flyerImage.src = link.href;
      if (flyerImage.complete && flyerImage.naturalWidth) flyerLoaded();
      flyerImage.alt = link.dataset.flyer + ' flyer';
      byId('flyer-title').textContent = link.dataset.flyer;
      flyerFull.href = link.href;
      // data-note corrects something printed wrong in the picture
      byId('flyer-note').textContent = link.dataset.note || '';
      byId('flyer-note').hidden = !link.dataset.note;
      flyerDialog.showModal();
    });
  });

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
    const move = (direction) => {
      if (track.children.length < 2) return;
      const step = track.children[1].offsetLeft - track.children[0].offsetLeft;
      const page = step * Math.max(1, Math.round(track.clientWidth / step));
      const end = track.scrollWidth - track.clientWidth;
      const atEdge = direction > 0 ? track.scrollLeft >= end - 2 : track.scrollLeft <= 2;
      const left = atEdge ? (direction > 0 ? 0 : end) : track.scrollLeft + direction * page;
      track.scrollTo({ left, behavior: calm.matches ? 'auto' : 'smooth' });
    };
    // Choosing a direction or swiping means the visitor is in charge, so rotation stops
    root.querySelector('[data-prev]').addEventListener('click', () => { setRotating(false); move(-1); });
    root.querySelector('[data-next]').addEventListener('click', () => { setRotating(false); move(1); });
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
    controls.hidden = false;
  });

  // Prayer request: a form that hands the request to the visitor's own email
  const prayerDialog = byId('prayer-dialog');
  const prayerForm = byId('prayer-form');
  const prayerResult = byId('prayer-result');
  document.querySelectorAll('[data-open-prayer]').forEach((button) => {
    button.addEventListener('click', () => {
      prayerForm.hidden = false;
      prayerResult.hidden = true;
      prayerDialog.showModal();
    });
  });
  // A request is private: clear it on close so the next person on a shared phone cannot read it
  prayerDialog.addEventListener('close', () => {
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
