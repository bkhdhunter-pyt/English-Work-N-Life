"use client";

import { useRef, type ReactNode } from "react";
import { usePop } from "./usePop";

/** A div that pops in once when it appears (see usePop). */
export default function Pop({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  usePop(ref, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
