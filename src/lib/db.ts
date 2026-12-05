"use client";

import Dexie, { type Table } from "dexie";
import type { Lesson } from "@/lib/transcript/types";
import type { ChatMessage, ChatSummary, Scenario } from "@/lib/chat-types";
import { newCard, type SrsState } from "@/lib/srs";
import { dayKey, type Activity } from "@/lib/stats";
import type { XpSource } from "@/lib/xp";
import type { FluencySummary } from "@/lib/tutor/types";
import { mergeSenses, type DictSense } from "@/lib/dictionary";
import type { ImageHit } from "@/lib/images";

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
  /** Meanings saved from the dictionary, one example each. */
  senses?: DictSense[];
  /** Key in `images` of the picture kept for offline review. */
  imageKey?: string;
  imageCredit?: string;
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

/** A dictionary picture kept on this device ("vocab:<key>"); not in backups. */
export interface ImageRow {
  key: string;
  blob: Blob;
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

/** One XP grant. String ids (UUID) so backups from two devices merge without collisions. */
export interface XpEvent {
  id: string;
  at: number;
  /** Local calendar day YYYY-MM-DD */
  date: string;
  source: XpSource;
  amount: number;
  meta?: Record<string, string | number>;
}

/* E-Tutor tables (filled in Phase 4); declared now so the database migrates only once. */
export interface TutorTopicRow {
  id: string;
  mode: "onshore" | "offshore";
  [k: string]: unknown;
}
export interface TutorSessionRow {
  id: string;
  mode: "onshore" | "offshore";
  topicId: string;
  updatedAt: number;
  [k: string]: unknown;
}
export interface WorkLogRow {
  date: string;
  updatedAt: number;
  [k: string]: unknown;
}
export interface TutorNoteRow {
  id: string;
  mode: "onshore" | "offshore";
  createdAt: number;
  [k: string]: unknown;
}

/** A 2-minute benchmark recording; the audio stays on this device in `recordings` ("benchmark:<id>"). */
export interface Benchmark {
  id: string;
  at: number;
  /** Local calendar day YYYY-MM-DD */
  date: string;
  prompt: string;
  transcript: string;
  durationSec: number;
  fluency: FluencySummary | null;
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
  xpEvents!: Table<XpEvent, string>;
  tutorTopics!: Table<TutorTopicRow, string>;
  tutorSessions!: Table<TutorSessionRow, string>;
  workLog!: Table<WorkLogRow, string>;
  tutorNotes!: Table<TutorNoteRow, string>;
  benchmarks!: Table<Benchmark, string>;
  images!: Table<ImageRow, string>;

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
    this.version(2).stores({
      xpEvents: "id, date, source, at",
      tutorTopics: "id, mode",
      tutorSessions: "id, mode, topicId, updatedAt",
      workLog: "date",
      tutorNotes: "id, mode, createdAt",
    });
    this.version(3).stores({ benchmarks: "id, date, at" });
    this.version(4).stores({ images: "key" });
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

/** Store the best score for a sentence; returns the best score it had before (undefined if never scored). */
export async function saveScore(lessonId: string, mode: PracticeMode, index: number, score: number): Promise<{ previous: number | undefined }> {
  const p = await getProgress(lessonId, mode);
  const previous = p.scores[index];
  p.scores = { ...p.scores, [index]: Math.max(previous ?? 0, score) };
  p.updatedAt = Date.now();
  await db.progress.put(p);
  return { previous };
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

const senseLabel = (s: DictSense) => (s.pos ? `(${s.pos}) ${s.meaning_vi}` : s.meaning_vi);

/**
 * Save one dictionary meaning. A new word becomes a card due now; a known word gets the meaning added
 * (its review schedule is kept). The picture, if given and the card has none yet, is stored offline.
 */
export async function saveSense(input: {
  text: string;
  ipa?: string | null;
  sense: DictSense;
  image?: { hit: ImageHit; blob: Blob } | null;
}): Promise<"created" | "merged" | "exists"> {
  const key = vocabKey(input.text);
  const imageKey = `vocab:${key}`;
  return db.transaction("rw", db.vocab, db.images, async () => {
    const old = await db.vocab.where("key").equals(key).first();
    const senses = mergeSenses(old?.senses, [input.sense]);
    if (old && senses.length === (old.senses?.length ?? 0)) return "exists" as const;

    const joined = senses.map(senseLabel).join("; ");
    const keepOld = old?.meaning && !old.senses?.length && !senses.some((s) => s.meaning_vi.toLowerCase() === old.meaning!.trim().toLowerCase());
    const withImage = input.image && !old?.imageKey;
    if (withImage) await db.images.put({ key: imageKey, blob: input.image!.blob, at: Date.now() });
    const picture = withImage ? { imageKey, imageCredit: input.image!.hit.credit } : {};

    if (old) {
      await db.vocab.update(old.id!, {
        senses,
        meaning: keepOld ? `${old.meaning}; ${joined}` : joined,
        example: old.example || input.sense.example,
        exampleVi: old.exampleVi || input.sense.example_vi,
        ipa: old.ipa || input.ipa || undefined,
        ...picture,
      });
      return "merged" as const;
    }
    const text = input.text.trim().replace(/\s+/g, " ");
    await db.vocab.add({
      ...newCard(),
      due: 0,
      key,
      text,
      kind: /\s/.test(text) ? "phrase" : "word",
      meaning: joined,
      ipa: input.ipa || undefined,
      example: input.sense.example,
      exampleVi: input.sense.example_vi,
      senses,
      sourceTitle: "Tra từ",
      createdAt: Date.now(),
      ...picture,
    });
    return "created" as const;
  });
}

export async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = await db.cache.get(key);
  if (hit) return hit.value as T;
  const value = await load();
  await db.cache.put({ key, value, at: Date.now() });
  return value;
}

const EXPORT_TABLES = [
  "lessons",
  "progress",
  "vocab",
  "practice",
  "conversations",
  "scenarios",
  "xpEvents",
  "tutorTopics",
  "tutorSessions",
  "workLog",
  "tutorNotes",
  "benchmarks",
] as const;

export async function exportAll(): Promise<string> {
  const data: Record<string, unknown[]> = {};
  for (const t of EXPORT_TABLES) data[t] = await db.table(t).toArray();
  return JSON.stringify({ app: "english-work-life", version: 3, exportedAt: new Date().toISOString(), data });
}

const rowsOf = <T,>(data: Record<string, unknown>, t: string): T[] => (Array.isArray(data[t]) ? (data[t] as T[]) : []);
const translated = (l: Lesson) => l.sentences.filter((s) => s.vi).length;
const reviewed = (c: VocabCard) => c.reps + c.lapses;

/**
 * Merge a backup (v1, v2 or v3, possibly from another device) into this browser's data.
 * Idempotent: restoring the same file twice changes nothing the second time.
 */
export async function importAll(json: string): Promise<void> {
  const parsed = JSON.parse(json);
  if (parsed?.app !== "english-work-life" || !parsed.data) throw new Error("File sao lưu không đúng định dạng.");
  const data = parsed.data as Record<string, unknown>;
  await db.transaction("rw", EXPORT_TABLES.map((t) => db.table(t)), async () => {
    for (const l of rowsOf<Lesson>(data, "lessons")) {
      const cur = await db.lessons.get(l.id);
      if (!cur || translated(l) > translated(cur)) await db.lessons.put(l);
    }

    for (const p of rowsOf<LessonProgress>(data, "progress")) {
      const cur = await db.progress.get([p.lessonId, p.mode]);
      if (!cur) {
        await db.progress.put(p);
        continue;
      }
      const scores: Record<number, number> = { ...cur.scores };
      for (const [k, v] of Object.entries(p.scores ?? {})) scores[Number(k)] = Math.max(scores[Number(k)] ?? 0, v);
      const newer = (p.updatedAt ?? 0) > (cur.updatedAt ?? 0);
      await db.progress.put({ ...cur, scores, current: newer ? p.current : cur.current, updatedAt: Math.max(cur.updatedAt, p.updatedAt ?? 0) });
    }

    for (const c of rowsOf<VocabCard>(data, "vocab")) {
      const key = c.key ?? vocabKey(c.text);
      const cur = await db.vocab.where("key").equals(key).first();
      const incoming = { ...c, key };
      delete incoming.id;
      if (!cur) await db.vocab.add(incoming);
      else if (reviewed(c) > reviewed(cur) || (reviewed(c) === reviewed(cur) && c.due > cur.due)) await db.vocab.put({ ...incoming, id: cur.id });
    }

    for (const r of rowsOf<PracticeRow>(data, "practice")) {
      const cur = await db.practice.get([r.date, r.activity]);
      if (!cur || r.seconds > cur.seconds) await db.practice.put(r);
    }

    for (const c of rowsOf<Conversation>(data, "conversations")) {
      const dup = await db.conversations.where("scenarioId").equals(c.scenarioId).filter((x) => x.createdAt === c.createdAt).first();
      if (dup) continue;
      const incoming = { ...c };
      delete incoming.id;
      await db.conversations.add(incoming);
    }

    for (const w of rowsOf<WorkLogRow>(data, "workLog")) {
      const cur = await db.workLog.get(w.date);
      if (!cur || (w.updatedAt ?? 0) > (cur.updatedAt ?? 0)) await db.workLog.put(w);
    }

    for (const t of ["scenarios", "xpEvents", "tutorTopics", "tutorSessions", "tutorNotes", "benchmarks"] as const) {
      const rows = rowsOf<{ id: string }>(data, t).filter((r) => typeof r.id === "string");
      if (rows.length) await db.table(t).bulkPut(rows);
    }
  });
}
