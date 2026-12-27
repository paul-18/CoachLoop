/** The keys and the bar above them on a sideways iPhone. */
const SIDEWAYS_KEYS = 240;
/** Anything smaller is a browser bar or rounding, not a keyboard. */
const LEAST = 30;

/** How much of the page the on-screen keyboard covers, 0 when it is closed.
 * A sideways iPhone often reports only the small bar above the keys (68 instead of 240), which left pop-ups behind the keyboard. */
export function keyboardHeight(page: { innerWidth: number; innerHeight: number }, viewport: { height: number; scale: number }): number {
  if (viewport.scale !== 1) return 0;
  const reported = Math.round(page.innerHeight - viewport.height);
  if (reported <= LEAST) return 0;
  const sideways = page.innerWidth > page.innerHeight && page.innerHeight <= 500;
  return sideways ? Math.max(reported, Math.min(SIDEWAYS_KEYS, page.innerHeight - 140)) : reported;
}
