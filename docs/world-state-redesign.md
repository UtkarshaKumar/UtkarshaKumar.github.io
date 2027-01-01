# World-State Spec: Personal Site, Field Atlas

Date: 2027-01-01
Owner: Utkarsha Kumar
Scale: Standard (static site, shared shell, instruments, no GPU dependency)

## Frame

- Promise: a personal atlas for writing and work that behaves like one place with changing light, not a stack of pages.
- Job to be done: read essays, see the practice, and reach contact without friction.
- Recipient and viewport: desktop 1280 to 1440 and mobile 390. Content first.
- Must never break: writing sync markers, contact form, Cal.com embed, search index, sitemap, and public title wording.
- Content sources and pipeline: static HTML in this repo, hourly `sync_writing.py` and `sync_projects_and_llms.py`, product pages untouched.
- Privacy and publication constraints: no hire-me framing in visible copy, no publication or push in this branch.

## Governing idea

The site is a field atlas. A persistent left rail holds place, time, and light. One field-light dial retints paper, contour lines, accent, and readout across every page; on mobile the same dial lives inside the menu. The user can choose full, calm, or still motion at any time. Full is the default for everyone, including devices with OS Reduce Motion on; only an explicit choice changes it. The content stays still; the world changes around it.

Motion has three behavior contracts. Full drifts the contour field, eases pointer parallax, and animates page transitions. Calm holds the geometry steady, moves it directly with the pointer, and uses 180ms fades. Still freezes the field, ignores pointer input, and makes every transition instant.

## Layer 1: Contract

| Switch | Values | Default | Storage | Control label |
| --- | --- | --- | --- | --- |
| Motion | full, calm, still | full; stored or URL value applies only when explicitly chosen | ws-motion and ?motion= | Full, Calm, Still |
| Theme | light, dark | saved theme else light | theme | Toggle theme |
| Sound | none | off | none | not used |
| Input | pointer, touch, keyboard | detected | automatic | dial supports drag and keys |

## Layer 2: State

| Field | Type | Values | URL or storage | Drives |
| --- | --- | --- | --- | --- |
| theme | string | light, dark | storage `theme` | token set, canvas color, icons |
| motion | enum | full, calm, still | storage plus URL (applied only with an explicit choice) | canvas loop, pointer easing, transitions, CSS duration, sample strip |
| lightAuto | bool | true, false | storage plus URL | dial follows Bengaluru time |
| lightHour | number | 0 to 24 | storage plus URL `light` | resolved light state |
| lightName | enum | dawn, day, dusk, night | html data-light | CSS tokens, canvas amplitude, readout |
| route | path | page route | browser | rail current link, view transition title |

Combinatorial reach: 4 lights x 2 themes x 3 motion budgets x 8 page templates = 192 visual states from one content model and one shared shell.

## Layer 3: Space

- Persistent shell: fixed rail with mark, kicker, coordinates, numbered sections, local clock, light dial; fixed top bar with motion switcher, theme, and search on desktop. On mobile the header is name plus menu; light, motion, theme, and search live inside the menu.
- Shared objects: rail and top bar have distinct view-transition names; page title morphs via `ws-title`; route fallback is normal navigation.
- Route state mapping: rail marks current section; article and guide pages add a top reading progress line.
- Back or return behavior: browser back keeps shell and stored state; titles return through view transitions where supported.
- Fallback when transitions are unavailable: standard multi-page navigation, shared CSS and script load state from storage.

## Layer 4: Instruments

| Instrument | Inputs | State field | Keyboard and ARIA | Boundary |
| --- | --- | --- | --- | --- |
| Field light dial | drag, arrow keys, Home, End, presets, Auto; rail on desktop, cloned into mobile menu | lightHour, lightAuto, lightName | role slider, aria-valuemin 0, max 24, valuenow, valuetext, preset buttons, Auto pressed state | 0 to 24; Auto returns to Bengaluru time |
| Motion switch | pointer and keyboard buttons | motion | role group, aria-pressed per button | full, calm, still |
| Theme toggle | pointer and keyboard | theme | button aria-label Toggle theme | light, dark |
| Search | Cmd/Ctrl K, click, typing | route query | existing dialog with combobox semantics | existing search index |
| Reading progress | scroll | read position | aria-hidden progress line | 0 to 1 |
| Field canvas | pointer and scroll at full; direct pointer at calm; none at still | lightName, motion | decorative canvas aria-hidden | animate loop only at full; idles on calm and still, hidden tab |

Remove list: duplicate hero dial removed; hero portrait plate removed and moved to About as a small labelled drawing; mobile header reduced from five controls to name and menu; no cursor follower, no audio autoplay, no WebGL dependency, no decorative marquee. Every animated surface maps to state and has a still state.

## Layer 5: Material

- Type roles: Bricolage Grotesque for display and interface titles; ET Book serif for literary section titles, essay body, dial readouts, portrait caption; Instrument Sans for labels and body; mono for dates and clock.
- Color and surface tokens: warm paper, navy-black ink, vermilion accent, low-contrast contour lines, subtle paper grain.
- State tokens: four light states for paper, line, field, glow, and accent; dark theme pairs with each.
- Texture, atmosphere, or sound: contour field canvas in hero, grain overlay, radial glow from light state. No sound.
- Legacy styles that must keep working: product pages untouched, contact form, scheduler iframe, search dialog, mobile menu, theme storage key `theme`.

## Layer 0: Motion tokens

| Role | Value |
| --- | --- |
| fast feedback | 140ms |
| standard feedback | 280ms |
| state repaint | 650ms |
| editorial transition | 1.6s token available |
| easing | cubic-bezier(0.22, 1, 0.36, 1) |

## Fallbacks and kill switches

| Feature | Failure | Fallback |
| --- | --- | --- |
| View transitions | API missing or unsupported | Normal navigation; state persists in storage |
| Field canvas | Canvas unavailable | Glow gradient and static paper still show |
| Motion | Still, hidden tab | Canvas stops, transitions collapse, content unchanged |
| Dial | JS blocked | Content, links, theme bootstrap, and nav still work |
| Search | Index fetch fails | Dialog still opens with empty results, existing behavior |

## Acceptance tests

- [x] Desktop 1280 and mobile 390 captures at recipient size.
- [x] One visible light dial per screen: rail on desktop, menu row on mobile.
- [x] Light dial changes tokens, canvas, labels, and URL; presets and keyboard work; Auto resets.
- [x] Motion and theme controls change state, ARIA, and storage.
- [x] Three motion contracts are distinct: Full drifts and eases, Calm holds geometry steady with direct pointer and quick fades, Still freezes and goes instant.
- [x] Still mode keeps content and navigation. OS Reduce Motion does not change the default; explicit Full, Calm, or Still choices persist and apply at CSS and JS.
- [x] Boundary round-trip: `?light=8.49` stays dawn at 08:29 with aria-valuenow 8.49 after URL rewrite. URL and storage keep up to two decimals without lossy rounding.
- [x] Clock and Auto dial refresh together every 20 seconds.
- [x] Rendered contrast: faint labels pass AA in all light states; About fact labels no longer inherit white from legacy `nth-child` rules.
- [x] Shared URL reproduces state; navigation preserves stored state on another page.
- [x] Search dialog opens and returns matching results.
- [x] Contact form fields and scheduler block render.
- [x] Existing pages keep markup markers for writing and project sync.
- [x] `surface_audit.py` reports every layer signal found. Heuristic only; the decisive tests above and the Codex audit carry the verdict.
- [x] No console errors after removing duplicate view-transition names.
- [ ] Cal.com iframe live load not verified in local headless browser.
- [ ] View transition morph not recorded frame by frame; fallback and console clean verified.

## Evidence

- Local preview command: `python3 -m http.server 8765 --bind 127.0.0.1` from this worktree, open `http://127.0.0.1:8765/`.
- Final screenshots: `BUILD/holotable/ws-final-desktop.png`, `ws-final-full.png`, `ws-final-dusk.png`, `ws-final-dark.png`, `ws-final-mobile.png`, `ws-final-mobile-menu.png`, `ws-final-about.png`. Earlier state captures: `ws-home-dawn.png`, `ws-writing.png`, `ws-article.png`, `ws-contact.png`, `ws-experience.png`, `ws-projects.png`.
- Commands run: `surface_audit.py` (all layers found), browser state tests via headless Chrome with device metrics and Runtime evaluation.
- Known gaps: Cal.com iframe needs a live network check; existing product pages under cloudnest and keyboards stay on their own design system; push and deploy not performed.

## Critique round

One fresh-context critic reviewed the rendered desktop and mobile screens and scored 6/10 with three gaps. Fixes applied:

1. Duplicate hero light dial removed. Desktop keeps the rail dial; mobile clones the same dial into the menu. One visible instrument per screen.
2. Hero portrait plate removed. The illustration now sits on About as a small labelled drawn portrait, so the first screen leads with type and evidence.
3. Mobile header reduced to name and menu. Light, motion, theme, and search moved inside the menu; the portrait no longer clips at the fold.


## Files

- `assets/world-state.css`: material, layout, contract styling, motion contract.
- `assets/world-state.js`: state object, dial, keyboard, clock, canvas field, progress.
- `scripts/sync_writing.py`: article template updated with shell for future syncs.
- `.claude/skills/world-state-design/`: abstract skill and templates outside the site repo.

## Character, motion, and image pass (Jan 1 2027)

Commit `bcfd684` adds three layers from the live research pass on Pangram Pangram, Refs.Gallery motion page 2, and Behance:

- **Layer 6 Character:** inline SVG field sprite in the companion bubble. Full shows open, blinking eyes and a slow seed rotation; Calm is half-lidded; Still closes the eyes and stops all loops. Fixed 18px box, `aria-hidden="true"`, static frame without animation.
- **Layer 0 choreography:** hero name lines use a masked rise with a variable weight settle (440 to 500) in Full, a 180ms fade in Calm, and instant final frames in Still. Clip insets preserve italic descenders at 390px.
- **Layer 5 image system:** procedural writing plates generated by `scripts/sync_writing.py` from index and title initial, with three deterministic variants (paper serif, inverted ink, contour red), inline SVG grain, theme-aware tokens, and `aria-hidden`. 8 on writing, 6 on home latest list; 64px desktop and 48px mobile.
- **Hamburger fix:** all three lines are equal at rest in `assets/styles.css`, all HTML pages, and `scripts/sync_writing.py`; hover morph removed. Asset stamps: `styles.css?v=20270111`, `world-state.css?v=20270112`.

Verified with Playwright at 1280x900, 390x844, 375x667, and 768x1024: no horizontal overflow, no console errors, no plate or title overlap. Computed styles confirm Full, Calm, and Still animation names, durations, and sprite eye transforms. Surface audit now reports 22 of 22 signals OK. Evidence: `BUILD/holotable/artifacts/character-motion-image-research.md`, `new-desk-hero.png`, `new-desk-writing.png`, `new-dark-writing.png`, `new-mob-fold-390.png`, `new-mob-writing-390.png`.

## Product pages on the world-state shell (Jan 1 2027)

CloudNest (`cloudnest/index.html`) now uses the shared `assets/styles.css` and `assets/world-state.css` with state tokens only. Its copy, Gumroad link, requirements, limits, and FAQ are preserved. The old 841-line standalone stylesheet is replaced by a 300-line product layer (`cloudnest/css/styles.css`). Verified at 1280x900 and 390x844: rail, dial, motion contract, theme, mobile menu, no horizontal overflow, zero console errors.

The three standalone product sites were updated locally in their own repos, not pushed:

- `BUILD/keyboard-ai-launch/standalone/publish/keychron-site`: index and install pages, `css/world-state.css`, `css/product-shell.css`, `js/world-state.js`, `fonts/et-book`. Fixed the pre-existing preset playback bug in `js/try-it.js` (focus cancelled playback before it started).
- `BUILD/keyboard-ai-launch/standalone/publish/halo65-site`: index and install pages, same shared layer.
- `BUILD/understudy/standalone/publish/understudy-site`: index page, same shared layer; cloned from live `getunderstudy/getunderstudy.github.io`.

Shared product layer details: `product-shell.css` maps product variables (`--bg`, `--surface`, `--accent`, and others) to world-state tokens, reskins cards, buttons, inputs, and footer to Field Atlas, and restores the shell base rules (nav, mobile menu, skip link) that live in the personal `styles.css`. Each site's old blanket reduced-motion block is gated by `html:not([data-motion-override])` so Full and Calm override OS Reduce Motion.

Verified at 1280x900 and 390x844 across all five standalone pages plus CloudNest: menu hidden on desktop, equal hamburger lines, mobile dial cloned into the menu, no horizontal overflow, zero console errors. Typing preview works on Halo and Keychron; Understudy gate validation returns the Gmail error without navigating. Publishing each product site still needs explicit approval.

### Product page critique round

Fresh-context critic scored the rendered product pages 6/10 and named three gaps. Applied two:

1. Keychron moved the live typing preview into the hero, prefilled with `teh`, and cut the hero to two buttons (Try the typing preview, Install & Restore guide) with Check and Source as text links. The field sits at y 508 to 620 on 1280x900 and y 576 to 688 on 390x844; pressing Space fixes `teh` to `the`.
2. CloudNest crops the welcome screenshot to the right panel at 390px and shortens the caption to "The CloudNest welcome screen."

Rejected: removing the shared author rail. The update brief was to bring product pages onto the world-state system, so the rail, field light, and motion contract stay.

Critique: 6/10 after 1 round. Remaining gap is the intentional shared rail; page-specific proof and readability fixes applied.
