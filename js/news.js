/* Adventist news, read live from the publishers each time the page opens. Nothing to update by hand.
   To add a source, such as Adventist News Network once it allows automated reading, add one entry to SOURCES. */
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
  status.textContent = 'Loading the latest stories…';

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
    const credit = caption.match(/\b(?:photos?|image)\b[^:.]{0,12}(?::|\bby\b)\s*(.{3,80})$/i);
    return {
      source: source.name,
      title: plain(post.title.rendered),
      summary: plain(post.excerpt.rendered).replace(/\s*(\[…\]|\[\.\.\.\]|…|Read more.*)$/i, '…'),
      link: post.link,
      date: new Date(post.date_gmt + 'Z'),
      photo: sizes.find((s) => s.width >= 720) || sizes[sizes.length - 1],
      credit: credit ? credit[1].replace(/[.\s]+$/, '') : '',
      // Agency pictures are licensed to the publisher, not to us
      agency: /getty|shutterstock|istock|adobe ?stock|stock photo/i.test(caption),
    };
  };

  const readSource = async (source) => {
    const query = '?per_page=12&_embed=wp:featuredmedia&_fields=title,excerpt,link,date_gmt,_links,_embedded';
    const answer = await fetch(source.site + '/wp-json/wp/v2/' + source.type + query, { signal: AbortSignal.timeout(10000) });
    if (!answer.ok) throw new Error(source.name + ' answered ' + answer.status);
    return (await answer.json())
      .map((post) => readStory(source, post))
      .filter((s) => s.title && s.photo && !s.agency && from(source.site, s.link))
      .slice(0, PER_SOURCE);
  };

  const fill = (slot, story, index) => {
    const card = document.getElementById('news-card').content.cloneNode(true);
    const put = (part, words) => { card.querySelector('[data-' + part + ']').textContent = words; };
    const img = card.querySelector('img');
    card.querySelector('a').href = story.link;
    // Read aloud as the headline, not the whole card
    card.querySelector('a').setAttribute('aria-label', story.title + '. Learn more (opens in a new tab)');
    img.src = story.photo.url;
    put('source', story.source);
    put('date', story.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }));
    put('title', story.title);
    put('summary', story.summary);
    put('credit', story.credit ? 'Photo: ' + story.credit : 'Photo via ' + story.source);
    slot.id = 'news-' + (index + 1);
    slot.dataset.find = 'News';
    slot.dataset.thumb = story.photo.url;
    slot.dataset.keys = 'noticias world church ' + story.source;
    slot.removeAttribute('aria-hidden');
    slot.replaceChildren(card);
  };

  Promise.allSettled(SOURCES.map(readSource)).then((answers) => {
    const stories = answers.flatMap((a) => a.value || []).sort((a, b) => b.date - a.date);
    stories.slice(0, slots.length).forEach((story, i) => fill(slots[i], story, i));
    slots.slice(stories.length).forEach((slot) => slot.remove());
    // Arrows only where there is something to turn: three stories fit a wide screen, one fits a phone
    section.classList.toggle('is-few', stories.length <= 3);
    section.classList.toggle('is-single', stories.length === 1);
    // Nothing could be read: say so, keep the links to each publisher, drop the empty carousel
    section.classList.toggle('is-empty', !stories.length);
    status.textContent = stories.length ? lead : 'We could not load the latest stories just now. You can read them on each site:';
  });
})();
