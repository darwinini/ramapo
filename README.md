# Ramapo Seventh-day Adventist Church website

TIER: 1 | OVERLAYS: none | STANDARD: 1.18

**Owner:** Darwin Garcia
**Purpose:** tell visitors and members when and where to come, what is coming up, and how to ask for prayer.
**Live:** https://ramaposda.org, published by GitHub Pages from `main`. The `CNAME` file names the address; the domain and its records are at Wix.

Plain HTML, CSS and JavaScript. Nothing to install; the only step after editing `css/` or `js/` is `npm run stamp`.

- `npm run verify` checks the files, then the page in headless Chrome. Needs Node 22 or later and Google Chrome. Run it before every pull request. To save time, run its five parts side by side (`PART=small`, `large`, `pages`, `news` and `text` before `node scripts/verify.mjs`); all five must pass.
- `npm run stamp` after any change to `css/` or `js/`, so browsers fetch the new files together with the page.
- Design decisions: `docs/design/brand-brief.md`. Colours, type and spacing: `css/tokens.css`.
- Events: each one carries its last day as `data-ends="2027-01-16"` and leaves the page the next day, New York time. List events as rows, in date order. One that may take the large spot later also gets a hidden `.feature` above the rows; the first `.feature`, large today, needs no row. Without JavaScript nothing leaves by itself.
- The events page (`events.html`) lists every event by month; `js/events.js` draws its calendar from that list. Add each event there as a card with `data-starts`, `data-ends` and `data-kind` (`music` or `worship`, which sets its color; a new kind needs a name in `js/events.js` and colors in `css/site.css`), and, when part of the flyer crops well, a 2:1 strip of it as `data-picture`, and on the front page too when it should show there.
- The resources page (`resources.html`) holds the 2027 reading plan and the same Bible studies as the front page; change a study in both. `js/resources.js` marks today's chapter and keeps the visitor's check marks on their own device.
- A flyer with something printed wrong: add `data-note="…"` beside its `data-flyer`, on both pages, and the correction shows above the picture.
- `404.html` is what visitors see at an address that does not exist, and it sends visitors from the old Wix pages, such as `/donate`, to where that content is now. The list came from the Internet Archive's copy of the old sitemap (July 2025), without Wix's sample blog posts. It needs JavaScript; without it, visitors see the not-found page and its links.
- News: `js/news.js` reads the North American Division and the Atlantic Union Gleaner each time the page opens. Nobody updates it by hand.
- Top of the page: add a second `.hero-slide` in `index.html` and the arrows and rotation appear.

**To undo a release:** `git revert -m 1 <merge commit>` in a pull request. Pages republishes the previous page after it merges.

## The move to ramaposda.org

In this order, away from a Sabbath or an event:

1. Check that Wix (Domains, Manage DNS Records) lets you edit the A and www records. Stop here if it does not.
2. Merge the pull request that adds `CNAME`. Wait until GitHub's Pages settings show `ramaposda.org` and the build is done.
3. At once, in Wix: replace all the A records with `185.199.108.153`, `185.199.109.153`, `185.199.110.153` and `185.199.111.153`, and set the www CNAME to `darwinini.github.io`. Leave no Wix record on either name.
4. Wait for the certificate, then turn on Enforce HTTPS in the Pages settings. Until then, browsers that knew the Wix site refuse to open the new one, because Wix told them to accept only a secure connection. If no certificate appears, remove the custom domain in the Pages settings and add it again, then pull and check that `CNAME` is still there.
5. Open the front page, www, `/events.html`, `/resources.html`, an old address such as `/donate`, and the news.

**To go back to the Wix site,** restore its records first: A `185.230.63.107`, `185.230.63.171` and `185.230.63.186`; www CNAME `cdn3.wixdns.net`. Revert the merge only after that; the other way round leaves the address pointing at nothing. Keep the Wix plan and its site until the new one has settled.
