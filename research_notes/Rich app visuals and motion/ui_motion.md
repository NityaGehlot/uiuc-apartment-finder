# Tasteful UI transitions and animations for a plain TypeScript + Vite web app (2025–2026)

Target: student apartment-finder (map, side panel, tabs, cards, compare table, chat), plain DOM, CSS + Web Animations API (WAAPI). Researched 2026-11-23.

## 1. Durations and easings from design systems and practitioners; what to avoid

### Takeaway
Most UI motion should be 100–300 ms, using ease-out (decelerate) for elements entering and ease-in (accelerate) for elements leaving. Exits should be a little shorter than entrances, and the more often an animation is seen, the shorter and subtler it should be. Every source agrees that putting animation everywhere, using long durations, or animating keyboard-driven or frequent actions makes an app feel slower and less polished.

### Cited Findings
**Material 3 (official tokens, via material-components-android Motion.md)**
- Duration tokens: short1–4 = 50/100/150/200 ms; medium1–4 = 250/300/350/400 ms; long1–4 = 450/500/550/600 ms; extra-long1–4 = 700/800/900/1000 ms — [M3 Motion.md](https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md)
- Easings: standard `cubic-bezier(0.2, 0, 0, 1)`; standard decelerate `cubic-bezier(0, 0, 0, 1)`; standard accelerate `cubic-bezier(0.3, 0, 1, 1)`; emphasized decelerate `cubic-bezier(0.05, 0.7, 0.1, 1)`; emphasized accelerate `cubic-bezier(0.3, 0, 0.8, 0.15)`. "Emphasized" itself is a two-segment path, not one cubic-bezier: `M 0,0 C 0.05,0 0.133333,0.06 0.166666,0.4 C 0.208333,0.82 0.25,1 1,1` — [M3 Motion.md](https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md)
- M3 Expressive spring tokens (damping ratio, stiffness): fast spatial 0.9/1400; default spatial 0.9/700; slow spatial 0.9/300; fast effects 1/3800; default effects 1/1600; slow effects 1/800. "Spatial" springs (position and size) are slightly underdamped (0.9), so they overshoot a little. "Effects" springs (opacity and color) are critically damped (1.0), so they never overshoot — [M3 Motion.md](https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md)
- The emphasized-decelerate curve `cubic-bezier(0.05, 0.7, 0.1, 1)` also appears in Flutter's `Easing.emphasizedDecelerate` — [Flutter API](https://api.flutter.dev/flutter/material/Easing/emphasizedDecelerate-constant.html)
- I could not render the m3.material.io page (it is JS-only), so the values above come from Google's Android component docs.

**IBM Carbon**
- Durations: fast-01 70 ms (buttons, toggles); fast-02 110 ms (fades); moderate-01 150 ms (small expansions, short moves); moderate-02 240 ms (expansions, toasts); slow-01 400 ms (large expansions, important notifications); slow-02 700 ms (background dimming) — [Carbon motion](https://carbondesignsystem.com/elements/motion/overview/)
- Productive easings: standard `cubic-bezier(0.2, 0, 0.38, 0.9)`, entrance `cubic-bezier(0, 0, 0.38, 0.9)`, exit `cubic-bezier(0.2, 0, 1, 0.9)`. Expressive easings: standard `cubic-bezier(0.4, 0.14, 0.3, 1)`, entrance `cubic-bezier(0, 0, 0.3, 1)`, exit `cubic-bezier(0.4, 0.14, 1, 1)` — [Carbon motion](https://carbondesignsystem.com/elements/motion/overview/)
- Use standard easing when an element is visible from start to finish. Use exit easing for permanent removal (a modal or toast). If an element leaves but stays "nearby" and can be recalled, such as a **side panel**, use standard easing rather than exit easing. Productive motion is subtle and fast, for focused tasks. Expressive motion is reserved for significant moments — [Carbon motion](https://carbondesignsystem.com/elements/motion/overview/)

**Nielsen Norman Group**
- Typical range is 100–500 ms, and animations are more often "too long than too short." Simple feedback (checkboxes, toggles) is about 100 ms. Substantial changes such as a modal are 200–300 ms. Large movements on large screens can go up to 400 ms, but about 500 ms "feels like a drag" — [NN/g](https://www.nngroup.com/articles/animation-duration/)
- Entrances should be slightly longer than exits, for example a popup appearing in 300 ms and leaving in 200–250 ms. Use ease-out for entering and ease-in for leaving. More frequent animations should be shorter and more subtle — [NN/g](https://www.nngroup.com/articles/animation-duration/)

**Emil Kowalski (Sonner, Vaul)**
- Keep UI animations under 300 ms. A 180 ms select feels more responsive than a 400 ms one. Remove animation from interactions seen many times a day — [7 practical animation tips](https://emilkowal.ski/ui/7-practical-animation-tips)
- Use ease-out for elements entering or leaving. At the same 300 ms, an ease-out dropdown feels faster. Built-in CSS easings are "not strong enough", so prefer custom curves (he points to easings.co) — [7 practical animation tips](https://emilkowal.ski/ui/7-practical-animation-tips)
- Never animate from `scale(0)`; start at 0.9 or higher (his example uses 0.93). Set `transform-origin` to the trigger's position for popovers. A small `filter: blur(2px)` can hide crossfade artifacts — [7 practical animation tips](https://emilkowal.ski/ui/7-practical-animation-tips)
- Don't animate keyboard-initiated actions; he cites Raycast, which has no animations and still feels right. Animate only `transform` and `opacity`, never padding or margin. Prefer CSS or WAAPI over main-thread JS animation. CSS transitions can be interrupted and retargeted mid-flight, but keyframe animations cannot, so use transitions for state toggles — [Great animations](https://emilkowal.ski/ui/great-animations)
- He calls a 500 ms entrance on a frequently used tool frustrating. Adding animations everywhere dilutes their impact — [Great animations](https://emilkowal.ski/ui/great-animations)

**Josh Comeau (springs)**
- He finds springs easier to make look natural than Bézier curves, which can't overshoot convincingly. He suggests keeping a small shared set of timing tokens; if more than about 20% of transitions need custom curves, the tokens need rework — [Josh Comeau, linear()](https://www.joshwcomeau.com/animation/linear-timing-function/)

**Apple HIG**
- The HIG Motion page is JS-rendered and its text could not be fetched. No Apple numbers were verified (see Gaps).

### Inferences
- A reasonable token set for this app, combining the sources:
  ```css
  :root {
    --dur-instant: 100ms;   /* press, toggle, hover (NN/g ~100, Carbon fast-01/02) */
    --dur-quick:   160ms;   /* tooltips, small fades, exits */
    --dur-base:    240ms;   /* panels, toasts, tab content (Carbon moderate-02, M3 medium1) */
    --dur-slow:    350ms;   /* large panel or route reveal; avoid exceeding 400 */
    --ease-out:      cubic-bezier(0.2, 0, 0, 1);       /* M3 standard: general-purpose */
    --ease-enter:    cubic-bezier(0.05, 0.7, 0.1, 1);  /* M3 emphasized decelerate */
    --ease-exit:     cubic-bezier(0.3, 0, 0.8, 0.15);  /* M3 emphasized accelerate */
    --ease-standard: cubic-bezier(0.2, 0, 0.38, 0.9);  /* Carbon productive: side panel open/close */
  }
  ```
- Exit at about 70–80% of the entrance duration, for example a 240 ms entrance and a 180 ms exit.
- Motion that feels gimmicky in this kind of app: fade-up-on-scroll applied to every card, bouncy springs on everything, staggered list entrances on every filter change, animating search-result updates as the user types, page-wide parallax. Motion that adds polish: feedback that confirms a user action, continuity between linked views (pin to panel, card to detail), and showing where something came from or went.

### Gaps
- Apple HIG Motion page text could not be fetched. Apple's general advice (purposeful, brief, respect Reduce Motion) is widely known but was not verified here, and no HIG durations are cited.
- No primary source was found for Rauno Freiberg's specific numbers.

---

## 2. View Transitions API (same-document) in 2025–2026

### Takeaway
Same-document view transitions are Baseline Newly available as of October 14, 2025, now that Firefox 144 has shipped them. Chrome has had them since 111, and Safari since 18. Use `document.startViewTransition(updateFn)` behind feature detection. Give elements a `view-transition-name` for shared-element morphs such as list card to detail panel. Avoid relying on transition **types**, because Firefox's first implementation lacks them.

### Cited Findings
- Usage: `document.startViewTransition(() => updateDOM())`. The browser snapshots the old state, runs the callback, snapshots the new state, then animates. The fallback is to call `updateDOM()` directly when `startViewTransition` is undefined — [Chrome docs](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)
- `view-transition-name` must be unique among rendered elements; a duplicate name causes the transition to be skipped. The pseudo-elements are `::view-transition`, `::view-transition-group(name)` (which animates position and size), `::view-transition-image-pair(name)`, `::view-transition-old(name)` (a screenshot of the old state) and `::view-transition-new(name)` (a live view of the new state). `root` is the default name for the whole page, and the default animation is a crossfade — [Chrome docs](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)
- `view-transition-class` lets many named elements share one style rule, but each still needs a unique name. Types: `startViewTransition({ update, types: ['slide','forwards'] })`, targeted with `html:active-view-transition-type(forwards)` — [Chrome docs](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)
- Support: same-document transitions from Chrome 111. `view-transition-class` and types from Chrome/Edge 125, Firefox 144, Safari 18.2 (class) and Safari 18 (types) — [Chrome docs](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)
- Firefox 144 (October 14, 2025) shipped `view-transition-name`, `view-transition-class` and `:active-view-transition`, making the feature Baseline Newly available. The initial Firefox implementation lacks transition types, so use the `transitionHelper` pattern — [web.dev Baseline post](https://web.dev/blog/same-document-view-transitions-are-now-baseline-newly-available); [web.dev Oct 2025](https://web.dev/blog/web-platform-10-2025); [Bugzilla 1985809](https://bugzilla.mozilla.org/show_bug.cgi?id=1985809)
- Reduced motion: either disable the pseudo-element animations with `animation: none !important`, or keep a subtler animation so the relationship between elements is still shown — [Chrome docs](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)

### Inferences (implementation for this app)
```ts
// viewTransition.ts
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function withViewTransition(update: () => void): Promise<void> {
  if (!document.startViewTransition || reduceMotion.matches) {
    update();
    return Promise.resolve();
  }
  return document.startViewTransition(update).finished;
}
```
- **Tab switches** (Map / Compare / Chat): wrap the tab-content swap in `withViewTransition`. Keep the root crossfade short, and do not slide the whole page:
  ```css
  ::view-transition-old(root), ::view-transition-new(root) { animation-duration: 180ms; }
  .tab-panel { view-transition-name: tab-panel; }  /* animate only the content area; the header stays still */
  ```
  Use a CSS class on `<html>` to set direction (for example `.vt-forward`) rather than `types`, so Firefox behaves the same as the other browsers.
- **Card to detail shared element:** set `style.viewTransitionName = 'apt-hero'` on the clicked card's photo just before the transition. In the update callback, remove it from the card and give the same name to the detail panel's photo. Clear the name afterward to avoid duplicate names. Group morph duration of about 250–300 ms with `--ease-out`.
- **Do not wrap high-frequency updates** in view transitions, such as typing in search, map pans, or chat token streaming. A transition blocks interaction briefly and snapshots the page.

### Gaps
- No primary source was found for the exact default duration of the root crossfade (commonly cited as about 250 ms, but not verified here).
- Safari 18.0 support for same-document transitions is inferred from the Chrome doc's Safari 18/18.2 feature notes and from the Baseline status; the exact first Safari version was not confirmed in a WebKit source.

---

## 3. Map-app patterns (MapLibre flyTo/easeTo, panels, pins, route drawing)

### Takeaway
MapLibre's `flyTo` defaults are `curve: 1.42` and `speed: 1.2`. For selecting a nearby pin inside one city, `easeTo` with a fixed duration of about 400–600 ms is calmer than a zoom-out-and-in "flight". MapLibre skips non-essential camera animation under prefers-reduced-motion. Route lines can be "drawn" by animating a `line-gradient` step on `line-progress`, which needs a GeoJSON source with `lineMetrics: true`.

### Cited Findings
- `FlyToOptions`: `curve` (default 1.42; higher gives a more exaggerated zoom-out, lower behaves more like `easeTo`), `speed` (default 1.2), `screenSpeed`, `maxDuration` (ms; if exceeded, the duration becomes 0), `minZoom`, `padding` — [MapLibre FlyToOptions](https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/FlyToOptions/)
- `AnimationOptions`: `duration` (ms), `easing` (a function from t in 0..1 to a number), `offset` (shifts the final center, which is useful when a side panel covers part of the map), `animate: false`, and `essential: true`. An essential animation "will not be affected by prefers-reduced-motion", which implies that non-essential camera animations are reduced when the preference is set — [MapLibre AnimationOptions](https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/AnimationOptions/)
- `line-gradient` works only with GeoJSON sources that have `lineMetrics: true`, and is written as an expression on `line-progress` — [MapLibre line-gradient example](https://maplibre.org/maplibre-gl-js/docs/examples/create-a-gradient-line-using-an-expression/)
- To reveal a route over time, update a `step` expression on `["line-progress"]` against an animation phase: `["step", ["line-progress"], color, phase, "rgba(0,0,0,0)"]` — [Mapbox cinematic route animations](https://mapbox.com/blog/building-cinematic-route-animations-with-mapboxgl)
- Alternative: update the GeoJSON coordinates each frame, as in MapLibre's animate-a-line example — [MapLibre animate a line](https://maplibre.org/maplibre-gl-js/docs/examples/animate-a-line/)
- Carbon: a side panel that leaves but can be recalled should use **standard** easing, not exit easing — [Carbon motion](https://carbondesignsystem.com/elements/motion/overview/)

### Inferences (implementation)
```ts
// Selecting a pin: offset the center so the pin isn't hidden behind a 380px side panel
map.easeTo({
  center: apt.lngLat,
  zoom: Math.max(map.getZoom(), 15),
  duration: 500,
  easing: t => 1 - Math.pow(1 - t, 3),   // easeOutCubic
  offset: [-190, 0],                      // half the panel width (left-shift when the panel is on the right)
});
// Jumping far away (e.g. "show all apartments"): fitBounds or flyTo with a cap
map.flyTo({ center, zoom, curve: 1.2, speed: 1.4, maxDuration: 1200 });
```
- **Route draw:** animate `phase` from 0 to 1 over about 600–800 ms with `requestAnimationFrame` and `map.setPaintProperty('route','line-gradient', ['step',['line-progress'],'#2563eb', phase,'rgba(0,0,0,0)'])`. Under reduced motion, set phase = 1 immediately. This is one of the few places where a longer duration earns its place, because it shows direction.
- **Pins (HTML markers):** hover `transform: scale(1.1)` over 120 ms. Selected: `scale(1.2)` plus z-index raise and a color change, over 160 ms with `--ease-out`. Animate a child element, not the marker root, because MapLibre sets `transform` on the marker element itself for positioning. For symbol-layer pins, use feature-state with `icon-size`, or a separate "selected" layer.
- **Side panel (desktop):** `translate: 100% 0` to `0`, 240 ms with `--ease-standard`, closing in about 200 ms. **Bottom sheet (mobile):** `translate: 0 100%` to `0`, 280 ms with `--ease-enter`. Do not animate `width`; that triggers layout and makes the map resize every frame. Call `map.resize()` once on `transitionend` if the panel changes the map's size.

### Gaps
- Default `duration` and `easing` values for `easeTo` were not shown on the fetched MapLibre docs page.
- The `line-dasharray` animation technique and `line-trim-offset` (a Mapbox feature) were not confirmed for MapLibre GL JS.
- No primary source gives recommended pin-scale numbers; the values above are inferred from general micro-interaction guidance.

---

## 4. Micro-interactions and modern CSS primitives

### Takeaway
Use `:active { scale: 0.97 }` for button presses, `@starting-style` with `transition-behavior: allow-discrete` for entering elements and dialogs (Baseline since Firefox 129), and `linear()` for spring curves (Baseline since December 2023). For height-auto accordions, use the `grid-template-rows: 0fr → 1fr` trick everywhere. `interpolate-size` and `calc-size()` work only in Chromium (129+); as of Safari 26.5 they exist only in Safari Technology Preview.

### Cited Findings
- **Button press:** `:active` scale 0.97 — [Emil Kowalski](https://emilkowal.ski/ui/7-practical-animation-tips)
- **Tooltips:** `transition: transform 0.125s ease-out, opacity 0.125s ease-out` from `scale(0.97)` and `opacity: 0`. After the first tooltip opens, show later ones instantly with `transition-duration: 0ms` — [Emil Kowalski](https://emilkowal.ski/ui/7-practical-animation-tips)
- **Toasts:** Carbon assigns 240 ms (moderate-02) to toasts and uses exit easing for their removal. Emil says Sonner uses plain `ease` and is intentionally a little slower than usual — [Carbon](https://carbondesignsystem.com/elements/motion/overview/); [Emil Kowalski](https://emilkowal.ski/ui/great-animations)
- **@starting-style:** defines the "before" state for an element entering the page or top layer. It must come after the normal rule (Chrome 130 enforces this ordering). `transition-behavior: allow-discrete` lets `display` and `overlay` transition. Put it after the `transition` shorthand, or inside the shorthand, otherwise it is reset. For `<dialog>` and popover, transition `overlay` and `display` with allow-discrete so the element stays in the top layer while fading out. Chrome 117+ — [Chrome entry/exit](https://developer.chrome.com/blog/entry-exit-animations)
- Firefox 129 made `@starting-style` and `allow-discrete` Baseline Newly available (Chrome/Edge 117). The Safari version is listed as 17.4 in some copies of the post and 17.5 in others — [web.dev Baseline entry animations](https://web.dev/blog/baseline-entry-animations)
- **linear():** syntax `linear(0, 0.25 75%, 1)`, where points may carry time percentages. Baseline widely available since December 2023 — [MDN linear()](https://developer.mozilla.org/en-US/docs/Web/CSS/easing-function/linear). Chrome/Edge 113, Firefox 112, Safari 17.2. Use the Linear() Easing Generator (Jake Archibald and Adam Argyle, linear-easing-generator.netlify.app), which has spring, bounce and M3-emphasized presets. Chrome DevTools 114+ has a linear() editor — [Chrome linear()](https://developer.chrome.com/docs/css-ui/css-linear-easing-function)
- Josh Comeau found that 11 points look robotic and 50 are convincing; time-positioned points reach similar quality with about 25. Performance was fine with more than 100 stops. Three springs cost about 1.3 kB gzipped. Pattern: put a Bézier fallback in a custom property, override it inside `@supports (animation-timing-function: linear(0, 1))`, and record stiffness and damping in a comment. A duplicate-declaration fallback does not work with variables. Limitation: CSS springs need a fixed duration and do not keep velocity when interrupted, unlike JS springs — [Josh Comeau](https://www.joshwcomeau.com/animation/linear-timing-function/)
- **interpolate-size: allow-keywords** (on `:root`) enables `height: 0 → auto`. It inherits, and keyword-to-keyword transitions do not work. `calc-size(auto, size)` allows arithmetic but needs a fallback declaration first. Chrome/Edge 129+, not in Firefox or Safari per the article. `::details-content` combined with interpolate-size animates `<details>` in both directions — [Chrome animate to height auto](https://developer.chrome.com/docs/css-ui/animate-to-height-auto)
- MDN marks `interpolate-size` as "limited availability", not Baseline — [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/interpolate-size). Safari Technology Preview 254 added `interpolate-size` and `calc-size()`, but caniuse shows stable Safari through 26.5 without support — [STP 254](https://developer.apple.com/documentation/safari-technology-preview-release-notes/stp-release-254.md); [caniuse](https://caniuse.com/mdn-css_properties_interpolate-size)

### Inferences (code recipes)
```css
/* Press feedback */
.btn { transition: scale 100ms var(--ease-out); }
.btn:active { scale: 0.97; }

/* Spring token, per Josh Comeau's pattern. Generate the value at linear-easing-generator.netlify.app */
:root { --ease-spring: cubic-bezier(0.34, 1.3, 0.64, 1); --dur-spring: 400ms; }
@supports (animation-timing-function: linear(0, 1)) {
  /* stiffness 300, damping 20 (example: regenerate rather than hand-edit) */
  :root { --ease-spring: linear(/* paste generated stops */); }
}

/* Save/star "pop": WAAPI, one-shot, only on user click */
/* el.animate([{scale:1},{scale:1.25},{scale:1}], {duration:300, easing:'var(--ease-spring)'})
   Note: WAAPI easing can't read CSS vars; pass the literal string, e.g. getComputedStyle(root).getPropertyValue('--ease-spring') */

/* Segmented tabs sliding indicator: a single pseudo/indicator element moved with transform */
.seg { position: relative; }
.seg-indicator { position:absolute; inset-block:4px; left:0; width:var(--w);
  translate: var(--x) 0; transition: translate 200ms var(--ease-out), width 200ms var(--ease-out); }
/* JS: on tab click, set --x/--w from the active button's offsetLeft/offsetWidth */

/* Toast enter/exit with @starting-style */
.toast { opacity:1; translate:0 0; transition: opacity 240ms var(--ease-enter), translate 240ms var(--ease-enter),
         display 240ms allow-discrete; }
.toast[hidden] { display:none; opacity:0; translate:0 8px; transition-duration:160ms; transition-timing-function: var(--ease-exit); }
@starting-style { .toast { opacity:0; translate:0 8px; } }

/* Dialog */
dialog { opacity:0; scale:0.96; transition: opacity 200ms, scale 200ms var(--ease-out),
         overlay 200ms allow-discrete, display 200ms allow-discrete; }
dialog[open] { opacity:1; scale:1; }
@starting-style { dialog[open] { opacity:0; scale:0.96; } }

/* Accordion, works in every browser */
.acc-body { display:grid; grid-template-rows:0fr; transition: grid-template-rows 240ms var(--ease-out); }
.acc[open-state] .acc-body { grid-template-rows:1fr; }
.acc-body > .inner { overflow:hidden; }
/* Progressive extra for Chromium: :root { interpolate-size: allow-keywords; } + details::details-content */

/* Skeleton: prefer a gentle pulse (opacity only) over a moving shimmer; drop it under reduced motion */
.skeleton { animation: pulse 1.5s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: .55; } }
```
- **Number count-up** (for example price or walk minutes in Compare): animate only on first reveal, over 400–600 ms with ease-out, using `requestAnimationFrame`. Use `font-variant-numeric: tabular-nums` so digits don't jitter. Under reduced motion, show the final value at once. Never re-run it on every re-render.
- **Chat:** fade new messages in with opacity plus a 4–6 px translate over about 160 ms. Don't animate streamed tokens.

### Gaps
- No authoritative primary source was found comparing skeleton shimmer with pulse, or giving count-up durations; the recommendations above are inferences.
- The exact first Safari version for `@starting-style` and `allow-discrete` (17.4 or 17.5) is unresolved because the sources conflict.

---

## 5. Accessibility: prefers-reduced-motion, WCAG 2.3.3, vestibular triggers

### Takeaway
WCAG 2.3.3 (AAA) requires that motion triggered by interaction can be disabled unless it is essential. Opacity and color changes don't count as motion. Honor `prefers-reduced-motion` in both CSS and JS (C39, SCR40) by swapping movement and scaling for a crossfade or an instant change. Keep feedback for frequent actions at or under about 200–300 ms.

### Cited Findings
- SC 2.3.3 is Level AAA: motion animation triggered by interaction can be disabled unless essential. Moving into place or resizing counts as motion. Changes in color or opacity that don't alter perceived size, shape or position do not. The errata removed the exclusion for blurring. Parallax is the classic non-essential example. Scrolling content into view is allowed; extra scroll-triggered animation must be optional. Techniques: C39 (CSS `prefers-reduced-motion`), SCR40 (JS `prefers-reduced-motion`), or a user setting — [W3C Understanding 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)
- Some people get dizziness, nausea or headaches from motion — [W3C](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html); NN/g also notes possible discomfort or seizures — [NN/g](https://www.nngroup.com/articles/animation-duration/)
- Swap in a gentler animation (a fade instead of a bounce, x offset set to 0) rather than always removing everything — [Emil Kowalski](https://emilkowal.ski/ui/great-animations); for view transitions, either `animation: none` or a subtler animation — [Chrome docs](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)
- Josh Comeau wraps motion in `@media (prefers-reduced-motion: no-preference)` (motion is opt-in) — [Josh Comeau](https://www.joshwcomeau.com/animation/linear-timing-function/)
- MapLibre: animations without `essential: true` are affected by prefers-reduced-motion — [MapLibre AnimationOptions](https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/AnimationOptions/)

### Inferences
```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 1ms !important; animation-iteration-count: 1 !important;
    transition-duration: 1ms !important; scroll-behavior: auto !important; }
  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
  .skeleton { animation: none; }
}
```
```ts
export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// WAAPI: if (prefersReducedMotion()) skip el.animate(); MapLibre: leave essential unset so the map respects it;
// the route draw: set phase=1 immediately.
```
- Using 1 ms rather than 0 keeps `transitionend` and `animationend` events firing, so JS that waits for them still works.
- Vestibular risks in this app: large `flyTo` zoom-out arcs, parallax, page-wide slides, and long continuous shimmer. Prefer `easeTo`, crossfades, and short travel distances (8–16 px).
- For a dark or light theme toggle, a crossfade is fine under reduced motion because it is not "motion" under 2.3.3.

### Gaps
- No primary source was found for the specific "keep frequent actions under 300 ms" figure as an accessibility rule. It comes from practitioner guidance (Emil Kowalski, NN/g), not from WCAG.
