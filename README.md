# Ramapo Seventh-day Adventist Church website

TIER: 1 | OVERLAYS: none | STANDARD: 1.18

**Owner:** Darwin Garcia
**Purpose:** tell visitors and members when and where to come, what is coming up, and how to ask for prayer.
**Live:** https://darwinini.github.io/ramapo/, published by GitHub Pages from `main`.

Plain HTML, CSS and JavaScript. Nothing to install; the only step after editing `css/` or `js/` is `npm run stamp`.

- `npm run verify` checks the files, then the page in headless Chrome. Needs Node 22 or later and Google Chrome. Run it before every pull request.
- `npm run stamp` after any change to `css/` or `js/`, so browsers fetch the new files together with the page.
- Design decisions: `docs/design/brand-brief.md`. Colours, type and spacing: `css/tokens.css`.
- Events: each one carries its last day as `data-ends="2027-01-16"` and leaves the page the next day, New York time. List events as rows, in date order. One that may take the large spot later also gets a hidden `.feature` above the rows; the first `.feature`, large today, needs no row. Without JavaScript nothing leaves by itself.
- The events page (`events.html`) lists every event by month; `js/events.js` draws its calendar from that list. Add each event there as a row with `data-starts` and `data-ends`, and on the front page too when it should show there.
- The resources page (`resources.html`) holds the 2027 reading plan and the same Bible studies as the front page; change a study in both. `js/resources.js` marks today's chapter and keeps the visitor's check marks on their own device.
- News: `js/news.js` reads the North American Division and the Atlantic Union Gleaner each time the page opens. Nobody updates it by hand.
- Top of the page: add a second `.hero-slide` in `index.html` and the arrows and rotation appear.

**To undo a release:** `git revert -m 1 <merge commit>` in a pull request. Pages republishes the previous page after it merges.
