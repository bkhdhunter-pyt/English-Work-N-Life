"use client";

import { db } from "@/lib/db";
import type { TutorMode, TutorSession } from "./types";

/** Create and store a new E-Tutor session; returns its id. */
export async function createTutorSession(mode: TutorMode, topicId: string, engine: string): Promise<string> {
  const now = Date.now();
  const s: TutorSession = { id: crypto.randomUUID(), mode, topicId, engine, messages: [], createdAt: now, updatedAt: now };
  await db.tutorSessions.put(s as never);
  return s.id;
}

export async function saveTutorSession(s: TutorSession): Promise<void> {
  await db.tutorSessions.put({ ...s, updatedAt: Date.now() } as never);
}

export const newMessageId = () => crypto.randomUUID();
