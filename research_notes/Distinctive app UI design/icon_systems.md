# Icon Systems for Replacing Emoji in a Web App UI (2025–2026)

Context: a student apartment-finder web app (TypeScript, Vite, plain DOM, no framework) that currently uses emoji such as 🚶 🚲 🚗 🚌 as travel-mode icons. Research done 2026-11-23. Package versions and icon counts below were checked against the npm registry and jsDelivr file listings on that date. "Verified directly" means the researcher listed the package's files or ran a build, not that a web page made the claim.

## Why do designers advise against emoji as UI icons?

### Takeaway
Emoji are drawn by each OS vendor, so the same code point looks different on Apple, Google, Microsoft, and Samsung devices. They are full-color, so they clash with a monochrome UI and cannot follow CSS `color`, hover states, or dark mode. Screen readers announce their Unicode names, which can be wordy or inconsistent, so a functional emoji with no text label is an accessibility risk. A designed SVG icon set gives one look everywhere, can be styled with CSS, and its accessible name is up to you.

### Cited Findings
- Unicode fixes what each emoji means, but each vendor (Apple, Google, Microsoft, Samsung, and others) draws its own artwork. Emojipedia tracks how the designs differ and how they have converged over time. — [Emojipedia: Emoji Design Convergence Review 2018–2026](https://blog.emojipedia.org/emoji-design-convergence-review-2018-2026/); [How-To Geek](https://www.howtogeek.com/784832/that-emoji-might-not-look-the-same-on-your-friends-phone/)
- The vendor styles differ: Microsoft's Fluent emoji are 3D-style, while Google's are flat and Material-influenced. The same emoji can also read as a different emotion; for example, Samsung's "person frowning" looks angrier than sad. Note: these are secondary, consumer-oriented sources. — [Emojify platform comparison](https://emojifyi.com/stories/compare-emoji-platforms-guide/); [Mental Floss](https://www.mentalfloss.com/article/516048/22-emojis-look-completely-different-different-phones)
- Screen readers announce emoji by their Unicode names, which can be verbose and vary by device and screen reader version. One guide recommends replacing functional emoji with descriptive text. — [TestMu accessibility rule: emoji/symbol label](https://www.testmuai.com/support/docs/accessibility-android-rule-emoji-symbol-label/); [UM-Flint accessibility](https://www.umflint.edu/accessibility/?p=299)
- Assistive-tech support is uneven. JAWS may read compound emoji verbosely, some emoji are not recognized, and in one test JAWS failed to announce emoji that NVDA did announce. — [Tiny: emojis and accessibility](https://www.tiny.cloud/blog/emojis-and-accessibility); [Adrian Roselli: Avoid Emoji as Class Names](https://adrianroselli.com/2017/10/avoid-emoji-as-class-names.html) (2017; older source)
- The recommended pattern for emoji that must stay is `role="img"` plus `aria-label`, or hiding decorative ones from assistive tech. Functional icons should always have a text label. — [BOIA: Emojis and Web Accessibility Best Practices](https://www.boia.org/blog/emojis-and-web-accessibility-best-practices); [Adrian Roselli: Accessible Emoji, Tweaked](https://adrianroselli.com/2016/12/accessible-emoji-tweaked.html)

### Inferences
- In this app, 🚶 is announced as something like "person walking" and 🚌 as "bus", which is close to the meaning. So the main problems are visual (inconsistent artwork, color clashes, no way to restyle) rather than purely accessibility ones. A sighted classmate on Windows will see different travel icons than the author sees on a Mac.
- Emoji also differ in baseline and size from the text around them, and their glyph metrics vary by font. SVG icons sized in `em` with `currentColor` avoid this. That part is a well-known practice; this researcher found no single authoritative citation for it.
- Emoji also carry a playful, chat-like tone. This researcher found no primary design-guideline source saying this directly (see Gaps).

### Gaps
- Apple's Human Interface Guidelines page (developer.apple.com/design/human-interface-guidelines/icons) did not render in the fetch tool, so no Apple wording is cited. A claim that Apple says to "avoid emoji as interface icons" could not be verified and should not be quoted.
- No NN/g article specifically about emoji used as UI icons was found.

## Rules for a consistent icon system

### Takeaway
Pick one icon family, and one style within it (outline, for example), and use it everywhere. Keep its native grid (usually 24) and a single stroke width. Size icons relative to text (about 1em to 1.25em) with `currentColor` so they follow the text color. Use a filled variant only to show a selected or active state. Give icons visible text labels unless the icon is one of the few universally understood ones.

### Cited Findings
- NN/g: very few icons are universally recognized (home, print, search). "Most icons continue to be ambiguous," so icons need a text label to clarify meaning, and "icon labels should be visible at all times." Hover-only labels add interaction cost and fail on touch devices. — [NN/g: Icon Usability](https://www.nngroup.com/articles/icon-usability/)
- NN/g's 5-second rule: if you cannot think of a fitting icon within 5 seconds, an icon probably cannot communicate that meaning. — [NN/g: Icon Usability](https://www.nngroup.com/articles/icon-usability/)
- NN/g says icons help a product feel like one family when "the same icons and style are used in several places." — [NN/g: Icon Usability](https://www.nngroup.com/articles/icon-usability/)
- NN/g recommends testing icons out of context early to check recognizability, and in context later. — [NN/g icons topic](https://www.nngroup.com/topic/icons/); [NN/g video: Yes, Icons Need Text Labels](https://www.nngroup.com/videos/icon-text-labels/)
- A secondary report of a UserTesting study found that users predicted an icon's action correctly 88% of the time with labels and 60% without. This was not verified against the original. — [UserTesting blog](https://www.usertesting.com/blog/user-friendly-ui-icons/)
- Material Design 3 builds icons on a 24dp grid, with a live area and padding, a controlled stroke weight, and optical sizing. It uses filled vs outlined variants to tell selected from unselected. The fetched page listed these rules without values. — [Material Design 3: Designing icons](https://m3.material.io/styles/icons/designing-icons)
- Material Symbols' variable font has a FILL axis (0–1) for switching between unfilled and filled states and a weight axis (100–700). Its optical-size axis (20–48) adjusts stroke weight as icon size changes. — [Google Developers: Material Symbols guide](https://developers.google.com/fonts/docs/material_symbols)
- Native grids by library: Lucide and Tabler are 24×24, and their outlines use a 2px stroke (verified directly from Lucide's `bike.svg`: `viewBox="0 0 24 24"`, `stroke-width="2"`, `stroke="currentColor"`). Tabler states 24×24 with a 2px stroke. — [Tabler Icons GitHub](https://github.com/tabler/tabler-icons). Phosphor icons are designed at 16×16 in six weights. — [Phosphor GitHub](https://github.com/phosphor-icons/homepage). Heroicons come as 24 outline, 24 solid, 20 solid ("mini"), and 16 solid ("micro"). — [Heroicons GitHub](https://github.com/tailwindlabs/heroicons)

### Inferences
- Practical rules for this app:
  1. Use one library and its outline style for all icons: travel modes, map, saved, compare, profile, and filters.
  2. Size icons at about 1.25em next to body text (20px at 16px text) and 24px in buttons and the map legend. Scale with `em` so icons follow the text.
  3. Set `stroke="currentColor"` (the default in Lucide and Tabler) so icons take the surrounding text color, including in dark mode and on hover.
  4. Align icons with text by making the label container `display: inline-flex; align-items: center; gap: .375em`. Avoid `vertical-align` fiddling.
  5. Keep stroke width the same throughout (for example 2, or 1.75 for a lighter look). If icons are scaled down, consider Lucide's `absoluteStrokeWidth` option so lines do not get thinner. That is a known Lucide option, but it was not verified in this session.
  6. Use the filled variant (or a colored background "pill") only to show the selected travel mode, the way Material uses its FILL axis. Lucide has no filled variants; Tabler (1,054 filled), Phosphor (Fill weight), Remix (-fill), and Material (FILL) do.
  7. Always show text labels next to the travel-mode icons ("Walk 12 min"). The icons serve as quick visual anchors; the labels carry the meaning.
- When the travel mode is shown in color (for example on map pins), keep color meaningful and consistent: one color per mode everywhere. Never let color be the only cue; keep the icon or label as well.

### Gaps
- No verified Apple HIG wording was obtained (see above).
- Material's exact live-area values (for example 20dp of live area inside the 24dp grid) were not shown in the fetched text.

## Accessibility for SVG icons

### Takeaway
Mark decorative icons (those next to visible text) `aria-hidden="true"` and `focusable="false"`. For icon-only buttons, use a real `<button>` and name the action ("Show walking time") with visually hidden text or `aria-label` on the button. Do not rely on `<title>` inside the SVG. Make tap targets at least 24×24 CSS px (WCAG 2.2 AA), and 44×44 is better for touch.

### Cited Findings
- Use a native `<button>`. When visible text already names it, hide the SVG with `aria-hidden="true"`, and add `focusable="false"` to avoid an extra tab stop in old IE. — [Sara Soueidan: Accessible Icon Buttons](https://www.sarasoueidan.com/blog/accessible-icon-buttons/)
- Ways to name an icon-only button: visually hidden text inside the button, `aria-labelledby` pointing to a hidden span, or `aria-label` on the button (simplest, but it overrides inner content). Naming the SVG itself (`aria-label` or `<title>` on the SVG) is not recommended because it fails in some browser and screen reader pairings. — [Sara Soueidan](https://www.sarasoueidan.com/blog/accessible-icon-buttons/)
- Name the action, not the picture: "Menu", not "hamburger icon". When a button shows visible text, the accessible name must include that text (WCAG 2.1 "Label in Name"). — [Sara Soueidan](https://www.sarasoueidan.com/blog/accessible-icon-buttons/)
- NN/g: tooltips or labels that appear only on hover are not a substitute for visible labels, since they add interaction cost and do not work on touch. — [NN/g: Icon Usability](https://www.nngroup.com/articles/icon-usability/)
- WCAG 2.2 SC 2.5.8 Target Size (Minimum), Level AA: pointer targets must be at least 24×24 CSS px, or have enough spacing (a 24px-diameter circle around each target that does not overlap another target). Inline text links are exempt. SC 2.5.5 (AAA) asks for 44×44. — [W3C Understanding 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html); [Smashing Magazine](https://smashingmagazine.com/2024/07/getting-bottom-minimum-wcag-conformant-interactive-element-size/); [Deque axe rule target-size](https://dequeuniversity.com/rules/axe/4.8/target-size)

### Inferences
- A pattern for this app's travel-mode toggles:
  ```html
  <button type="button" class="mode" aria-pressed="true">
    <svg aria-hidden="true" focusable="false" ...>...</svg>
    <span>Walk</span>
  </button>
  ```
  For an icon-only version, keep the `<span>` but give it a visually hidden class, or put `aria-label="Walk"` on the button. Use `aria-pressed` to expose the selected state to screen readers, alongside the filled or colored visual state.
- A `title` attribute tooltip can be added as a bonus for mouse users, but it should not be the only label.
- Lucide's `createIcons`/`createElement` output does not add `aria-hidden` by default (not verified). Pass it explicitly through `attrs: { 'aria-hidden': 'true' }`, or set it in a small helper.

### Gaps
- It was not verified whether current Lucide versions add `aria-hidden` automatically.

## Comparison of open-source icon sets and how to use them without a framework

### Takeaway
For this app, **Tabler Icons** (MIT, about 5,500 outline plus about 1,050 filled, 24px grid, 2px stroke) is the strongest fit. It has every needed icon by name: `walk`, `bike`, `car`, `bus`, `home`, `building`, `map-pin`, `message`, `users`, `calendar`, `filter`, `route`. It also has filled variants for selected states, and Vite can import single SVGs with `?raw` without any runtime. **Lucide** (ISC, about 2,400 icons) is the most popular choice and has the best plain-JS API (`createIcons`/`createElement`, tree-shaken to under 1 KB gzipped per icon). However, it has **no walking or pedestrian icon** (only `footprints` and `person-standing`) and no filled variants. That is a real gap for a walking-time app. **Phosphor** (MIT, 1,512 icons in each of 6 weights) has `person-simple-walk`, `building-apartment`, and the Fill and Duotone weights, which make it a good alternative. **Heroicons** is too small: it has no walk, bike, car, or bus icons at all.

### Cited Findings (licenses, versions, counts)
All versions and licenses below are from the npm registry, verified directly on 2026-11-23. The counts are the number of SVG files in one style folder, from jsDelivr package listings, verified directly.

| Library (npm) | Version | License | Icons (one style) | Styles | Grid |
|---|---|---|---|---|---|
| Lucide (`lucide`, `lucide-static`) | 1.78.0 | ISC | 2,414 | outline only (stroke) | 24, stroke 2 |
| Phosphor (`@phosphor-icons/core`, `@phosphor-icons/web`) | 2.1.1 | MIT | 1,512 (regular) | Thin, Light, Regular, Bold, Fill, Duotone | 16 design grid |
| Tabler (`@tabler/icons`) | 3.52.0 | MIT | 5,491 outline (+1,054 filled per README) | outline, filled | 24, stroke 2 |
| Heroicons (`heroicons`) | 2.2.0 | MIT | 324 (24/outline) | 24 outline, 24 solid, 20 mini, 16 micro | 24/20/16 |
| Remix Icon (`remixicon`) | 4.9.1 | Apache-2.0 | 3,231 files (line + fill counted together, so about 1,600 each) | line, fill | 24 |
| Iconoir (`iconoir`) | 7.12.2 | MIT | 1,383 (regular) | regular, solid | 24 |
| Material Symbols (`@material-symbols/svg-400`) | 0.49.0 | Apache-2.0 | 3,945 (outlined, weight 400) | outlined, rounded, sharp; FILL/wght/GRAD/opsz axes in the font | 24 (opsz 20–48) |

- Library documentation sources: Lucide is a fork of Feather Icons, is ISC-licensed, and ships official packages including `lucide` (vanilla) and `lucide-static`. Its README gives "1600+" and "2000+" in different places, so the documentation is out of date, and 2,414 is the verified file count. — [Lucide GitHub](https://github.com/lucide-icons/lucide). Phosphor's README says "1,248 icons and counting", which is older than the 1,512 verified count. Its README also lists six weights and an MIT license. — [Phosphor GitHub](https://github.com/phosphor-icons/homepage). Tabler: 6,545 total (5,491 outline + 1,054 filled), MIT, 24×24, 2px stroke. — [Tabler GitHub](https://github.com/tabler/tabler-icons). Heroicons: MIT, four size/style sets. — [Heroicons GitHub](https://github.com/tailwindlabs/heroicons). Material Symbols: Apache 2.0; Google's page says "over 2,500 glyphs" in one place and 3,800+ in another. — [Google Developers](https://developers.google.com/fonts/docs/material_symbols)

### Cited Findings (coverage of icons this app needs; exact file names, verified directly)
| Need | Lucide | Phosphor | Tabler | Heroicons | Remix | Iconoir | Material Symbols |
|---|---|---|---|---|---|---|---|
| Walk | none; `footprints`, `person-standing` | `person-simple-walk` | `walk` | none | `walk-line` | `walking` | `directions_walk` |
| Bike | `bike` | `bicycle`, `person-simple-bike` | `bike` | none | `bike-line` | `bicycle` | `directions_bike`, `pedal_bike` |
| Car | `car`, `car-front` | `car` | `car` | none | `car-line` | `car` | `directions_car` (family present) |
| Bus | `bus`, `bus-front` | `bus` | `bus`, `bus-stop` | none | `bus-line` | `bus`, `bus-stop` | `directions_bus` |
| Home / apartment | `house`, `building`, `building-2`, `map-pin-house` | `house`, `building-apartment` | `home`, `building`, `building-*` (51) | `home`, `building-office` | `home-*`, `building-*` | `home`, `building`, `house-rooms` | `home`, `apartment`, `house` |
| Map / pin | `map`, `map-pin` | `map-pin`, `map-trifold` | `map`, `map-pin`, `map-route` | `map`, `map-pin` | `map-line`, `map-pin-line` | `map`, `map-pin` | `map`, `home_pin` |
| Chat | `message-circle`, `message-square` | `chat`, `chat-circle` | `message`, `message-circle` | `chat-bubble-left` | `chat-1-line` | `chat-bubble`, `message` | `chat`, `chat_bubble` |
| People | `user`, `users` | `user`, `users` | `user`, `users`, `users-group` | `user`, `users`, `user-group` | `user-line`, `group-line` | `user`, `group` | `group`, `person` |
| Calendar | `calendar` (+26 variants) | `calendar` | `calendar` (+36) | `calendar`, `calendar-days` | `calendar-line` | `calendar` | `calendar_month` etc. |
| Filter | `filter`, `funnel`, `list-filter` | `funnel` | `filter`, `adjustments` | `funnel` | `filter-line` | `filter` | `filter_list`, `filter_alt` |
| Route | `route` | none found by name | `route`, `map-route` | none | `route-line` | none found | `route`, `alt_route` |

(Name searches were keyword matches on file names. "None" means no file name matched `walk`, `pedestrian`, `bike`, `bicycle`, `car`, or `bus` in that set. Verified directly by listing each package.)

### Cited Findings (using them without a framework)
- **Lucide (`lucide` package, vanilla):** install with `npm install lucide`, or load the UMD build from a CDN. It exports `createIcons({ icons, nameAttr, attrs, root, inTemplates })`, which replaces elements carrying the name attribute (default `data-lucide`) with SVGs. It also exports `createElement(iconNode, customAttrs) => SVGElement`. Both signatures were verified from `dist/lucide.d.ts` in 1.78.0. The package ships an ESM build (`dist/esm/lucide.mjs`). Lucide's docs say you can "Tree-shake unused icons to keep bundle sizes minimal." — [Lucide vanilla docs](https://lucide.dev/guide/packages/lucide); [lucide on npm/jsDelivr](https://cdn.jsdelivr.net/npm/lucide@1.78.0/README.md)
- **Bundle size, measured with esbuild (minified ESM, verified directly):**
  - `createElement` plus one icon (`Bike`): 986 B minified, 577 B gzipped.
  - `createIcons` plus four icons (`Footprints`, `Bike`, `Car`, `Bus`): 4,449 B minified, 2,109 B gzipped.
  - For comparison, the non-tree-shaken UMD build is 499,939 B minified (from the jsDelivr file listing). Named ESM imports matter.
- **Tabler (`@tabler/icons`):** raw SVGs live at `@tabler/icons/icons/outline/<name>.svg` and `.../filled/<name>.svg` (folder layout verified directly). They can be used as `<img>`, as a CSS background, or inline, and inline SVGs inherit `currentColor`. Tabler also offers a webfont (`@tabler/icons-webfont`, with stroke widths 2, 1.5, and 1) and an SVG sprite (`@tabler/icons-sprite`, used with `<use href="tabler-sprite.svg#tabler-name">`). — [Tabler GitHub](https://github.com/tabler/tabler-icons)
- **Vite `?raw` import:** Vite imports any file as a string when `?raw` is added (`import s from './file?raw'`), and a plain SVG import returns a hashed URL. — [Vite: Static Asset Handling](https://vite.dev/guide/assets)
- **Phosphor without a framework:** `@phosphor-icons/web` ships one webfont stylesheet per weight, used as `<i class="ph ph-bus">` or `<i class="ph-fill ph-heart">`. There is also `@phosphor-icons/webcomponents` (web components) and `@phosphor-icons/core` (raw SVG assets, used as `assets/regular/<name>.svg`, verified directly). — [Phosphor GitHub](https://github.com/phosphor-icons/homepage)
- **Heroicons without React:** copy the SVG from heroicons.com and paste it inline, or use the files in the `heroicons` npm package (`24/outline/*.svg`, verified directly). — [Heroicons GitHub](https://github.com/tailwindlabs/heroicons)
- **Material Symbols as a font:** the full default font is 295 KB. Subsetting to 3 named icons cuts it to 1.7 KB, and including every variable axis in full can reach 7.9 MB. Use `&display=block` to avoid showing the icon names as text before the font loads. Individual SVGs are also available (`@material-symbols/svg-400`). — [Google Developers](https://developers.google.com/fonts/docs/material_symbols)
- Individual SVG file sizes (verified directly): Lucide `bike` 440 B, Tabler `walk` 481 B, Phosphor `person-simple-walk` 631 B, Material `directions_walk` 415 B, Iconoir `walking` 767 B, Remix `walk-line` 860 B. Any of these inlined via `?raw` adds well under 1 KB per icon.

### Inferences
- **Recommendation for this app: Tabler Icons with Vite `?raw` imports.** One small `icons.ts` module would import only the needed SVGs (`walk`, `bike`, `car`, `bus`, `home`, `map-pin`, `message`, `users`, `calendar`, `filter`, plus filled versions for selected states). It would export a helper like `icon(name, { label? })` that returns an `SVGElement` with `aria-hidden` set. There is no runtime dependency, only the icons used are bundled, and every travel mode has a matching, clearly named icon with a filled twin.
  - **Runner-up: Lucide.** Use it if you prefer its API and its very consistent style. Pair `footprints` or `person-standing` for walking, and show the selected state with a colored pill instead of fill. The missing walking figure is the main drawback for an app built around walking time.
  - **Phosphor.** Use it if a softer, friendlier look is wanted. Its weights allow Regular for idle and Fill for selected, and it includes `building-apartment`.
  - Avoid Heroicons for this app because it has no transport icons. Avoid mixing families: for example, do not borrow a walk icon from Material and use Lucide for the rest, because grids and stroke weights differ.
- Avoid icon fonts (Phosphor web, Tabler webfont, Material font) in a Vite app unless they are subset. The full fonts load hundreds of KB, and icon fonts have their own accessibility and flash-of-text issues. Inline SVG through `?raw` or Lucide's ESM imports is lighter and styleable.
- Licenses: MIT and ISC are both permissive and only require keeping the copyright notice in the distributed package. Apache-2.0 (Remix, Material) also has a NOTICE/attribution clause. All are fine for a class project published on GitHub.
- If the map uses icon markers (for example Leaflet `divIcon`), the same `?raw` SVG strings can be dropped into the marker HTML so the pins and legend match the rest of the UI.

### Gaps
- Lucide's exact current count differs between its README ("1600+"/"2000+") and the package (2,414 files). The file count is the reliable figure.
- Remix Icon's per-style count was not separated (3,231 files including both line and fill).
- Tabler's `?raw` path with Vite was not build-tested in this session; only Lucide's tree-shaking was measured. The Vite docs confirm `?raw` works for any file, so it should behave the same way.
- Iconoir's and Remix's official sites were not fetched; their licenses and counts come only from npm and jsDelivr.
