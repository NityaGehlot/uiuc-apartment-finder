const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/**
 * The view behind the group's building: the sun or moon, stars, and a loose drawing of campus
 * (Altgeld Hall's tower, a gabled hall, Foellinger's dome, and the bell tower). src/skyline.css colors
 * it by the time of day. It's only a picture, so screen readers skip it.
 */
export function buildSkyline(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("class", "skyline");
  svg.setAttribute("viewBox", "0 0 460 300");
  svg.setAttribute("preserveAspectRatio", "xMidYMax slice");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `
    <g class="skyline__stars">${STARS.map(([x, y, size]) => `<circle cx="${x}" cy="${y}" r="${size}"/>`).join("")}</g>
    <circle class="skyline__sun" cx="396" cy="200" r="26"/>
    <g class="skyline__clouds">
      <path d="M22 92a14 14 0 0 1 14-14 20 20 0 0 1 38-4 15 15 0 0 1 20 18z"/>
      <path d="M262 56a11 11 0 0 1 11-11 16 16 0 0 1 31-3 12 12 0 0 1 16 14z"/>
    </g>
    <path class="skyline__far" d="M0 300V238h26v-14h30v14h22v-22h16v22h34v62zM330 300v-70h24v-18h34v18h20v-26h22v26h30v70z"/>
    <path class="skyline__near" d="M0 300v-34h14V176h4v-10l10-20 10 20v10h4v90h12v-28l22-16 22 16v28h26v34zM322 300v-36h20v-22h8a30 30 0 0 1 24-26v-10h4v10a30 30 0 0 1 24 26h8v22h18v-58h4v-14l8-18 8 18v14h4v58h8v36z"/>
    <path class="skyline__lights" d="M25 186h6v12h-6zM25 206h6v12h-6zM25 226h6v12h-6zM68 252h6v10h-6zM80 252h6v10h-6zM356 250h7v10h-7zM373 250h7v10h-7zM390 250h7v10h-7zM437 214h6v10h-6zM437 232h6v10h-6z"/>`;
  return svg;
}

/** Each star's place and size. */
const STARS = [
  [24, 44, 1.2], [62, 22, 0.9], [96, 58, 1.4], [128, 28, 0.8], [168, 14, 1.2], [214, 34, 0.8], [252, 16, 1.4],
  [292, 40, 0.9], [326, 18, 1.2], [350, 92, 0.8], [382, 34, 1], [420, 62, 1.3], [444, 26, 0.9], [18, 118, 0.9], [440, 122, 1],
];
