"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Hand, X } from "lucide-react";
import type { GuideTarget, GuideTour } from "../domain/guide";

type Box = { top: number; left: number; width: number; height: number };
const GAP = 14, EDGE = 12, PAD = 5;
/** How long a screen may take to open before the guide says it cannot find the button. */
const LOST_MS = 3000, SKIP_MS = 1200, BACK_MS = 700;

const visible = (element: Element) => { const box = element.getBoundingClientRect(); return box.width > 0 && box.height > 0 && !element.closest('[data-state="closed"][role], [inert]'); };
const find = ({ css, text }: GuideTarget) => [...document.querySelectorAll<HTMLElement>(css)].find((element) => (!text || element.textContent?.includes(text)) && visible(element)) ?? null;
const same = (a: Box | null, b: Box | null) => a === b || Boolean(a && b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);

/** Rings the real button on the real screen and says what it does. The page underneath stays fully usable. */
export function GuidePointer({ tour, onDone, onClose }: { tour: GuideTour; /** Back to the guide. */ onDone: () => void; /** Stay here. */ onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [lost, setLost] = useState(false);
  const [height, setHeight] = useState(120);
  const bubble = useRef<HTMLDivElement>(null);
  const stop = tour.stops[index]!, last = index === tour.stops.length - 1;

  useEffect(() => {
    const before = tour.stops[index - 1], after = tour.stops[index + 1];
    let frame = 0, missingSince = performance.now(), scrolledTo: HTMLElement | null = null, pressed = false, moved = false;
    const go = (to: number) => { if (moved) return; moved = true; setLost(false); setBox(null); setIndex(to); };
    const look = () => {
      const element = find(stop.at), now = performance.now();
      // The note steps aside while someone types, and finds its place again afterwards.
      if (document.documentElement.hasAttribute("data-keyboard")) { scrolledTo = null; missingSince = now; frame = requestAnimationFrame(look); return; }
      if (element) {
        missingSince = now;
        setLost(false);
        if (scrolledTo !== element) {
          scrolledTo = element;
          const { top, bottom, height: tall } = element.getBoundingClientRect();
          // In a window on a low screen the middle leaves no room for the note, so the target goes up. On a page it would end up under the header.
          const middleFits = !element.closest('[role="dialog"]') || (window.innerHeight - tall) / 2 > (bubble.current?.offsetHeight ?? 120) + PAD + GAP + EDGE;
          if (top < 130 || bottom > window.innerHeight - 190) element.scrollIntoView({ block: middleFits || tall > window.innerHeight / 2 ? "center" : "start", behavior: "instant" });
        }
        const { top, left, width, height: tall } = element.getBoundingClientRect();
        setBox((old) => { const next = { top, left, width, height: tall }; return same(old, next) ? old : next; });
      } else {
        setBox(null);
        const gone = now - missingSince;
        if (stop.optional && gone > SKIP_MS) { if (after) go(index + 1); else onDone(); return; }
        // A menu that was closed without choosing: show how to open it again.
        if (before && !before.look && !stop.optional && gone > BACK_MS && find(before.at)) { go(index - 1); return; }
        if (gone > LOST_MS) setLost(true);
      }
      if (pressed && after && find(after.at)) { go(index + 1); return; }
      if (!moved) frame = requestAnimationFrame(look);
    };
    const inTarget = (event: Event) => event.target instanceof Node && Boolean(find(stop.at)?.contains(event.target));
    // Some menus open as the finger lands, and the click then goes to something else.
    const onPress = (event: Event) => { if (!stop.look && inTarget(event) && !(after && find(after.at))) pressed = true; };
    const onClick = (event: Event) => { if (!stop.look && inTarget(event)) { if (after) window.setTimeout(() => go(index + 1), 0); else onDone(); } };
    document.addEventListener("pointerdown", onPress, true);
    document.addEventListener("click", onClick, true);
    frame = requestAnimationFrame(look);
    return () => { moved = true; cancelAnimationFrame(frame); document.removeEventListener("pointerdown", onPress, true); document.removeEventListener("click", onClick, true); };
  }, [index, onDone, stop, tour]);

  // Touching the note must not count as leaving an open menu or window.
  useEffect(() => {
    const node = bubble.current;
    if (!node) return;
    const keep = (event: Event) => event.stopPropagation();
    const noFocus = (event: Event) => { event.stopPropagation(); event.preventDefault(); };
    node.addEventListener("pointerdown", keep);
    node.addEventListener("mousedown", noFocus);
    return () => { node.removeEventListener("pointerdown", keep); node.removeEventListener("mousedown", noFocus); };
  }, []);
  useLayoutEffect(() => { const tall = bubble.current?.offsetHeight; if (tall && tall !== height) setHeight(tall); }, [height, index, lost, box]);

  let place: React.CSSProperties = { bottom: `calc(env(safe-area-inset-bottom, 0px) + 96px)` };
  if (box) {
    const under = box.top + box.height + PAD + GAP, over = box.top - PAD - GAP - height;
    const roomUnder = window.innerHeight - under - height - EDGE, roomOver = over - EDGE;
    // A target as tall as the screen leaves no room, so the note sits on its lower part.
    place = roomUnder >= 0 ? { top: under } : roomOver >= 0 ? { top: over } : { bottom: `calc(env(safe-area-inset-bottom, 0px) + ${EDGE}px)` };
  }
  // Something as wide as the screen keeps its ring in sight.
  const ringLeft = box ? Math.max(4, box.left - PAD) : 0;
  const ring = box ? { top: box.top - PAD, left: ringLeft, width: Math.min(window.innerWidth - 4, box.left + box.width + PAD) - ringLeft, height: box.height + PAD * 2 } : undefined;
  return createPortal(<div className="guide-layer">
    {box && <div className={`guide-ring${stop.look ? "" : " is-tap"}`} aria-hidden="true" style={ring} />}
    <div ref={bubble} className="guide-bubble" role="status" aria-live="polite" style={place}>
      <div className="guide-bubble-head"><span>{index + 1} of {tour.stops.length}</span><button type="button" aria-label="Close the guide and stay here" onClick={onClose}><X aria-hidden="true" /></button></div>
      <p>{lost ? "That is not on the screen right now." : stop.say}</p>
      <div className="guide-bubble-foot">
        {lost ? <button type="button" className="is-main" onClick={onDone}>Back to the guide</button>
          : stop.look ? <button type="button" className="is-main" onClick={() => { if (last) onDone(); else { setBox(null); setIndex(index + 1); } }}>{last ? "Done" : "Next"}</button>
          : <span><Hand aria-hidden="true" /> Tap it to go on</span>}
      </div>
    </div>
  </div>, document.body);
}
