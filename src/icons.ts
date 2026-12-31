/**
 * The app's icons: Tabler Icons (tabler.io, MIT license), one line style everywhere, in place of emoji
 * and symbols. Each is imported as its SVG text, so only the icons listed here end up in the app.
 * Icons take the color and size of the text around them, and sit next to a visible label, so screen
 * readers skip them; an icon-only button gets an aria-label instead.
 */
import bikeFilled from "@tabler/icons/filled/bike.svg?raw";
import busFilled from "@tabler/icons/filled/bus.svg?raw";
import carFilled from "@tabler/icons/filled/car.svg?raw";
import starFilled from "@tabler/icons/filled/star.svg?raw";
import thumbDownFilled from "@tabler/icons/filled/thumb-down.svg?raw";
import thumbUpFilled from "@tabler/icons/filled/thumb-up.svg?raw";
import arrowLeft from "@tabler/icons/outline/arrow-left.svg?raw";
import ban from "@tabler/icons/outline/ban.svg?raw";
import barbell from "@tabler/icons/outline/barbell.svg?raw";
import bike from "@tabler/icons/outline/bike.svg?raw";
import book from "@tabler/icons/outline/book.svg?raw";
import books from "@tabler/icons/outline/books.svg?raw";
import building from "@tabler/icons/outline/building.svg?raw";
import bus from "@tabler/icons/outline/bus.svg?raw";
import car from "@tabler/icons/outline/car.svg?raw";
import check from "@tabler/icons/outline/check.svg?raw";
import chevronLeft from "@tabler/icons/outline/chevron-left.svg?raw";
import chevronRight from "@tabler/icons/outline/chevron-right.svg?raw";
import cloud from "@tabler/icons/outline/cloud.svg?raw";
import coffee from "@tabler/icons/outline/coffee.svg?raw";
import externalLink from "@tabler/icons/outline/external-link.svg?raw";
import eyeOff from "@tabler/icons/outline/eye-off.svg?raw";
import eye from "@tabler/icons/outline/eye.svg?raw";
import home from "@tabler/icons/outline/home.svg?raw";
import key from "@tabler/icons/outline/key.svg?raw";
import logout from "@tabler/icons/outline/logout.svg?raw";
import map from "@tabler/icons/outline/map.svg?raw";
import message from "@tabler/icons/outline/message.svg?raw";
import playerPause from "@tabler/icons/outline/player-pause.svg?raw";
import playerPlay from "@tabler/icons/outline/player-play.svg?raw";
import pill from "@tabler/icons/outline/pill.svg?raw";
import plus from "@tabler/icons/outline/plus.svg?raw";
import questionMark from "@tabler/icons/outline/question-mark.svg?raw";
import settings from "@tabler/icons/outline/settings.svg?raw";
import shoppingCart from "@tabler/icons/outline/shopping-cart.svg?raw";
import sparkles from "@tabler/icons/outline/sparkles.svg?raw";
import star from "@tabler/icons/outline/star.svg?raw";
import thumbDown from "@tabler/icons/outline/thumb-down.svg?raw";
import thumbUp from "@tabler/icons/outline/thumb-up.svg?raw";
import toolsKitchen from "@tabler/icons/outline/tools-kitchen-2.svg?raw";
import trees from "@tabler/icons/outline/trees.svg?raw";
import user from "@tabler/icons/outline/user.svg?raw";
import users from "@tabler/icons/outline/users.svg?raw";
import walk from "@tabler/icons/outline/walk.svg?raw";
import washMachine from "@tabler/icons/outline/wash-machine.svg?raw";
import x from "@tabler/icons/outline/x.svg?raw";

const OUTLINE = {
  "arrow-left": arrowLeft,
  ban,
  barbell,
  bike,
  book,
  books,
  building,
  bus,
  car,
  check,
  "chevron-left": chevronLeft,
  "chevron-right": chevronRight,
  cloud,
  coffee,
  "external-link": externalLink,
  eye,
  "eye-off": eyeOff,
  home,
  key,
  logout,
  map,
  message,
  "player-pause": playerPause,
  "player-play": playerPlay,
  pill,
  plus,
  "question-mark": questionMark,
  settings,
  "shopping-cart": shoppingCart,
  sparkles,
  star,
  "thumb-down": thumbDown,
  "thumb-up": thumbUp,
  "tools-kitchen": toolsKitchen,
  trees,
  user,
  users,
  walk,
  "wash-machine": washMachine,
  x,
};

/** Filled versions, for what's chosen (a saved star, a pressed thumb, the travel mode shown). */
const FILLED: Partial<Record<IconName, string>> = {
  bike: bikeFilled,
  bus: busFilled,
  car: carFilled,
  star: starFilled,
  "thumb-down": thumbDownFilled,
  "thumb-up": thumbUpFilled,
};

export type IconName = keyof typeof OUTLINE;

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const parsed = new Map<string, SVGSVGElement>();

/** Tabler's file, read once, without its size, classes, or the invisible 24×24 box it draws first. */
function template(source: string): SVGSVGElement {
  let svg = parsed.get(source);
  if (!svg) {
    const holder = document.createElement("div");
    holder.innerHTML = source.trim();
    const original = holder.querySelector("svg")!;
    svg = document.createElementNS(SVG_NAMESPACE, "svg");
    for (const name of ["viewBox", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"]) {
      const value = original.getAttribute(name);
      if (value !== null) {
        svg.setAttribute(name, value);
      }
    }
    // Without the files' line breaks, so an icon adds no text to its label.
    svg.innerHTML = original.innerHTML
      .replace(/<path stroke="none" d="M0 0h24v24H0z" fill="none"\s*\/?>(<\/path>)?/, "")
      .replace(/>\s+</g, "><")
      .trim();
    parsed.set(source, svg);
  }
  return svg;
}

/** An icon, outlined or (when there's a filled version) filled. */
export function icon(name: IconName, options: { filled?: boolean } = {}): SVGSVGElement {
  const filled = options.filled === true && FILLED[name] !== undefined;
  const svg = template(filled ? FILLED[name]! : OUTLINE[name]).cloneNode(true) as SVGSVGElement;
  svg.setAttribute("class", "icon");
  svg.dataset.icon = name;
  if (filled) {
    svg.dataset.filled = "true";
  }
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  return svg;
}

/** Sets an element's content to an icon and its label. */
export function withIcon(element: HTMLElement, name: IconName, label: string, options: { filled?: boolean } = {}): void {
  element.replaceChildren(icon(name, options), label);
}

/** A link to another site: its label, then the "opens elsewhere" icon. */
export function linkOut(link: HTMLAnchorElement, label: string): void {
  link.replaceChildren(label, icon("external-link"));
  link.classList.add("link-out");
}

/** Puts an icon in each `<span data-icon="name">` in the page's HTML. */
export function fillIcons(root: ParentNode): void {
  for (const spot of root.querySelectorAll<HTMLElement>("span[data-icon]")) {
    const name = spot.dataset.icon as IconName;
    if (name in OUTLINE) {
      spot.replaceChildren(icon(name));
    }
  }
}
