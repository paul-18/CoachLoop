const LONGEST_WAIT_MS = 1500;

/** Takes the opening animation of index.html away: never before the dumbbell is whole, and only once there is something to show. */
export function liftOpeningScreen(root: HTMLElement, opening: HTMLElement | null) {
  if (!opening) return;
  const lift = async () => {
    const parts = (opening.getAnimations?.({ subtree: true }) ?? []).filter((animation) => animation instanceof CSSAnimation && animation.animationName !== "cl-late");
    // In the background animations stand still, so there is a limit.
    await Promise.race([Promise.allSettled(parts.map((animation) => animation.finished)), new Promise((done) => setTimeout(done, LONGEST_WAIT_MS))]);
    opening.classList.add("is-leaving");
    const fade = opening.getAnimations?.().map((animation) => animation.finished) ?? [];
    await Promise.race([Promise.allSettled(fade), new Promise((done) => setTimeout(done, LONGEST_WAIT_MS))]);
    opening.remove();
  };
  const ready = () => Boolean(root.firstElementChild) && !root.querySelector("[data-opening]");
  if (ready()) { void lift(); return; }
  const watcher = new MutationObserver(() => { if (ready()) { watcher.disconnect(); void lift(); } });
  watcher.observe(root, { childList: true, subtree: true });
}
