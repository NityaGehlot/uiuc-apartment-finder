/** A few pixels of rounding don't count as a page to scroll. */
const SLACK_PX = 4;

/**
 * Whether the page is taller than the window. While it is, scrolling over the map scrolls the page,
 * and zooming the map takes ⌘ or Ctrl (or two fingers on a phone); when everything fits, the scroll
 * wheel zooms the map as usual.
 */
export function pageScrolls(pageHeight: number, windowHeight: number): boolean {
  return pageHeight > windowHeight + SLACK_PX;
}
