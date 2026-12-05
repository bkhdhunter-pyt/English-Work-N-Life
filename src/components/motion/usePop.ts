"use client";

import type { RefObject } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { useReducedMotion } from "@/hooks/useReducedMotion";

gsap.registerPlugin(useGSAP);

/** Celebration entrance: the element pops in, then its [data-pop-child] children rise in one after another. Runs when deps change. */
export function usePop(ref: RefObject<HTMLElement | null>, deps: unknown[]): void {
  const reduced = useReducedMotion();
  useGSAP(
    () => {
      const el = ref.current;
      if (!el || reduced) return;
      const tl = gsap.timeline();
      tl.fromTo(el, { scale: 0.6, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.6, ease: "back.out(2)" });
      const kids = el.querySelectorAll("[data-pop-child]");
      if (kids.length) tl.from(kids, { y: 10, autoAlpha: 0, duration: 0.35, stagger: 0.08, ease: "power2.out" }, "-=0.25");
    },
    { dependencies: [...deps, reduced], scope: ref },
  );
}
