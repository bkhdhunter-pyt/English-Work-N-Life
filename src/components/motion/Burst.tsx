"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { useReducedMotion } from "@/hooks/useReducedMotion";

gsap.registerPlugin(useGSAP);

const COLORS = ["var(--color-brand)", "var(--color-accent)", "var(--color-sun)", "var(--color-good)"];
const COUNT = 12;

/** A one-off burst of coloured dots from the centre of its parent (which must be position: relative). */
export default function Burst() {
  const root = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useGSAP(
    () => {
      if (reduced || !root.current) return;
      const dots = gsap.utils.toArray<HTMLElement>("[data-dot]", root.current);
      dots.forEach((d, i) => {
        const angle = (i / dots.length) * Math.PI * 2 + gsap.utils.random(-0.2, 0.2);
        const dist = gsap.utils.random(60, 120);
        gsap.fromTo(
          d,
          { x: 0, y: 0, scale: 0.4, autoAlpha: 1 },
          { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, scale: 1, autoAlpha: 0, duration: gsap.utils.random(0.8, 1.2), ease: "power3.out", delay: 0.15 },
        );
      });
    },
    { scope: root, dependencies: [reduced] },
  );
  if (reduced) return null;
  return (
    <div ref={root} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2">
      {Array.from({ length: COUNT }, (_, i) => (
        <span key={i} data-dot className="absolute -ml-1 -mt-1 h-2 w-2 rounded-full opacity-0" style={{ background: COLORS[i % COLORS.length] }} />
      ))}
    </div>
  );
}
