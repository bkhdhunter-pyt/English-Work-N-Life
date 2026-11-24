"use client";

import Dexie, { type Table } from "dexie";
import type { Lesson } from "@/lib/transcript/types";
import type { ChatMessage, ChatSummary, Scenario } from "@/lib/chat-types";
import { newCard, type SrsState } from "@/lib/srs";
import { dayKey, type Activity } from "@/lib/stats";

export type PracticeMode = "shadowing" | "dictation";

export interface LessonProgress {
  lessonId: string;
  mode: PracticeMode;
  /** sentence index → best accuracy 0-100 */
  scores: Record<number, number>;
  current: number;
  updatedAt: number;
}

export interface VocabCard extends SrsState {
  id?: number;
  key: string;
  text: string;
  kind: "word" | "sentence" | "phrase";
  meaning?: string;
  ipa?: string;
  example?: string;
  exampleVi?: string;
  sourceTitle?: string;
  lessonId?: string;
  start?: number;
  end?: number;
  createdAt: number;
}

export interface PracticeRow {
  date: string;
  activity: Activity;
  seconds: number;
}

export interface CacheRow {
  key: string;
  value: unknown;
  at: number;
}

export interface RecordingRow {
  key: string;
  blob: Blob;
  at: number;
}

export interface Conversation {
  id?: number;
  scenarioId: string;
  messages: ChatMessage[];
  summary?: ChatSummary;
  createdAt: number;
  updatedAt: number;
}

class AppDB extends Dexie {
  lessons!: Table<Lesson, string>;
  progress!: Table<LessonProgress, [string, string]>;
  vocab!: Table<VocabCard, number>;
  practice!: Table<PracticeRow, [string, string]>;
  cache!: Table<CacheRow, string>;
  recordings!: Table<RecordingRow, string>;
  conversations!: Table<Conversation, number>;
  scenarios!: Table<Scenario, string>;

  constructor() {
    super("english-work-life");
    this.version(1).stores({
      lessons: "id, createdAt",
      progress: "[lessonId+mode], lessonId, updatedAt",
      vocab: "++id, &key, due, createdAt",
      practice: "[date+activity], date",
      cache: "key",
      recordings: "key",
      conversations: "++id, scenarioId, updatedAt",
      scenarios: "id",
    });
  }
}

export const db = new AppDB();

export const vocabKey = (text: string) => text.trim().toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ");

export async function addPractice(activity: Activity, seconds: number): Promise<void> {
  if (seconds <= 0) return;
  const date = dayKey();
  await db.transaction("rw", db.practice, async () => {
    const row = await db.practice.get([date, activity]);
    await db.practice.put({ date, activity, seconds: (row?.seconds ?? 0) + seconds });
  });
}

export async function getProgress(lessonId: string, mode: PracticeMode): Promise<LessonProgress> {
  return (await db.progress.get([lessonId, mode])) ?? { lessonId, mode, scores: {}, current: 0, updatedAt: 0 };
}

export async function saveScore(lessonId: string, mode: PracticeMode, index: number, score: number): Promise<void> {
  const p = await getProgress(lessonId, mode);
  p.scores = { ...p.scores, [index]: Math.max(p.scores[index] ?? 0, score) };
  p.updatedAt = Date.now();
  await db.progress.put(p);
}

export async function saveCurrent(lessonId: string, mode: PracticeMode, current: number): Promise<void> {
  const p = await getProgress(lessonId, mode);
  p.current = current;
  p.updatedAt = Date.now();
  await db.progress.put(p);
}

/** Save a word/phrase/sentence for review. Returns false if it already exists. */
export async function addVocab(
  card: Omit<VocabCard, keyof SrsState | "id" | "key" | "createdAt">,
): Promise<boolean> {
  const key = vocabKey(card.text);
  if (await db.vocab.where("key").equals(key).first()) return false;
  // due 0 = reviewable immediately (pages compare against a clock captured at mount)
  await db.vocab.add({ ...newCard(), due: 0, ...card, key, createdAt: Date.now() });
  return true;
}

export async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = await db.cache.get(key);
  if (hit) return hit.value as T;
  const value = await load();
  await db.cache.put({ key, value, at: Date.now() });
  return value;
}

const EXPORT_TABLES = ["lessons", "progress", "vocab", "practice", "conversations", "scenarios"] as const;

export async function exportAll(): Promise<string> {
  const data: Record<string, unknown[]> = {};
  for (const t of EXPORT_TABLES) data[t] = await db.table(t).toArray();
  return JSON.stringify({ app: "english-work-life", version: 1, exportedAt: new Date().toISOString(), data });
}

export async function importAll(json: string): Promise<void> {
  const parsed = JSON.parse(json);
  if (parsed?.app !== "english-work-life" || !parsed.data) throw new Error("File sao lưu không đúng định dạng.");
  await db.transaction("rw", EXPORT_TABLES.map((t) => db.table(t)), async () => {
    for (const t of EXPORT_TABLES) {
      const rows = parsed.data[t];
      if (Array.isArray(rows)) await db.table(t).bulkPut(rows);
    }
  });
}
