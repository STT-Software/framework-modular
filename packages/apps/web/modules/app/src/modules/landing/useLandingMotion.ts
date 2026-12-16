import { useLayoutEffect, useRef } from "react";

// Start when enough of the artwork is visible, then keep its place between visits.
export function useLoopMotion<T extends Element>(threshold: number, blocked = false) {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !window.IntersectionObserver || blocked) return;

    const target = element.querySelector("[data-motion-target]") ?? element;
    let visible = false;
    let started = false;
    const sync = () => {
      if (visible && !document.hidden) {
        started = true;
        element.setAttribute("data-motion", "active");
      } else if (started) {
        element.setAttribute("data-motion", "paused");
      }
    };
    const observer = new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      visible = entry.isIntersecting && (started || entry.intersectionRatio >= threshold);
      sync();
    }, { threshold: [0, threshold] });
    document.addEventListener("visibilitychange", sync);
    const observe = () => observer.observe(target);
    if (target instanceof HTMLImageElement && !target.complete) {
      target.addEventListener("load", observe, { once: true });
    } else {
      observe();
    }
    return () => {
      document.removeEventListener("visibilitychange", sync);
      target.removeEventListener("load", observe);
      observer.disconnect();
      element.removeAttribute("data-motion");
    };
  }, [blocked, threshold]);

  return ref;
}

// Key the animated parts by selection so a rapid change replaces the previous animation.
export function useSelectionMotion<T extends Element>(selection: string | number) {
  const ref = useRef<T>(null);
  const previous = useRef(selection);

  useLayoutEffect(() => {
    if (previous.current === selection) return;
    previous.current = selection;
    const element = ref.current;
    if (!element) return;
    element.setAttribute("data-motion", "active");
    return () => element.removeAttribute("data-motion");
  }, [selection]);

  return ref;
}
