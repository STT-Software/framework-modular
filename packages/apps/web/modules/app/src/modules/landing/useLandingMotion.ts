import { useLayoutEffect, useRef } from "react";

function play(element: Element) {
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (preference.matches) return;

  let active = true;
  const stop = () => {
    if (!active) return;
    active = false;
    preference.removeEventListener("change", stop);
    element.removeAttribute("data-motion");
  };
  element.setAttribute("data-motion", "active");
  preference.addEventListener("change", stop, { once: true });
  // Release composited layers after the whole sequence, including delayed bars.
  const animations = element.getAnimations({ subtree: true });
  void Promise.allSettled(animations.map(animation => animation.finished)).then(stop);
  return stop;
}

export function useEntrance<T extends HTMLElement>(threshold = 0, { enabled = true, blocked = false } = {}) {
  const ref = useRef<T>(null);

  const played = useRef(false);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || played.current || !element || !window.IntersectionObserver || !element.getAnimations) return;
    element.setAttribute("data-awaiting", "");
    if (blocked) return () => element.removeAttribute("data-awaiting");

    const target = element.querySelector("[data-motion-target]") ?? element;
    let stop: (() => void) | undefined;
    let visible = false;
    const start = () => {
      if (!visible || document.hidden || played.current) return;
      played.current = true;
      document.removeEventListener("visibilitychange", start);
      observer.disconnect();
      element.removeAttribute("data-awaiting");
      stop = play(element);
    };
    const observer = new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      visible = entry.isIntersecting && entry.intersectionRatio >= threshold;
      start();
    }, { threshold });
    document.addEventListener("visibilitychange", start);
    const observe = () => observer.observe(target);
    if (target instanceof HTMLImageElement && !target.complete) {
      target.addEventListener("load", observe, { once: true });
    } else {
      observe();
    }
    return () => {
      document.removeEventListener("visibilitychange", start);
      target.removeEventListener("load", observe);
      observer.disconnect();
      element.removeAttribute("data-awaiting");
      stop?.();
    };
  }, [enabled, blocked, threshold]);

  return ref;
}

// Key the animated parts by selection so a rapid change replaces the previous animation.
export function useSelectionMotion<T extends Element>(selection: string | number) {
  const ref = useRef<T>(null);
  const previous = useRef(selection);

  useLayoutEffect(() => {
    if (previous.current === selection) return;
    previous.current = selection;
    if (ref.current) return play(ref.current);
  }, [selection]);

  return ref;
}
