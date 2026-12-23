/* Adventist news, read live from the publishers each time the page opens. Nothing to update by hand.
   To add a source, such as Adventist News Network once it allows automated reading, add one entry to SOURCES.
   With three sources, raise the number of cards in index.html: while the news is on screen, cards already shown stay,
   so the first two publishers could fill every card before the third arrives. */
(function () {
  'use strict';
  const SOURCES = [
    { name: 'North American Division', site: 'https://www.nadadventist.org', type: 'news', photos: 'https://assets.adventistconnect.org' },
    { name: 'Atlantic Union Gleaner', site: 'https://atlanticuniongleaner.org', type: 'posts', photos: 'https://atlanticuniongleaner.org' },
  ];
  const PER_SOURCE = 3;
  const track = document.getElementById('news-track');
  const slots = Array.from(track.children);
  const section = document.getElementById('news');
  const status = document.getElementById('news-status');
  const lead = status.textContent;
  const apology = 'We could not load the latest stories just now. You can read them on each site:';
  status.textContent = 'Loading the latest stories…';
  section.toggleAttribute('data-loading', true);

  // Their text arrives as HTML. Read the words only, so nothing from another site can run here
  const plain = (html) => new DOMParser().parseFromString(html || '', 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
  const from = (site, url) => typeof url === 'string' && url.startsWith(site + '/');

  const readStory = (source, post) => {
    const media = ((post._embedded || {})['wp:featuredmedia'] || [])[0] || {};
    const sizes = Object.values((media.media_details || {}).sizes || {})
      .map((s) => ({ url: s.source_url, width: Number(s.width), ratio: s.width / s.height }))
      .filter((s) => from(source.photos, s.url) && s.width >= 600 && s.width <= 1600 && s.ratio > 1.2 && s.ratio < 1.9)
      .sort((a, b) => a.width - b.width);
    const caption = plain((media.caption || {}).rendered);
    const credit = caption.match(/\b(?:photos?|images?)(?:\s*:|\s+(?:provided\s+|taken\s+)?by\b|\s+courtesy(?:\s+of)?\b)\s*(.{3,80})$/i);
    return {
      source: source.name,
      title: plain(post.title.rendered),
      link: post.link,
      date: new Date(post.date_gmt + 'Z'),
      photo: sizes.find((s) => s.width >= 720) || sizes[sizes.length - 1],
      credit: credit ? credit[1].replace(/[.\s]+$/, '') : '',
      // Agency pictures are licensed to the publisher, not to us
      agency: /getty|shutterstock|istock|adobe ?stock|stock photo|alamy|associated press|reuters|dreamstime|depositphotos/i.test(caption),
    };
  };

  // One badly formed post is skipped, so it cannot take the publisher's other stories with it
  const tryStory = (source, post) => {
    try {
      return readStory(source, post);
    } catch (error) {
      console.warn('News: skipped a post from ' + source.name, error);
      return null;
    }
  };

  const readSource = async (source) => {
    const query = '?per_page=12&_embed=wp:featuredmedia&_fields=title,link,date_gmt,_links,_embedded'
      // The division's server caches its answer with permission for whichever site asked first. Naming our own
      // site gives us our own copy; without it, another site asking first locks us out (seen 2026-12-13)
      + '&for=' + encodeURIComponent(location.origin);
    const answer = await fetch(source.site + '/wp-json/wp/v2/' + source.type + query, { signal: AbortSignal.timeout(10000) });
    if (!answer.ok) throw new Error(source.name + ' answered ' + answer.status);
    return (await answer.json())
      .map((post) => tryStory(source, post))
      .filter((s) => s && s.title && !Number.isNaN(s.date.getTime()) && s.photo && !s.agency && from(source.site, s.link))
      .slice(0, PER_SOURCE);
  };

  const fill = (slot, story, index) => {
    const card = document.getElementById('news-card').content.cloneNode(true);
    const put = (part, words) => { card.querySelector('[data-' + part + ']').textContent = words; };
    const img = card.querySelector('img');
    const credit = card.querySelector('[data-credit]');
    card.querySelector('a').href = story.link;
    // Read aloud as the headline, not the whole card
    card.querySelector('a').setAttribute('aria-label', story.title + '. Read story (opens in a new tab)');
    // A photo that will not load leaves its quiet block, without a credit for a picture nobody can see
    img.addEventListener('error', () => { credit.textContent = ''; });
    img.src = story.photo.url;
    put('source', story.source);
    put('date', story.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }));
    put('title', story.title);
    put('credit', story.credit ? 'Photo: ' + story.credit : 'Photo via ' + story.source);
    slot.id = 'news-' + (index + 1);
    slot.dataset.find = 'News';
    slot.dataset.thumb = story.photo.url;
    slot.dataset.full = story.photo.url;
    slot.dataset.keys = 'noticias world church ' + story.source;
    slot.removeAttribute('aria-hidden');
    slot.replaceChildren(card);
  };

  // Each publisher's stories go up as soon as they arrive, so a slow one does not hold back the other.
  // Newest first, except that cards someone may be looking at stay where they are and later ones join after them
  const inUse = () => {
    const box = track.getBoundingClientRect();
    return (box.top < window.innerHeight && box.bottom > 0) || track.contains(document.activeElement) || !!document.querySelector('dialog[open]');
  };
  let shown = [];
  const add = (stories) => {
    const kept = inUse() ? shown : [];
    const rest = shown.slice(kept.length).concat(stories).sort((a, b) => b.date - a.date);
    const next = kept.concat(rest).slice(0, slots.length);
    next.forEach((story, i) => { if (i >= kept.length) fill(slots[i], story, i); });
    shown = next;
    if (stories.length) status.textContent = 'Loading more stories…';
    return stories;
  };

  Promise.allSettled(SOURCES.map((source) => readSource(source).then(add))).then((answers) => {
    const missing = SOURCES.filter((source, i) => {
      if (answers[i].status === 'rejected') console.warn('News: could not read ' + source.name, answers[i].reason);
      return !(answers[i].value || []).length;
    });
    slots.slice(shown.length).forEach((slot) => slot.remove());
    // Arrows only where there is something to turn: three stories fit a wide screen, one fits a phone
    section.classList.toggle('is-few', shown.length <= 3);
    section.classList.toggle('is-single', shown.length === 1);
    // Nothing could be read: say so, keep the links to each publisher, drop the empty carousel
    section.classList.toggle('is-empty', !shown.length);
    if (!shown.length) status.textContent = apology;
    else if (missing.length) status.textContent = 'The latest from the ' + shown[0].source + '. We could not load stories from the ' + missing[0].name + ' just now.';
    else status.textContent = lead;
  }).catch((error) => {
    console.error('News: could not be shown', error);
    section.classList.add('is-empty');
    status.textContent = apology;
  }).finally(() => section.removeAttribute('data-loading'));
})();
