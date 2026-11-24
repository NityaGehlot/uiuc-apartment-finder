# Readable, Calm, Professional App UI (2025–2026 practice)

Scope: concrete rules with numbers for type, line length/height, contrast (WCAG 2.2, APCA), spacing, hierarchy, color restraint, dense data screens, dark mode, and touch targets. Written to guide a redesign of a student apartment-finder web app (map, filters, compare table, class commute times, chat). Research date: 2026-11-23. Some official pages (m3.material.io, the HIG HTML page, Polaris) render with JavaScript and could not be read directly; where a value comes from a secondary source, it is marked.

## 1. What type-scale, line-length, and line-height values do respected design systems use?

### Takeaway
Product UIs settle on a 14–17px body size (14px for dense "productive" screens like Carbon, 16px for general web, 17pt on iOS) with line heights of about 1.3–1.5 that snap to a 4px grid, 2–4 weights at most (Regular plus Semibold/Bold, never Light at small sizes), and lines held to about 45–90 characters (Primer says 80 or fewer). Scales are explicit token lists, not one mathematical ratio.

### Cited Findings
**Apple HIG (iOS/iPadOS)**
- Default text size is 17 pt and the minimum is 11 pt on iOS/iPadOS. macOS: 13 pt default, 10 pt minimum. visionOS 17/12, watchOS 16/12 — [Apple HIG Typography (JSON data of the page)](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json)
- Dynamic Type "Large" (default) sizes, as size/leading in pt: Large Title 34/41, Title 1 28/34, Title 2 22/28, Title 3 20/25, Headline 17/22 Semibold, Body 17/22, Callout 16/21, Subhead 15/20, Footnote 13/18, Caption 1 12/16, Caption 2 11/13. All are Regular except Headline. Emphasized variants are Bold or Semibold — [Apple HIG Typography](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json)
- Weights: "In general, avoid light font weights". With system fonts, prefer Regular, Medium, Semibold, or Bold, and avoid Ultralight, Thin, and Light, which are hard to see at small sizes — [Apple HIG Typography](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json)
- Use few typefaces: "Minimize the number of typefaces you use, even in a highly customized interface." Use loose leading for wide columns and long passages and tight leading in constrained rows, but avoid tight leading for 3 or more lines. Reduce the number of columns when the text size increases — [Apple HIG Typography](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json)

**IBM Carbon (productive set, built for dense product UIs)**
- Productive base is 14px. Tokens as size/line-height/weight: body-compact-01 14/18/400; body-01 14/20/400; label-01 and helper-text-01 12/16/400 (letter spacing .32px); heading-01 14/20/600; heading-03 20/28/400; heading-04 28/36/400; heading-05 32/40/400; heading-06 42/50/300; heading-07 54/64/300 — [Carbon type sets](https://carbondesignsystem.com/elements/typography/type-sets/)
- Expressive (marketing/web pages) uses a 16px base and fluid headings. Fluid styles should not be used inside containers. body-compact-01 is for short paragraphs (up to 4 lines) in components, and body-01 is for longer paragraphs, always left-aligned — [Carbon type sets](https://carbondesignsystem.com/elements/typography/type-sets/)
- Data table text: column header 14px SemiBold 600 (heading-compact-01), row text 14px Regular (body-compact-01) — [Carbon data table style](https://carbondesignsystem.com/components/data-table/style/)

**Material 3**
- Compose defaults: bodyLarge 16/24, bodyMedium 14/20 (Roboto) — [Android Developers: Material 3 in Compose](https://developer.android.com/jetpack/compose/themes/material3). labelSmall is 11 per a third-party M3 implementation ([bevy_material_ui](https://docs.rs/crate/bevy_material_ui/latest/source/src/typography.rs)); its line height was not verified.

**GitHub Primer**
- Keep lines to roughly 80 characters or less. Line-height values are unitless and align to a 4px grid. Sizes are in rem so browser zoom works. Text is left-aligned and ragged right; centered or justified text is atypical. Avoid color as the main means of emphasis — [Primer typography](https://primer.style/foundations/typography)

**GOV.UK Design System (built for maximum readability)**
- Body (`govuk-body`) is 19px/25px on all screens. body-s 16/20. heading-m and body-l 24/30 (21/25 on small screens). heading-l 36/40 (27/30 small). heading-xl 48/50 (32/35 small). Every line height is a multiple of 5px — [GOV.UK type scale](https://design-system.service.gov.uk/styles/type-scale/)

**Line length**
- Butterick: average 45–90 characters per line, including spaces. Longer lines make it harder for the eye to find the start of the next line — [Practical Typography: line length](https://practicaltypography.com/line-length.html)

### Inferences
- For a data-heavy web app: 14px for table and panel text (Carbon), 16px for normal reading text such as chat messages and descriptions (M3 bodyLarge, expressive web), 12px as the floor for labels and helper text (Carbon label-01; Apple's iOS minimum is 11pt). Line heights: 16/24 (1.5) for reading text, 14/20 (1.43) for UI text, 12/16 for labels, all on a 4px grid.
- A workable scale of about 6 steps: 12 / 14 / 16 / 20 / 24 / 32. It closely matches Carbon's steps and Apple's 13–34 range. Headings can rely on size plus Semibold 600, with no extra colors.
- Two weights (400, 600) cover nearly everything. Add 700 only if needed. Avoid 300 at sizes under about 24px (Apple and APCA agree).
- Chat bubbles and long descriptions: set `max-width` around 60–75ch.

### Gaps
- Could not read m3.material.io directly (it is JS-rendered). The full M3 token list (display/headline/title/label sizes) is not verified here.
- Polaris typography (redirected to shopify.dev) and Atlassian typography were not retrieved, so their body sizes are not reported.
- None of the systems I checked states a single modular ratio (such as 1.25). The scales are hand-tuned token lists.

## 2. What contrast and target-size rules apply (WCAG 2.2, APCA), and what are common mistakes?

### Takeaway
WCAG 2.2 AA, the legal and practical baseline: 4.5:1 for normal text, 3:1 for large text (≥24px, or ≥18.5px bold), 3:1 for UI component boundaries and meaningful graphics, and pointer targets of at least 24×24 CSS px (44×44 is the stricter AAA goal). APCA, the WCAG 3 candidate, is stricter for small or thin text and more lenient for big bold text. It wants Lc 75+ for body text and treats Lc 30 as the floor even for placeholder and disabled text. The common failures are mid-gray secondary text at 12–13px and thin weights.

### Cited Findings
- SC 1.4.3 Contrast (Minimum), AA: at least 4.5:1 for text, and 3:1 for large-scale text (18pt or 14pt bold, roughly 24px and 18.5px). Ratios are not rounded, so 4.499:1 fails. Exceptions: inactive (disabled) UI components, pure decoration, and logotypes — [W3C Understanding 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- SC 1.4.6 (Enhanced, AAA) uses 7:1. SC 1.4.11 Non-text Contrast covers UI components and graphics (the page's button examples pass at just above 3:1) — [W3C Understanding 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- SC 2.5.8 Target Size (Minimum), AA, new in 2.2: targets are at least 24×24 CSS px. Smaller targets pass if a 24px-diameter circle centered on each one does not intersect another target or another such circle. Exceptions: an equivalent control exists elsewhere, inline links in text, unmodified browser controls, and essential presentation. SC 2.5.5 (Enhanced) uses 44×44 and is recommended for important controls — [W3C Understanding 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
- APCA Lc levels: **Lc 90** preferred for body text (14px/400, 18px/300). **Lc 75** minimum for body text columns (18px/400, 16px/500, 14px/700). **Lc 60** minimum for other content text (24px/400, 18px/600, 16px/700). **Lc 45** for headlines (36px normal, 24px bold) and fine icons. **Lc 30** absolute minimum for any other text, including placeholder and disabled text. **Lc 15** minimum for non-text elements such as dividers and focus outlines; "anything below this level" should be treated as invisible — [APCA in a Nutshell](https://git.apcacontrast.com/documentation/APCA_in_a_Nutshell.html)
- APCA is "the candidate contrast method for the future WCAG 3", and its readability criterion is still a draft — [APCA in a Nutshell](https://git.apcacontrast.com/documentation/APCA_in_a_Nutshell.html)
- Apple: avoid thin weights at small sizes because they are hard to see. With a thin custom font, go larger than the recommended sizes — [Apple HIG Typography](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json)

### Inferences
- **Gray-on-gray trap:** a secondary gray like #999 on white is about 2.8:1 and fails AA. On white, the lightest gray that passes for small text is roughly #767676 (≈4.5:1). This is a well-known value; it was not re-verified with a tool here. For 12px labels, APCA's 14px/400 body guidance (Lc 75–90) suggests going darker still, about #5f6368 or darker.
- Ship WCAG 2.2 AA as the hard gate. Use APCA as a sanity check for small and thin text, and especially for dark mode, where WCAG 2's ratio overstates the contrast of light text on dark backgrounds (APCA's design rationale; not separately cited here).
- Targets: filter chips, map pins, table sort buttons, and "×" close buttons are usually the elements under 24px. Make controls at least 32px tall on desktop and 44px on touch layouts. A small icon can keep its look while padding enlarges the hit area.
- Placeholder text must still reach about Lc 30, and it should never be the only label for a field.
- Map pins and pin colors (such as commute-time colors) count as meaningful graphics: they need 3:1 against the map and should not rely on hue alone.

### Gaps
- I did not fetch the 1.4.11 and 1.4.1 (Use of Color) Understanding pages directly. The 3:1 non-text rule is cited through the 1.4.3 page's cross-reference.
- I did not compute APCA or WCAG values for specific palettes. The gray hex values above are approximate.

## 3. How do good apps keep dense screens (comparison tables, filters, side panels) calm?

### Takeaway
Calm density comes from a strict spacing scale (8px base with 2/4/6px steps for tight UI), grouping by proximity before borders, one light border style (bottom borders on rows, not a full grid), fixed row heights, right-aligned tabular numbers, frozen headers and first columns, and clear indicators for active filters and hidden columns.

### Cited Findings
- Atlassian spacing: 8px base (`space.100`). Scale 0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80px. Use small tokens (0–8px) for compact UI, medium (12–24px) for less dense components, and large (32–80px) for page layout. Group by proximity (related items closer) and by similarity (consistent spacing makes a list read as one unit) — [Atlassian spacing](https://atlassian.design/foundations/spacing)
- Carbon data table row heights: 24 / 32 / 40 / 48 / 64px (xs to xl), with the header row matching the row size. Columns are at least 16px apart, with 16px horizontal cell padding. Rows have a subtle bottom border (`$border-subtle`), and zebra striping is an option (`$layer-accent`) — [Carbon data table style](https://carbondesignsystem.com/components/data-table/style/)
- NN/g (2022): borders, zebra striping, and hover highlighting help users keep their place across rows. Freeze header rows and the first column when the table is bigger than the screen; a subtle shadow on frozen areas helps orientation. The first column should be a human-readable identifier. Order columns by importance and keep related ones together. Make hiding and reordering columns easy, without relying on drag and drop alone, and show how many columns are hidden. Active filters need a clear visual indicator. Sorting must be easy — [NN/g Data Tables](https://www.nngroup.com/articles/data-tables/)
- Right-align numbers people compare, such as prices and weights; dates don't need it — [NICE Design System table](https://design-system.nice.org.uk/components/table/). Align the header with its column's data — [Maersk table](https://designsystem.maersk.com/components/table/), [A List Apart](https://alistapart.com/article/web-typography-tables/). Right-align when decimal places are consistent, otherwise align on the decimal point — [Ubuntu Vanilla (search excerpt)](https://discourse.ubuntu.com/t/table-cell-contents/19858). Use tabular, lining figures for numeric data — [Adobe Spectrum table (search excerpt)](https://spectrum.adobe.com/page/table)
- Carbon: dense product pages hold information in containers and need fixed (not fluid) type for space efficiency — [Carbon type sets](https://carbondesignsystem.com/elements/typography/type-sets/)

### Inferences
- **Compare table:** 40px rows, 14px text, 600-weight header. Freeze the apartment-name column and the header row. Right-align `$` rent and minutes with `font-variant-numeric: tabular-nums`. Use consistent units (e.g., "$1,250/mo", "12 min") and put the unit in the header rather than in every cell where possible. Use a hairline bottom border per row instead of a full grid. Highlight the best value in each row with weight or a soft tint, not several colors.
- **Filters and side panels:** 16px inside panels and 24px between groups. Group labels in 12–14px Semibold. Show active filters as removable chips plus a count ("3 filters · Clear all").
- **Borders vs spacing:** use space first. Borders are for repeating rows and for container edges against the map. A divider needs only about Lc 15 (APCA), so it can be very light. Text cannot.
- Use one alignment edge per panel and left-align all text, as Primer and Carbon do.

### Gaps
- No primary source compared calm vs. cluttered tables with numbers (for example, a study on zebra striping vs. lines). NN/g treats striping and borders as equally helpful.

## 4. How many colors and weights does a restrained palette use; how are semantic colors handled? Also dark mode.

### Takeaway
A restrained UI is mostly neutrals: a gray ramp of about 8–10 steps, one brand or primary hue (with 5–10 tints for backgrounds, borders, and text), and 3–4 semantic hues (success, warning, error, info), each with its own light background tint and dark text shade. Two type weights is the norm. Color should never be the only signal. For dark mode, use dark gray rather than black (#121212), show elevation by making surfaces lighter, make it optional rather than the default, and follow the OS setting.

### Cited Findings
- Refactoring UI: 3–4 greys is too few; a complex UI may need up to about 10 colors with 5–10 shades each. Choose the primary's base shade by whether it works as a button background. Ultra-light shades work as tinted backgrounds (e.g., alerts), and dark shades work for text — [Refactoring UI preview: Building your color palette](https://www.refactoringui.com/previews/building-your-color-palette)
- Tinting greys slightly cool or warm to avoid "dead" greys is community advice attributed to Refactoring UI, not confirmed in the book's text — [skillselion ui-refactor (third-party)](https://skillselion.com/skills/lovropodobnik/refactoring-ui-skill/ui-refactor)
- Primer: avoid using color as the main method of emphasis — [Primer typography](https://primer.style/foundations/typography)
- Apple: minimize typefaces, and use Regular/Medium/Semibold/Bold with no light weights — [Apple HIG Typography](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json)
- Material dark theme (M2): recommended surface #121212. Higher elevations get lighter through a semi-transparent on-surface overlay. Brand-tinted surfaces use a low-opacity primary overlay (an 8% example gives #1F1B24) — [Material Design dark theme](https://m2.material.io/design/color/dark-theme). Material 3 replaced tinted elevation with tone-based Surface Container Low/Container/High roles — [Material blog, Mar 2023](https://material.io/blog/tone-based-surface-color-m3)
- NN/g (2020, older): users with normal vision did better in light mode, especially with small text, and reported no difference in readability. Dark mode may help some low-vision users. Recommendation: don't default to dark for a general audience; offer it as a user choice, keep it consistent across screens, and use the OS dark-mode API — [NN/g Dark Mode vs. Light Mode](https://www.nngroup.com/articles/dark-mode/)

### Inferences
- **Palette budget for the apartment app:** neutrals (about 9 grays from page background to primary text), one accent (UIUC-ish blue or a single distinctive hue) used only for primary actions, selection, and links, and semantic green/amber/red for walking-time ranges and errors. Each semantic color gets a tint (background) and a shade (text that passes 4.5:1). Map commute colors should follow a single sequential ramp (one hue, light to dark) rather than a rainbow, and should come with a number or label so color is not the only signal.
- **Weights:** 400 and 600. **Typefaces:** one family, optionally plus a monospace or tabular face for numbers.
- **Dark mode:** use `prefers-color-scheme`, a #121212-ish base, and lighter surfaces for panels and cards. Desaturate accents somewhat (lighter tones) so they don't glow. Check text with APCA as well as WCAG. Make it optional and keep light as the default.

### Gaps
- I found no single authoritative rule on the number of accent colors (for example, "1 accent"). The figure above is inferred from Refactoring UI and system practice, not stated by a primary source.
- Exact semantic token values from Primer/Polaris/Atlassian were not retrieved (Polaris docs moved to shopify.dev and were not read).
- The "desaturate accents in dark mode" advice comes from Material M2 practice; I did not re-verify it in an official page this session.
