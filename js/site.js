(function () {
  'use strict';
  const byId = (id) => document.getElementById(id);

  // Lake video: plays silently on a loop unless the visitor prefers reduced motion or is saving data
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
  if (!saveData && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) playVideo();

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

  // Dialogs: the browser holds focus inside, closes on Escape and returns focus
  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (e) => {
      const box = dialog.getBoundingClientRect();
      const outside = e.target === dialog &&
        (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom);
      if (outside || e.target.closest('[data-close]')) dialog.close();
    });
  });

  // Flyers: plain links to the image, opened in a dialog when scripts run
  const flyerDialog = byId('flyer-dialog');
  const flyerImage = byId('flyer-image');
  const flyerError = byId('flyer-error');
  const flyerFull = byId('flyer-full');
  flyerImage.addEventListener('error', () => {
    if (!flyerImage.getAttribute('src')) return;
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
      flyerImage.src = link.href;
      flyerImage.alt = link.dataset.flyer + ' flyer';
      byId('flyer-title').textContent = link.dataset.flyer;
      flyerFull.href = link.href;
      flyerDialog.showModal();
    });
  });

  // Prayer request: a prototype form that sends nothing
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
  prayerDialog.addEventListener('close', () => prayerForm.reset());
  prayerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    prayerForm.hidden = true;
    prayerResult.hidden = false;
    prayerResult.focus();
  });
})();
