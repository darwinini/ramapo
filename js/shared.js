// Used by every page: the menu, events that end, dialogs and flyers
(function () {
  'use strict';
  const byId = (id) => document.getElementById(id);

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

  // Events leave by themselves the day after their last day (data-ends), by the date in New York
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/New_York' }); // 2026-12-27
  document.documentElement.dataset.today = today;
  document.querySelectorAll('[data-ends]').forEach((el) => { if (el.dataset.ends < today) el.remove(); });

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
  if (!flyerDialog) return;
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
})();
