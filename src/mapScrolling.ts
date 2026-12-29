/** A few pixels of rounding don't count as a page to scroll. */
const SLACK_PX = 4;

/**
 * Whether moving over the map should move the page instead, with two fingers to move the map. Only on
 * a touch screen with more page below, where the map fills most of the screen and would trap a
 * one-finger swipe. With a mouse or trackpad, a plain scroll always zooms the map.
 */
export function mapYieldsToPage({ pageHeight, windowHeight, touchScreen }: { pageHeight: number; windowHeight: number; touchScreen: boolean }): boolean {
  return touchScreen && pageHeight > windowHeight + SLACK_PX;
}
