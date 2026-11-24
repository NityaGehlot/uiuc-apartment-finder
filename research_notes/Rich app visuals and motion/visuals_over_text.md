# Replacing Walls of Text with Visual UI Elements (Student Apartment Finder)

Scope: visual components (chips, badges, stat blocks, icon and number pairs, micro-charts, comparison visuals, cards, progressive disclosure) and how each applies to the UIUC apartment finder (side panel, listing cards, compare table, class schedule commute times, roommate shortlist, chat). Brand colors: Illini Blue #13294B, Illini Orange #FF5F05. Research date 2026-11-23. Primary sources were favored. Several product claims could only be checked through secondary sources, and those are marked.

## How do data-rich consumer products present facts visually instead of as sentences?

### Takeaway
Leading products share one recipe. They put a few key facts in large type at the top, move media up front, group the remaining details into named sections, and use icons that stay consistent across the app. Narrative "highlights" prose is often seen as low value.

### Cited Findings
- **Zillow, 2023 property-page redesign (its largest in 5 years):**
  - Wider single-scroll layout, with "larger fonts for the most important facts" (square footage, Zestimate, lot size, home type). Photos and 3D tours moved to the top, and clicking a photo opens a full-screen, editorial-style layout.
  - The iOS app groups details into named sections ("What's Special", "Market Value", "Monthly Cost", "Neighborhood") to cut scrolling.
  - Source: [Zillow press release](https://zillow.mediaroom.com/2023-10-23-Zillow-unveils-a-new-look-for-property-pages,-their-biggest-redesign-in-5-years?mobile=No)
- **Walk Score and Bike Score on listings:**
  - Zillow shows Walk Score and Transit Score on millions of properties through the Walk Score APIs, and added Bike Score in a hack week. ([Zillow news](https://www.zillow.com/news/new-bike-score-feature))
  - Redfin shows Walk, Transit and Bike Scores and lets people filter search by them. ([Redfin news](https://www.redfin.com/news/redfin-adds-new-features/))
  - The score is a number from 0 to 100 paired with a short verbal band: 90–100 "Walker's Paradise", 70–89 "Very Walkable", 50–69 "Somewhat Walkable", 0–49 "Car-Dependent". ([Homes.com](https://www.homes.com/learn/walk-bike-and-transit-scores/)) This number-plus-label pattern is a good model for commute scores.
- **Airbnb, 2025 Summer Release:**
  - Redesigned app with new icons the team built up over a couple of years and calls "useful, universal, and playful". Softer, more curved edges and subtle motion. ([It's Nice That](https://www.itsnicethat.com/articles/airbnb-app-redesign-140525); [Airbnb 2025 Summer Release](https://news.airbnb.com/en-in/2025-summer-release-now-you-can-airbnb-more-than-an-airbnb/))
  - Trips changed from a plain list into a "living itinerary". ([It's Nice That](https://www.itsnicethat.com/articles/airbnb-app-redesign-140525))
  - Airbnb has added more than 40 amenity options, grouped by area, with a popular-amenities section. ([Airbnb host resources](https://www.airbnb.com:443/resources/hosting-homes/a/adding-and-editing-amenities-is-easier-than-ever-292))
  - Airbnb tested putting title and rating above the photos, with quick links to reviews, photos and the overview. In comments on that test, guests called "Home Highlights" low value and said house rules were buried. ([Airbnb community post](https://community.withairbnb.com/t5/Airbnb-updates/We-re-testing-a-fresh-new-look-for-your-listing/m-p/1184012), undated)
  - Mashvisor claims that Airbnb now tailors which highlights a guest sees. This is unverified and not from Airbnb. ([Mashvisor](https://www.mashvisor.com/blog/airbnb-changed-how-guests-book/amp/))
- **Citymapper journey cards** (secondary sources):
  - Routes appear as rows of mode icons with color coding (subway, bus, walk), and multiple route options are shown side by side. ([Desirability Lab](https://desirabilitylab.com/backfill/backfill-2024-128-citymapper-route-options))
  - A trip is broken into stages that users swipe through. A Pratt critique suggests a colored highlight to mark each stage as current, upcoming or done. ([Pratt IxD critique](https://ixd.prattsi.org/2026/09/design-critique-citymapper/))
  - Icons imitate local vehicles and signage so riders recognize each mode quickly. ([Via](https://ridewithvia.com/resources/why-we-love-citymapper-an-award-winning-journey-planning-app))
  - The convention comes from transit maps: one color per route, plus named stop icons. ([Wikipedia: Transit map](https://www.wikipedia.org/wiki/Transit_map))

### Inferences
- **Side panel:** Follow Zillow's order.
  - Photo gallery on top.
  - A stat row in larger type: price per bed, beds and baths, walk minutes to the student's main building.
  - Named sections below (Floor plans, Costs and fees, Amenities, Nearby, Reviews, Commute).
  - Drop any free-text "description" blurb, or collapse it.
- **Commute:** Use Citymapper-style segment strips, for example `[walk icon] 4 > [bus icon, 22 Illini] 9 > [walk icon] 3 = 16 min`. Color each MTD route with its own route color, and always show the route number as text.
- **Walkability:** Pair the number with a band label ("12 min · Easy walk") rather than a bare score.

### Gaps
- I could not fetch primary documentation on how Google Maps place cards, Strava or Apple Fitness stat layouts, Robinhood, Linear or Notion present facts. Mobbin and teardown pages were not retrieved. Any claims about those products (for example, Apple's Activity rings as progress rings, or Google Maps showing "Popular times" as a bar histogram) come from general knowledge only and should be checked before anyone cites them.
- Exact styling details of the Zillow and Redfin fact icons (size, stroke) were not found.

## Which micro data-visualization forms suit comparing apartments?

### Takeaway
Use word-sized graphics. Bullet graphs and range bars work for rent and fees against a budget, inline bars work for minutes, and sparklines work only where there is a real time series, such as price history. Linear forms beat gauges and rings when space is tight.

### Cited Findings
- **Sparklines (Tufte):**
  - Defined as "a small intense, simple, word-sized graphic with typographic resolution". About 14 letterspaces can hold a year of daily data. Aspect ratios run from about 5:1 to 20:1, and slopes should be banked to about 45°.
  - Mark the newest value with a colored dot tied to its number, mark the high and low in a second color, and shade the "normal range" as a light gray band.
  - No frames, boxes or backgrounds, and avoid stoplight coloring.
  - Source: [Tufte, Sparkline theory and practice](https://www.edwardtufte.com/notebook/sparkline-theory-and-practice-edward-tufte/)
- **Bullet graphs (Stephen Few):**
  - Parts: a text label, one linear scale, the featured measure (bar), one or two comparative markers (a tick, such as a target), and two to five qualitative bands in shades of one hue, which keeps them color-blind safe.
  - Built to replace gauges, which Few judged to take a lot of space for little information.
  - Bars start at zero. If the scale cannot start at zero, the featured value becomes a dot or an X.
  - Variants exist for "lower is better" measures such as expenses.
  - Sources: [Few spec, hosted by Telerik](https://www.telerik.com/docs/default-source/blogs-docs/bullet_graph_design_spec-pdf); [Wikipedia: Bullet graph](https://en.wikipedia.org/wiki/Bullet_graph); [Tableau](https://www.tableau.com/en-gb/chart/what-is-bullet-graph). The PDF was not opened directly; these details come from snippets.
- **Range plots (Datawrapper):**
  - A range plot connects two dots with a bar. It emphasizes the gap while still showing both values, and the ends are labeled directly.
  - Arrow plots emphasize change (from one value to another).
  - Source: [Datawrapper blog](https://datawrapper.de/blog/new-arrow-and-range-plots)
- **Charts inside tables (Datawrapper):**
  - Table columns can be rendered as bar charts or sparklines. Bars always start at zero, while lines need not.
  - Sharing one y-range across sparklines of different sizes can flatten some of them.
  - Sources: [Datawrapper Academy](https://www.datawrapper.de/academy/how-to-add-bar-charts-line-charts-to-tables); [Datawrapper blog](https://www.datawrapper.de/blog/newtables/)

### Inferences
| Apartment fact | Visual | Styling notes |
|---|---|---|
| Rent per bed across floor plans ($799–$1,149) | Range bar on a shared market scale (for example $500–$1,800), with a dot at each end and labels at both ends | 6px track in light gray, range in Illini Blue, and an orange tick for the user's budget (Few's comparative marker) |
| Rent vs. budget | Bullet graph: bar = rent, tick = budget, 2–3 blue-tint bands (cheap, typical, high) | "Lower is better," so the band order is reversed. Print the $ value as text next to it |
| Walk, bike, bus and drive minutes to each class | Inline horizontal bars that start at zero, on a shared max (for example 30 min), with a mode icon and a number | Same scale across apartments so lengths can be compared |
| Total monthly cost (rent + utilities + fees) | Stacked bar of 2–4 segments, each labeled | Segments separated by 2px white gaps, not only by hue |
| Availability (units left, move-in date) | Short text plus a small dot badge ("3 left") | Avoid charts here |
| Price history, if scraped over time | Tufte sparkline, ~80×20px, with an orange dot at the latest value and that value printed after it | Use only with at least 4 data points |
| Amenities | Icon grid, not a chart | See the next section |
- Avoid progress rings for prices and minutes. Few's argument against gauges (lots of space, little information) applies to them. Keep rings for true "X of Y complete" states, such as roommate votes in ("2 of 3 voted").

### Gaps
- I found no 2024–2026 empirical study comparing range bars and bullet graphs in consumer apps. The recommendations above follow the authors' principles rather than test data.

## How should a comparison table be made visual?

### Takeaway
The biggest win is to hide the rows where all apartments match ("Only show differences"), with highlighting as the fallback. Add sticky column headers, grouped rows, and restrained cell visuals (inline bars, a single "best" marker, check and dash icons). Always pair color with text or an icon.

### Cited Findings
- **Baymard usability testing on comparison tools** ([Baymard](https://baymard.com/blog/user-friendly-comparison-tools)):
  - The most useful aid was an "Only show differences" toggle, because users wasted time scrolling past matching specs.
  - Highlighting the rows that differ is an acceptable fallback, but it makes users do more work.
  - Keep product names, thumbnails and prices sticky while scrolling.
  - Group attributes into categories, and use row lines or alternating shading.
- **Other comparison-table guidance:**
  - Use color to mark differences, but too many colors make the table messy. ([LogRocket](https://blog.logrocket.com/ux-design/design-feature-comparison-tables))
  - Compare up to about five items. ([Line25](https://line25.com/ui-ux-design/comparison-table), secondary)
  - A gray highlight can read as "disabled", so avoid ambiguous tints. ([Ubuntu discourse](https://discourse.ubuntu.com/t/comparison-table/12647))
  - Smashing Magazine's feature-comparison guide also covers sticky headers and difference toggles. ([Smashing](https://smashingmagazine.com/2017/08/designing-perfect-feature-comparison-table/)) It predates 2024.
- NN/g notes that cards make comparison harder because their structure varies, so comparing calls for a table or list rather than cards. ([NN/g, Cards](https://www.nngroup.com/articles/cards-component/))

### Inferences
- **Compare screen spec:**
  - (1) A sticky header row with a photo thumbnail, name and rent per bed.
  - (2) An "Only differences" switch, on by default.
  - (3) Row groups: Cost, Space, Commute, Amenities, Reviews.
  - (4) In numeric rows, a thin inline bar under each number, scaled across the row.
  - (5) One "Best" marker per row: an orange-outlined cell with a small trophy or star icon and the word "Lowest" or "Shortest". Avoid a full heat map, because that is the "too many colors" trap.
  - (6) Amenities: a check icon in Illini Blue for yes and a gray dash for no, with an `aria-label` of "Yes" or "No". Never use color alone.
  - (7) A maximum of 4–5 apartments, with horizontal scroll and a sticky first column on phones.
- If heat-map tinting is used at all, use a single-hue sequential scale (light to dark Illini Blue) for one metric only, such as cost, and keep the number visible.

### Gaps
- No NN/g article specific to comparison tables was retrieved.

## Progressive disclosure: what to show first vs. hide; accordions vs. tabs vs. "show more"

### Takeaway
Show what most users need most often, and keep together the items they use together. Limit disclosure to two levels and label each trigger clearly. Accordions suit independent sections that users only partly read. Avoid them when users need everything or must combine information across sections.

### Cited Findings
- **NN/g, progressive disclosure** ([NN/g](https://www.nngroup.com/articles/progressive-disclosure/)):
  - Put frequently needed features first. Anything on the first screen signals importance, so choose the initial set using task analysis and usage data, and validate it with testing.
  - Keep together features that people use together.
  - Make the path to the next level obvious, with a label that sets clear expectations.
  - Two levels is the practical maximum. Most users never open the secondary level.
  - Staged disclosure (wizards) fails when the steps depend on each other.
- **NN/g, accordions** ([NN/g](https://www.nngroup.com/articles/accordions-on-desktop/)):
  - Use accordions when users need only a few pieces, when sections are independent (FAQs, product details), or when the screen is small.
  - Avoid them when users need most of the content, must combine panels, the page has little content, the hierarchy is deep, headings are hard to write, or key information would be hidden.
  - Best practices: descriptive headings, a caret or plus icon, the whole header clickable, several panels open at once, Expand All, critical content kept outside, and headings that work as buttons announcing their state.
  - Alternatives: one long page, tabs or local navigation, anchor links.
- **NN/g, cards** ([NN/g](https://www.nngroup.com/articles/cards-component/)):
  - A card is a snapshot meant to encourage a click through to details. The whole card is clickable, and shadows, borders or a contrasting background signal that.
  - Cards are good for browsing and mixed content, and poor for searching, comparing or very similar items.
  - Top-left content is the most discoverable.
- **Hover cards and tooltips:**
  - Design systems use hover cards to show extra actions on hover, and tooltips to show truncated titles. ([Oklahoma design system](https://oklahoma.gov/branding/web-design/components/containers/card.html); [Trimble Modus](https://modus.trimble.com/components/xr/cards/styles/))
  - Chrome's guidance treats a card as a visual pattern whose behavior should match its content. ([Chrome dev guidance](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/card.md.txt))

### Inferences
- **Side panel, level 1 (always visible):**
  - Photos.
  - A stat row: price per bed range, beds and baths, walk minutes to the first class.
  - 4–6 top amenity chips.
  - The commute summary bar.
  - Rating stars with a count.
- **Side panel, level 2:**
  - Accordions for Floor plans, Fees, All amenities, Nearby places and Reviews. Allow several open at once and give each a specific heading ("Floor plans · 5 options from $799").
  - Never put cost or commute inside a collapsed panel, because those are the decision drivers. Cost and commute are used together, so keep them adjacent.
- **"Show more" vs. pagination:** Use "+12 more amenities" chips that expand in place. The app already uses pages of six arrows for search results, which is fine for browsing.
- **Tabs:** Use them only for parallel views of the same object, for example Walk | Bike | Bus | Drive on the schedule screen. Tabs fit there because users compare one mode at a time.
- **Hover cards:** On desktop, hovering a map pin or a roommate avatar can show a mini card (photo, price, minutes). On touch, a tap must open the same content, because hover is not available.
- **Listing cards:** Make the entire card clickable, show the photo first, and put price and minutes at the top-left. Keep the save heart as a separate secondary action.

### Gaps
- No NN/g article specific to tabs vs. accordions (2024–2026) was retrieved.

## Component catalog: chips, badges, stat blocks, icon + number, avatars, galleries, timelines

### Takeaway
Material 3 conventions give safe defaults: 32dp chips with 8dp corners in four types (assist, filter, input, suggestion), and badges as a 6dp dot or a 16dp count pill. Apply them sparingly and keep one meaning per color.

### Cited Findings
- **Chip types:**
  - Filter chips filter content.
  - Suggestion chips offer dynamic suggestions.
  - Assist chips help users act or get context.
  - Input chips represent information the user entered.
  - Sources: [Android Developers](https://developer.android.com/develop/ui/compose/quick-guides/content/create-chip); [Material Web](https://material-web.dev/components/chip/)
- **Chip sizing:**
  - Height is commonly 32dp, with compact variants of 24–28dp.
  - Corners use M3's "small" shape (8dp), according to the Material Web tokens. One library listed 16dp for assist chips, which looks like an outlier.
  - Sources: [Material Web](https://material-web.dev/components/chip/); [Koder design system](https://kds.koder.dev/en-US/reference/components-chips.html); [bevy_material_ui](https://docs.rs/crate/bevy_material_ui/latest/source/src/chip.rs). The official m3.material.io spec page returned no content to the fetcher.
- **Badges:**
  - A small dot badge is 6dp. A large count badge is 16dp tall, with a 16dp minimum width and 4dp horizontal padding.
  - Most sources agree on these values, but some libraries use an 8dp dot.
  - Sources: [bevy_material_ui](https://docs.rs/crate/bevy_material_ui/latest/source/src/badge.rs); [Koder spec](https://meta.koder.dev/specs/components/badges/); [Firefox Acorn](https://acorn.firefox.com/latest/mobile/components/badges/android-fKCBlzbM). The official M3 page was not confirmed.
- **Photo grids:** Photo collections work better in a plain grid than as separate cards, when a click only enlarges the photo. ([NN/g, Cards](https://www.nngroup.com/articles/cards-component/))
- **Full-screen galleries:** Zillow opens photos into a full-screen editorial layout. ([Zillow](https://zillow.mediaroom.com/2023-10-23-Zillow-unveils-a-new-look-for-property-pages,-their-biggest-redesign-in-5-years?mobile=No))
- **Stage timelines:** Citymapper breaks a trip into swipeable stages with current, upcoming and done states. ([Pratt critique](https://ixd.prattsi.org/2026/09/design-critique-citymapper/))

### Inferences (applied to app screens)
- **Amenity chips** (assist or display style):
  - 32px tall, 8px radius, 12px horizontal padding, 18px line icon (the app already uses Tabler), 14px label.
  - Neutral fill (#F1F3F6 or similar), with Illini Blue icon and text.
  - Show at most 6 and end with a "+N more" chip.
- **Filter chips on search** (price, beds, "under 15 min to Siebel", furnished, pets):
  - The selected state uses an Illini Blue fill, white text and a leading check.
  - Unselected chips use a 1px outline.
- **Badges:**
  - An orange count pill on the Chat and Roommates tabs for unread items or new votes.
  - Text badges on listing cards ("2 floor plans left", "Price updated Nov 20"), 20–24px tall, used sparingly.
  - Reserve Illini Orange for attention and action, and use Illini Blue for identity and structure.
- **Stat blocks:**
  - A 3–4 cell row, each cell holding a large number (20–24px, semibold), a unit, and a small gray label below. For example: "$849 /bed", "2 bd · 2 ba", "11 min walk", "4.1 ★ (38)".
- **Icon + number pairs** for walk, bike, bus and drive:
  - Tabler `walk` / `bike` / `bus` / `car` icon plus a number plus "min", in a fixed order and at fixed widths so values line up down a list.
- **Avatars (roommates shortlist):**
  - A stack of 24–28px circles with initials, overlapping by -6px and outlined in white, shown on each shortlisted apartment card.
  - A vote tally as small thumbs-up or thumbs-down icons with counts, or a segmented "2 of 3 yes" bar.
- **Schedule timeline:**
  - A day column with class blocks. Between consecutive classes, a connector labeled with travel time from the chosen apartment, flagged orange when the travel time is longer than the gap.
- **Photo gallery:** A hero image plus a 4-tile grid on desktop, a swipe carousel with dot indicators on phones, and full-screen viewing on tap.

### Gaps
- Exact official M3 values could not be fetched from m3.material.io, so cross-check the numbers above with the M3 site before treating them as canonical.

## Accessibility of these visuals

### Takeaway
Every visual needs two things. It must contrast at least 3:1 with adjacent colors (WCAG 1.4.11), and its meaning must also be available without color (WCAG 1.4.1), through labels, icons, patterns or text values.

### Cited Findings
- **WCAG 1.4.11 Non-text Contrast (AA):** Graphical elements that convey meaning (icons, chart lines, pie slices, UI component boundaries) need at least 3:1 contrast against adjacent colors. ([W3C Understanding 1.4.11](https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast); [Deque](https://dequeuniversity.com/resources/wcag2.1/1.4.11-non-text-contrast))
- **Labeled-chart exception:** Pie slices can pass without 3:1 contrast if visible labels and values convey the same information. ([W3C](https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast); [Cornell](https://wa-reviews.hosting.cornell.edu/guidelines/40))
- **WCAG 1.4.1 Use of Color (A):** A chart that tells series apart only by hue fails, even when its colors pass 3:1. Add textures, patterns, shapes or labels. ([W3C editor's draft examples](https://w3c.github.io/wcag/understanding/non-text-contrast.html); [Cornell](https://wa-reviews.hosting.cornell.edu/guidelines/40))
- **Text contrast (1.4.3):** Normal text needs at least 4.5:1. ([W3C 1.4.3](https://w3.org/WAI/WCAG22/Understanding/contrast-minimum.html))
- **Bullet graph bands:** Shades of one hue keep the bands color-blind friendly. ([Wikipedia: Bullet graph](https://en.wikipedia.org/wiki/Bullet_graph))
- **Accordion headings:** Headings must work as buttons and announce their expanded or collapsed state. ([NN/g](https://www.nngroup.com/articles/accordions-on-desktop/))

### Inferences
- **Text alternatives for every micro-chart:**
  - Print the value beside it ("$799–$1,149 per bed").
  - Give the SVG `role="img"` and an `aria-label` that states the comparison ("Rent $849, budget $900, under budget").
- **Illini Orange #FF5F05:**
  - On white it is about 3.2:1 (my estimate, not computed from a source). That is fine for large icons, bars and ticks under 1.4.11, but too low for small body text.
  - Use the Illini Blue #13294B fill for text-bearing chips. Its contrast with white is very high.
  - Verify both with a contrast checker.
- **No color-only signals:**
  - The "Best" cell gets an icon and a word.
  - Over-gap schedule connectors get a warning icon.
  - Bus route colors always carry the route number as text.
  - Yes and no amenities use a check and a dash, not green and red.
- **Light track behind bars:** If the track is too pale to reach 3:1, the filled bar must reach 3:1 against it. Alternatively, rely on the printed number, which satisfies the requirement through text.
- **Hover cards:** They must also open on focus and on tap, so keyboard and touch users can reach the same content.

### Gaps
- I did not compute the exact Illini palette contrast ratios through a tool. The ~3.2:1 orange-on-white figure is an estimate and should be checked.
