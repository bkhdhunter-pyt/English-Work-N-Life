"use client";

import { useEffect } from "react";
import { runAutoBackup } from "@/lib/autobackup";

/** Runs the daily folder backup once, a few seconds after the app opens. Renders nothing. */
export default function AutoBackup() {
  useEffect(() => {
    const t = window.setTimeout(() => void runAutoBackup(), 5000);
    return () => window.clearTimeout(t);
  }, []);
  return null;
}
