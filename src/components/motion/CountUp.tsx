"use client";

import { useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { useReducedMotion } from "@/hooks/useReducedMotion";

gsap.registerPlugin(useGSAP);

/** A whole number that counts up from 0 when it first appears, and from its old value when it changes. */
export default function CountUp({ value, className }: { value: number; className?: string }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useGSAP(
    () => {
      const state = { v: from.current };
      const tween = gsap.to(state, {
        v: value,
        duration: reduced ? 0 : 0.8,
        ease: "power2.out",
        onUpdate: () => setShown(Math.round(state.v)),
        onComplete: () => {
          from.current = value;
        },
      });
      return () => {
        from.current = Math.round(state.v);
        tween.kill();
      };
    },
    { dependencies: [value, reduced] },
  );
  return <span className={className}>{shown}</span>;
}
