import { useEffect } from "react";
import { keyboardHeight } from "../pwa/keyboard-height";

const TYPED = "input:not([type]), input[type=text], input[type=number], input[type=search], input[type=tel], input[type=url], textarea";
const TAP_SLOP = 10;
const POP_UP = "[role=dialog], [role=alertdialog]";
/** Longer than the slide of a pop-up that makes room for the keyboard. */
const POP_UP_SLIDE_MS = 260;
/** Used until the first keyboard has been measured: the taller letter keyboard on current iPhones. */
const FIRST_GUESS = 380;
const TALL_FIELD = 120;
const SLIDE_MS = 250;

/**
 * iOS reveals a focused field by sliding the whole page, which drags the bar at the top off the screen and back.
 * Inside a workout we focus without that slide and lift only the workout itself, so the bar never moves.
 * Pop-ups already make room above the keyboard, so there the slide is only skipped.
 */
export function useSteadyKeyboard() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    let lift = 0;
    let lifted: HTMLElement | null = null;
    let keyboard = Math.min(FIRST_GUESS, Math.round(window.innerHeight * 0.56));
    let startX = 0;
    let startY = 0;
    let wasBelowTop = window.scrollY > 0;
    let hiddenCaret: HTMLElement | null = null;
    let caretTimer: ReturnType<typeof setTimeout> | undefined;
    let blurTimer: ReturnType<typeof setTimeout> | undefined;
    let popUpTimer: ReturnType<typeof setTimeout> | undefined;

    const typing = () => {
      const active = document.activeElement;
      return active instanceof HTMLElement && active.matches(TYPED) ? active : null;
    };
    const setLift = (host: HTMLElement | null, amount: number, slide: boolean) => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (lifted && lifted !== host) { lifted.style.removeProperty("transform"); lifted.style.removeProperty("transition"); }
      lifted = host;
      lift = host ? amount : 0;
      if (!host) return;
      host.style.transition = slide && !calm ? `transform ${SLIDE_MS}ms ease-out` : "none";
      if (lift) host.style.transform = `translateY(${-lift}px)`;
      else host.style.removeProperty("transform");
    };
    const showCaret = () => { hiddenCaret?.style.removeProperty("caret-color"); hiddenCaret = null; };
    const reveal = (field: HTMLElement) => {
      const host = field.closest<HTMLElement>(".workout-main");
      if (!host) return;
      if (lifted !== host) setLift(host, 0, false);
      // The rect can be read in the middle of a slide, so take the slide out of it first.
      const shown = new DOMMatrix(getComputedStyle(host).transform).m42;
      const rect = field.getBoundingClientRect();
      const top = rect.top - shown - lift;
      const height = Math.min(rect.height, TALL_FIELD);
      // Sideways the bars step aside while you type (globals.css), so they take no room.
      const sideways = window.innerWidth > window.innerHeight && window.innerHeight <= 500;
      const bars = sideways ? [] : [...document.querySelectorAll(".workout-header, .rest-timer")];
      const ceiling = Math.max(0, ...bars.map((bar) => bar.getBoundingClientRect().bottom)) + 8;
      const floor = window.innerHeight - keyboard;
      if (top >= ceiling && top + height <= floor - 16) return;
      const wanted = Math.max(ceiling, (floor - height) / 2);
      setLift(host, Math.max(0, Math.round(lift + top - wanted)), true);
      // iOS draws the cursor by itself and it trails behind a slide, so it waits until the field is in place.
      if (hiddenCaret !== field) showCaret();
      field.style.caretColor = "transparent";
      clearTimeout(caretTimer);
      hiddenCaret = field;
      caretTimer = setTimeout(showCaret, SLIDE_MS + 50);
    };
    /** The lift becomes ordinary scrolling once the keyboard is gone, so nothing jumps back. */
    const settle = () => {
      if (!lift) return;
      const amount = lifted?.isConnected ? lift : 0;
      setLift(null, 0, false);
      if (amount) window.scrollBy({ top: amount, behavior: "instant" });
    };

    const onTouchStart = (event: TouchEvent) => {
      startX = event.touches[0]?.clientX ?? 0;
      startY = event.touches[0]?.clientY ?? 0;
    };
    const onTouchEnd = (event: TouchEvent) => {
      const field = event.target;
      const touch = event.changedTouches[0];
      if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) || !touch || event.touches.length) return;
      if (!field.matches(TYPED) || field.disabled || field.readOnly || field === document.activeElement || !field.closest(`.workout-main, ${POP_UP}`)) return;
      if (Math.hypot(touch.clientX - startX, touch.clientY - startY) > TAP_SLOP || !event.cancelable) return;
      event.preventDefault();
      field.focus({ preventScroll: true });
      if (field.type !== "number") field.setSelectionRange(field.value.length, field.value.length);
      reveal(field);
    };
    const onFocusOut = () => {
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => { if (!typing()?.closest(".workout-main")) settle(); }, 60);
    };
    const onResize = () => {
      const height = keyboardHeight(window, viewport);
      const field = typing();
      if (height < 120 || !field) return;
      keyboard = height;
      if (field.closest(POP_UP)) {
        clearTimeout(popUpTimer);
        popUpTimer = setTimeout(() => { if (typing() === field) field.scrollIntoView({ block: "nearest", behavior: "instant" }); }, POP_UP_SLIDE_MS);
        return;
      }
      // Only after our own lift: when iOS has moved the page itself, a second correction would fight it.
      if (viewport.offsetTop === 0) reveal(field);
    };
    /** At the very top of the page the lifted part would otherwise stay out of reach. */
    const onScroll = () => {
      if (lift && wasBelowTop && window.scrollY <= 0) setLift(lifted, 0, true);
      wasBelowTop = window.scrollY > 0;
    };

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: false });
    document.addEventListener("focusout", onFocusOut);
    viewport.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(blurTimer);
      clearTimeout(popUpTimer);
      clearTimeout(caretTimer);
      showCaret();
      setLift(null, 0, false);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("focusout", onFocusOut);
      viewport.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
}
