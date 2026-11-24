# Navy + Orange Palettes (and Lively Alternatives) for a UIUC Apartment / Map App

All contrast ratios below were computed with the WCAG 2.x relative-luminance formula using a script run for these notes (not taken from a source unless cited). Thresholds: 4.5:1 AA normal text, 3:1 AA large text (24px, or 18.66px bold) and UI components/graphics (WCAG 1.4.11), 7:1 AAA.

Update during research: the coordinator relayed that the app no longer has to use Illini Blue/Orange. The navy+orange work is kept below, and alternative palettes (D, E, F) are added under the last question.

## Which well-known brands/products use navy + orange, and how do their digital products deploy the two colors?

### Takeaway
Navy + orange is the standard identity for several big universities (Illinois, Auburn, Virginia) and appears in documented design systems (ELIXIR-UK). In digital use, the pattern is the same everywhere: navy carries structure and text, white/light surfaces dominate, and bright orange is a roughly 10% accent that is not used for small text on white. Instead, each brand defines a darker "accessible orange" for text: Illinois Altgeld #C84113, Auburn #CC4E0B.

### Cited Findings
- **Illinois:** Illini Orange #FF5F05 (PMS 1655) and Illini Blue #13294B (PMS 2767) are the primary colors and "must be the dominant colors"; "use orange as much as blue." An example chart shows about 80% orange/blue, 15% secondary, and 5% supporting — [Illinois Brand: Color](https://brand.illinois.edu/visual-identity/color/)
- **Illinois web:** blue is the default heading color, Storm 10 #252525 is body text, Industrial #1D58A7 is link color, Altgeld #C84113 is link hover/focus, and bright Illini Orange on white is restricted to 24px+ regular or 18.66px+ bold — [Illinois Brand: Web Color](https://brand.illinois.edu/web/web-color)
- **Auburn:** Auburn Blue #0B2341 with Auburn Orange #E86100 (2021 logo guide). The 2023 quick reference lists orange #CC4E0B, a darker orange that works better on screens. The official docs disagree with each other — [Auburn quick reference colors 2023](https://htmlscript.auburn.edu/ws-test-subdomain/ocm/brand-center/_assets/pdf/au-quick-reference-colors-20230424.pdf); [Auburn logo guidelines 2021](https://htmlscript.auburn.edu/ws-test-subdomain/ocm/brand-center/_assets/pdf/guidelines-logos-20211103.pdf)
- **Virginia:** UVA Blue #232D4B, UVA Orange #E57200, with official 25% tints: blue #C8CBD2, orange #F9DCBF. Secondary colors (cyan #009FDF, yellow #FDDA24, teal #25CAD3, green #62BB46, magenta #EF3F6B) are each offered as 25% tints. Web extras: Light Gray #F1F1EF, Text Gray #666666, Link Blue #495E9D, Emergency #DF1E43. "Orange and blue should always take center stage" — [UVA Brand: Colors](https://brand.virginia.edu/design-assets/colors)
- **ELIXIR-UK** (a documented design system): navy #023452 and orange #F47D20, with mid blue #037EAB for links/buttons, slate #4A6577 for secondary text, rule #DDE3E7, and status colors success #198038, warning #F1C21B, danger #DA1E28. It sets an explicit 60/30/10 split (light mode: 60% white, 30% navy, 10% orange; dark mode: 60% navy, 30% white, 10% orange). Orange on white is 2.71:1, so it is used "for accents and graphics only, no text"; orange on navy is 4.78:1. "If a layout feels noisy, orange has probably exceeded" 10% — [ELIXIR-UK handbook: Colour](https://elixir-uk.github.io/handbook/colour)
- **Strava:** single-color orange brand. Third-party sites list #FC4C02 "Tangelo" at PMS 1655 C, the same Pantone as Illini Orange. Strava's API guidelines mention orange #FC5200 for links. Neither value is confirmed from Strava's own brand site — [designpieces Strava](https://www.designpieces.com/palette/strava-color-palette-hex-and-rgb/); [Strava API Brand Guidelines](https://developers.strava.com/guidelines/)
- **Darktrace:** orange is primary, and "shades of DT Orange can be used for UI interactions"; balances dark and light compositions — [Darktrace Brand Hub: Colors](https://brandhub.darktrace.com/visual-identity/colors)

### Inferences
- For an Illinois-branded app, the most credible model is the Illinois web table itself: navy headings, white/very light surfaces, orange for buttons, active states, map pins and large display type, and Altgeld for any small orange text.
- Every navy+orange brand examined has an "accessible orange" around #C84113 to #CC4E0B (about 5:1 on white). The proposed palettes below treat that as the orange-600/700 text step.

### Gaps
- I did not find official 2024–2026 product color docs for Hopper, Etsy, HubSpot, Mozilla, Home Depot or the Chicago Bears, so their in-app proportions are not reported.
- Auburn's own documents give conflicting orange hexes (#E86100, #CC4E0B, #F68029).

## What color-system techniques make a two-color brand feel rich rather than bland?

### Takeaway
Build a full tonal scale (about 10–12 steps) for each brand color, ideally in OKLCH, and give each step a defined job (background, hover, border, solid, text) as Radix does. Tint the neutrals slightly toward the brand hue instead of using pure grey. Add one supporting hue from the brand's own secondary palette. Get the richness from color-blocked bands (a navy header, an orange-tinted card) and brand gradients, not from more hues.

### Cited Findings
- **Use OKLCH for scales:** its L is perceptual lightness, and HSL's lightness "is not consistent across hue axes." Generate tints and shades by fixing hue and chroma and varying L, e.g. `oklch(from var(--c) calc(l + 0.1) c h)` for hover. Lower chroma at the extremes to stay in gamut, and keep a P3 override behind `@media (color-gamut: p3)`. The changelog adds that OKLCH alone is not a contrast check and suggests APCA — [Evil Martians: OKLCH in CSS](https://evilmartians.com/chronicles/oklch-in-css-why-quit-rgb-hsl)
- **Radix 12-step scale roles:** steps 1–2 for app and subtle backgrounds; 3–5 for component backgrounds (default, hover, pressed/selected); 6–8 for borders (subtle, interactive, strong/focus ring); 9–10 for solid fill and its hover; 11–12 for low- and high-contrast text — [Radix Colors: Understanding the scale](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale)
- **Refactoring UI:** three or four greys are not enough, so plan 8–10. Ultra-light shades of an accent make tinted backgrounds (for example alerts), and dark shades make text — [Refactoring UI: Building your color palette](https://www.refactoringui.com/previews/building-your-color-palette)
- **Tinted greys:** GitLab's test subjects found tinted greys more "professional," "solid," or "richer" than pure grey — [GitLab issue: tinted grays](https://gitlab.com/gitlab-org/gitlab/-/issues/17865). Recommended tint strength varies by source: low OKLCH chroma (<0.05) per [atmos.style](https://atmos.style/blog/how-to-build-a-color-system-for-ui-design), versus about 8–15% HSL saturation per a Refactoring-UI-derived guide ([refero color notes](https://raw.githubusercontent.com/referodesign/refero_skill/f78b4eccf112d7a179b92afeafdd7e8684560ac2/references/color.md)).
- **Brand-sanctioned gradients:** Illinois officially defines `il-orange-gradient` #FCB316→#FF5F05 and `il-blue-gradient` #1D58A7→#13294B, with white headings or navy body text on the orange gradient and white text on the blue gradient. It also defines Arches 90 #C4E9F5 as the link-hover color on blue — [Illinois Brand: Web Color](https://brand.illinois.edu/web/web-color)
- **Supporting hue:** UVA offers a secondary palette at 25% tints to add variety while orange/blue stay central — [UVA Brand: Colors](https://brand.virginia.edu/design-assets/colors). Illinois supporting colors (Industrial #1D58A7, Arches #009FD4, Patina #007E8E, Berry #5C0E41, Harvest #FCB316, Prairie #006230, Earth #7D3E13) are for icons and charts and "should never be used for large floods of background colors" — [Illinois Brand: Color](https://brand.illinois.edu/visual-identity/color/)

### Inferences
- A practical recipe for liveliness:
  1. Use a navy band (header, hero, or bottom sheet) against light blue-tinted surfaces.
  2. Use orange for the single primary action, active tab and selected map pin.
  3. Use orange-50/100 washes for "highlight" cards, such as the best walking time.
  4. Use one cool supporting hue (Industrial or Arches) for links, transit and route lines.
  5. Reserve the orange gradient for one hero moment.
- Tinted neutrals for navy #13294B should sit near its hue (about 265 in OKLCH, about 217 in HSL) at very low chroma. The neutrals in palette A were picked by eye at that hue; they were not run through an OKLCH generator.

### Gaps
- I did not fetch Material 3 dynamic color docs or Realtime Colors/Huemint articles. Their specific guidance is not included.

## What does the University of Illinois brand guide specify for colors?

### Takeaway
Two primaries (Orange #FF5F05, Blue #13294B), "Storm" greys as the only allowed neutrals, seven supporting colors limited to icons and charts, and a web-specific set. The web set adds Altgeld #C84113 as the accessible orange, Industrial #1D58A7 for links, Storm 95 #F4F4F4 as a grey background, Storm 10 #252525 as body text, Arches 90 #C4E9F5, and two official gradients.

### Cited Findings
- **Primary:** Orange #FF5F05 (PMS 1655, RGB 255/95/5); Blue #13294B (PMS 2767, RGB 19/41/75) — [Illinois Brand: Color](https://brand.illinois.edu/visual-identity/color/)
- **Secondary neutrals:** Storm #707372, Storm 60 #8E9090, Storm 80 #C6C7C6, white, black. "Additional neutral colors are not permitted" — [Illinois Brand: Color](https://brand.illinois.edu/visual-identity/color/)
- **Supporting:** Industrial #1D58A7, Arches #009FD4, Patina #007E8E, Berry #5C0E41, Harvest #FCB316, Prairie #006230, Earth #7D3E13. Tints of 80/60/40/20% exist only for supporting colors, in rare complex-information cases (no values given), and a tint should never be used without its 100% version — [Illinois Brand: Color](https://brand.illinois.edu/visual-identity/color/)
- **Web palette and CSS variables:** `--il-blue`, `--il-orange`, `--il-altgeld` #C84113, `--il-industrial`, `--il-storm-10` #252525, `--il-storm-95` #F4F4F4, `--il-arches-90` #C4E9F5, plus the gradients. Pairing tables cover white, gray, orange, blue and gradient backgrounds. On orange, navy is body text at all sizes and white is "default heading." On blue, white is text and Illini Orange is link hover. Altgeld is used "only to meet contrast and legibility accessibility requirements" — [Illinois Brand: Web Color](https://brand.illinois.edu/web/web-color)
- **Size thresholds:** one Illinois page gives a 16pt (22px) threshold for Illini Orange text, while the pairing table says 24px — [Illinois digital accessibility: use color](https://digitalaccessibility.illinois.edu/getting-started/accessibility-fundamentals/use-color); [Illinois Brand: Web Color](https://brand.illinois.edu/web/web-color)

### Inferences
- White on #FF5F05 computes to 3.05:1, which passes only for large text and UI components, yet Illinois lists white as a heading color on orange. For small button labels on an orange fill, navy text (4.76:1) is safer.
- A student app is not an official university site, so strict rules such as "no non-brand colors" need not bind it. Following the pairing table still keeps it feeling authentically Illini.

### Gaps
- There are no official numeric tints of Illini Blue or Orange. The tint values in palettes A–C are proposed here, not taken from the brand.
- A search snippet suggested the stylesheet shows #009FD4 next to `--il-altgeld`, which is probably a parsing artifact; I did not verify it.

## How do apps use a dark navy surface with orange accents while keeping contrast? (plus proposed palettes)

### Takeaway
On dark navy, bright orange becomes a legitimate text and link color: #FF5F05 on #13294B is 4.76:1, and 5.70:1 on a deeper #0B1A33. White text on navy is 14.5:1. The usual pattern: navy surfaces for chrome (header, sidebar, bottom sheet, hero), orange for the active item, focus and primary action, and dark navy text on orange buttons rather than white.

### Cited Findings
- Orange on navy is 4.78:1, rated AA for large text and graphic accents. Dark mode flips to 60% navy, 30% white, 10% orange — [ELIXIR-UK](https://elixir-uk.github.io/handbook/colour)
- Illinois lists Illini Orange as the body-link hover color on an Illini Blue background at all sizes — [Illinois Brand: Web Color](https://brand.illinois.edu/web/web-color)
- Map/real-estate/travel brand anchors (from third-party aggregators, not verified against official guides; Airbnb sources conflict): Airbnb "Rausch" #FF385C (older #FF5A5F, teal #00A699) — [open-design.ai Airbnb](https://open-design.ai/systems/airbnb/), [designpieces Airbnb](https://www.designpieces.com/palette/airbnb-color-palette-hex-and-rgb/); Zillow blue #006AFF — [designpieces Zillow](https://www.designpieces.com/palette/zillow-color-palette-hex-and-rgb/); Citymapper green #37AB2F — [brandpalettes Citymapper](https://brandpalettes.com/citymapper-colors/)

### Computed contrast for the fixed brand colors

| Pair | Ratio | Rating |
|---|---|---|
| #13294B on #FFFFFF | 14.52 | AAA |
| #FF5F05 on #FFFFFF | 3.05 | Large text/UI only |
| #13294B on #FF5F05 | 4.76 | AA |
| #FFFFFF on #FF5F05 | 3.05 | Large text/UI only |
| #FF5F05 on #0B1A33 (deeper navy) | 5.70 | AA |
| #C84113 Altgeld on #FFFFFF | 4.97 | AA |
| #C84113 on #F4F4F4 | 4.52 | AA (barely) |
| #1D58A7 Industrial on #FFFFFF | 6.99 | AA |
| #13294B on #FCB316 Harvest | 8.02 | AAA |
| #009FD4 Arches on #FFFFFF | 3.04 | UI/graphics only |
| #007E8E Patina on #FFFFFF | 4.80 | AA |

### Proposed palette A: "Quad Day" (light, Illini-fixed)
Light surfaces lightly tinted blue, navy chrome, orange actions. Supporting accents are Industrial (links, route lines) and Harvest (stars and highlights).

| Role | Hex | Contrast check |
|---|---|---|
| App background | #F5F7FB | navy text 13.54 |
| Surface (cards) | #FFFFFF | navy text 14.52 |
| Surface raised / navy-50 | #EEF2F8 | navy text 12.92 |
| Text primary | #13294B | 14.52 on white |
| Text secondary | #4A5672 | 7.33 on white, 6.83 on bg |
| Text tertiary / placeholder | #6B7690 | 4.55 on white (AA, minimum) |
| Border subtle (dividers, decorative) | #D9DEE8 | n/a (decorative) |
| Border input (needs 3:1) | #8892A6 | 3.13 on white |
| Navy scale | 50 #EEF2F8 · 100 #DCE4F0 · 200 #B9C7DD · 400 #6C82A6 · 600 #2A4572 · 700 #1D3560 · **800 #13294B** · 900 #0B1A33 | |
| Orange scale | 50 #FFF1E8 · 100 #FFE6D6 · 200 #FFC4A3 · **500 #FF5F05** · 600 #C84113 (Altgeld) · 700 #B33A0B | 700 on white 5.95; 700 on 50 5.39 |
| Primary button | bg #FF5F05, label #13294B | 4.76 |
| Secondary button | bg #13294B, label #FFFFFF | 14.52 |
| Highlight card | bg #FFE6D6, text #13294B | 12.13 |
| Link | #1D58A7 (hover #C84113) | 6.99 / 4.97 |
| Accent 1 Industrial | #1D58A7, tint #EAF1FB | 6.15 on tint |
| Accent 2 Harvest | #FCB316 (fill; navy text 8.02) | |
| Success | #1E7A4C on #E7F5EC | 5.33 on white / 4.73 on tint |
| Warning | #9A5B00 on #FFF4D6 | 5.43 / 4.95 |
| Error | #C0262D on #FDECEC | 5.90 / 5.17 |
| Hero band | il-blue-gradient #1D58A7→#13294B, white text | 6.99 at worst end |

### Proposed palette B: "Night Game" (dark mode, Illini-fixed)
Deep navy base. In this palette, orange can be used for text and links.

| Role | Hex | Contrast check |
|---|---|---|
| App background | #0B1A33 | text 15.88 |
| Surface | #13294B | text 13.29 |
| Surface raised | #1D3560 | text 11.11 |
| Text primary | #F2F5FA | (above) |
| Text secondary | #AAB6CC | 8.49 on bg, 7.10 on surface |
| Border subtle | #2C4470 | decorative |
| Border input | #5C7AA8 | 3.97 on bg, 3.32 on surface |
| Orange (text/links/icons) | #FF5F05 on bg | 5.70; on surface 4.76 |
| Orange hover / on raised | #FF7A33 / #FF8A4C | 5.59 on #13294B / 5.20 on #1D3560 |
| Primary button | bg #FF5F05, label #0B1A33 | 5.70 |
| Accent Arches (light) | #5FC8EE (routes, transit) | 9.08 on bg, 7.59 on surface |
| Link alt | #C4E9F5 Arches 90 | 11.28 on #13294B |
| Success | #4ADE80 / #6EE7A0 | 9.96 on bg / 9.40 on surface |
| Warning | #FCB316 | 9.59 on bg / 8.02 on surface |
| Error | #FF7B7B / #FF8A8A | 6.92 / 6.40 |

### Proposed palette C: "Orange & Blue Block" (warm, colorful, Illini-fixed)
Warm cream base. Orange washes and Harvest add warmth, and navy color-blocks hold the structure. Patina and Berry tag categories such as neighborhood and price.

| Role | Hex | Contrast check |
|---|---|---|
| App background | #FFF7F0 (warm, orange-tinted) | navy 13.70 |
| Surface | #FFFFFF | |
| Tinted surface | #FFE2CF | navy 11.77 |
| Text primary | #13294B | |
| Text secondary (warm) | #5A4A42 | 7.95 on bg |
| Orange text | #A3360F | 6.41 on bg |
| Header/footer block | #13294B, white text | 14.52 |
| Hero | il-orange-gradient #FCB316→#FF5F05, navy text | 8.02 at Harvest end, 4.76 at orange end |
| Accent 1 Patina | #007E8E (white label 4.80) | |
| Accent 2 Berry | #5C0E41 (13.17 on white) | |
| Semantic | reuse palette A success/warning/error | |

### Alternative palettes (no longer bound to Illini colors)
These are drawn from the map, real-estate and travel anchors above, with Tailwind-style hues for familiar steps. None of these are official brand values.

**Palette D: "Prairie Transit"** (teal map palette, Citymapper/transit feel). **Orange UIUC nod fits naturally** as the accent.

| Role | Hex | Contrast |
|---|---|---|
| Background | #F5FAF8 | text 13.77 |
| Surface | #FFFFFF | text 14.52 |
| Text | #0F2E2B | |
| Text secondary | #4B6360 | 6.46 white / 6.12 bg |
| Border input | #7A918D | 3.35 |
| Primary teal | #0F766E (white label) | 5.47 |
| Teal tints | 50 #F0FDFA · 100 #E6F6F3 · 200 #CCFBF1 · 300 #99F6E4 · 800 #115E59 | #0F766E on #E6F6F3 4.91; #115E59 on #CCFBF1 6.73 |
| Accent orange | #F97316 fill with #0F2E2B label (5.18); text #C2410C (5.18 white, 4.68 on #FFF1E6) | #F97316 on white is only 2.80, so never use it as text |
| Route blue | #1D4ED8 | 6.70 |
| Success / Warning / Error | #15803D / #A16207 / #B91C1C | 5.02 / 4.92 / 6.47 |

**Palette E: "Coral Ink"** (Airbnb-style warm travel palette). An orange nod is possible but competes with coral, so use #FDBA74 orange washes sparingly or skip the nod.

| Role | Hex | Contrast |
|---|---|---|
| Background | #FFFAF6 | text 16.19 |
| Text | #1E1B2E | |
| Text secondary | #5B5566 | 6.90 |
| Primary coral-rose | #E11D48 (white label) | 4.70; 4.53 on bg |
| Coral tint | #FFE4E8 (ink text 14.00); #BE123C on #FFF1F3 | 5.72 |
| Accent indigo | #4338CA (white label 7.90); on #EEF0FF | 6.98 |
| Orange option | #EA580C | 3.56, large/icons only |
| Success / Warning / Error | #15803D / #B45309 / #B91C1C | 5.02 / 5.02 / 6.47 |
| Note | Error red and the primary are close in hue; pair error with an icon or label so it does not read as brand. | |

**Palette F: "Midnight Citrus"** (dark, modern indigo with lime). **Orange nod fits well** as #FF8A3D for "your campus" pins.

| Role | Hex | Contrast |
|---|---|---|
| Background | #0E1024 | text 15.89 |
| Surface / raised | #171A33 / #22264A | text 14.42 / 12.30 |
| Text / secondary | #ECEBF5 / #A3A6C4 | secondary 7.88 bg, 7.15 surface |
| Border input | #6A6FA3 | 3.58 on surface |
| Primary indigo | #8B8CFF (dark label #0E1024) | 6.52 |
| Accent lime | #C6F432 (dark label 14.65; text on surface 13.30) | |
| Orange nod | #FF8A3D | 7.27 on surface |
| Success / Warning / Error | #4ADE80 / #FBBF24 / #F87171 | 9.78 / 10.21 / 6.16 |

### Inferences
- For a map app, orange pins on teal/neutral maps (D) or on navy dark maps (B, F) give the strongest visual pop. Palettes A and D are the safest light defaults.
- If a UIUC nod is wanted without full branding, D (teal + orange) or F (indigo + lime + orange pins) works best. E's coral already fills the warm slot, so an orange nod competes with it there.
- Recurring rule across all six palettes: bright mid-tone fills (#FF5F05, #F97316, #E11D48, lime) take dark labels or must be at least 24px. Each needs a darker sibling around 5:1 on white for small text.

### Gaps
- None of the alternative palettes come from an official, documented 2024–2026 product design system. Airbnb, Zillow and Citymapper hexes are from aggregators and disagree in places.
- APCA contrast was not computed, only WCAG 2.x.
- Palettes were not rendered or tested with real map tiles.
