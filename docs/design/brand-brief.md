# Ramapo brand brief

**Status:** approved by Darwin Garcia, 2026-12-13, including Noto Sans, light theme only, no filter bar, and the Bible and table photos. Values: `css/tokens.css`.
Evidence grades: **A** research · **B** convention · **C** preference. Proposed tier: T1.

## Who it is for
Someone in Rockland County, on a phone, deciding whether to come this Saturday; and a member checking a time or a flyer. This is an assumption: no visitor has been interviewed yet.
The page must answer, in order: when and where, what it is like, what is coming up, how to ask for prayer.

## Feel
**Warm, calm, rooted, plain-spoken.** Never: corporate, glossy, sombre, cluttered.
Personality, 1–5: sincerity 5 · competence 3 · sophistication 2 · ruggedness 2 · excitement 1.

## Choices

| Choice | Now | Proposed | Why |
| --- | --- | --- | --- |
| Headings, pastor's letter | Playfair Display | **Noto Serif** | The North American Division names it for callouts and body text; sturdier strokes on a phone (B) |
| Everything else | DM Sans | **Noto Sans** | The Division's font for web; made to pair with Noto Serif; covers Spanish and French; open licence, so we host it ourselves (B) |
| Blue | `#256898` | Kept, for actions only | Approved; sits beside the logo's `#2F557F`; white on it is 5.98:1 (B, C) |
| Cream | Near-grey `#FAF9F6` | **Warmer** `#FBF7EF`, `#F3ECDF` | Approved as warm; today's reads as grey. Warm neutrals suit "sincere" (A) |
| Gold labels | 3.79–4.06:1, fails | `#7E5C1E`, **5.20:1 or better** | Contrast drives legibility (A) |
| Shape | Pills, 5 radii, shadows | One 8px radius; no card shadows | Soft, not bubbly; spacing does the grouping (A) |
| Motion | Cards lift, zoom, fade in | Lake video only; 200ms colour changes | Calm; the lake is the one moving thing (B) |

## Layout rules
- **One left edge** for everything, hero included: 20px margin on phones, 40px on tablets, 1120px column on desktop. Exception: the three club cards (section 9) are centred.
- **One spacing scale:** 4, 8, 16, 24, 40, 64, 96. Each section has 64 above and below on phones, 96 on desktop.
- **One button:** solid blue, 48px tall, 8px corners; white on the lake. Every other action is a text link with a 44px target.
- **Six type sizes, two weights.** Sentence case; no spaced-out capitals.
- **Boxes only for dialogs and form fields.** Lists use a single hairline between rows. Exception: the three club cards (section 9).

## Section by section
1. **Top strip:** removed. Address moves to the hero and the footer; prayer to the menu. Facebook and Instagram return to the footer once we have the church's real page addresses.
2. **Header:** logo and menu, one hairline. Desktop keeps the full menu.
3. **Lake:** left-aligned, one button, and a search bar that opens a picture search of the page. Pause button moves to the top right, clear of the worship times.
4. **Worship times:** a plain list on cream, not a floating card.
5. **Photos:** two large ones instead of four small cards.
6. **Pastor's letter:** kept word for word, without a portrait, white on deep blue with a gold accent.
7. **Events:** no filter bar; six picture rows do not need one, which also ends the empty "Ministries" result. The whole row opens the flyer. The men's flyer shows whole, unframed, its label below it. The December 12 event goes.
8. **Prayer, giving, Bible studies:** three plain rows, not three cards.
9. **Ministries:** Adventurers, Pathfinders and Adventist Youth lead in three centred cards with the world church's own emblems in full colour, logo on top; the other six follow as a list with plain line icons, no tiles. "Twelve" is removed.
10. **About and footer:** the lake photo again under deep blue, then a flat blue footer.

**Revised 2026-12-13:** Darwin Garcia found the first version plain, and approved the emblems, flyer pictures, blue letter, second lake photo and larger times. The club emblems belong to the worldwide Seventh-day Adventist Church and are shown, unaltered, for Ramapo's own clubs.

## Build
Plain CSS replaces the Tailwind CDN, fonts and icons are served from our own files, and images become WebP at display size. Light theme only: a stated exception to the quality bar's dark-theme check.
