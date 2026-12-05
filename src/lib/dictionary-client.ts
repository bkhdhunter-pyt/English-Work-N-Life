"use client";

import { postAi } from "@/lib/api";
import { cached, db } from "@/lib/db";
import { normalizeQuery, type DictEntry } from "@/lib/dictionary";
import type { ImageHit } from "@/lib/images";

// Not under "dict:" — that prefix holds lookups, and "recent" is a word too.
const RECENT_KEY = "recent:dict";
const MAX_RECENT = 20;

/** Look a word up; a found entry is kept in the local cache so the next lookup is instant. */
export async function lookupWord(query: string): Promise<DictEntry> {
  const key = `dict:${normalizeQuery(query)}`;
  const hit = await db.cache.get(key);
  if (hit) return hit.value as DictEntry;
  const entry = await postAi<DictEntry>("/api/dictionary", { query });
  if (!entry.not_found) await db.cache.put({ key, value: entry, at: Date.now() });
  return entry;
}

/** One free-licence picture for an image query, or null. Cached (including "none"). */
export function findImage(q: string): Promise<ImageHit | null> {
  return cached(`img:${normalizeQuery(q)}`, async () => {
    const res = await fetch(`/api/image?q=${encodeURIComponent(q)}`);
    if (!res.ok) throw new Error(`image ${res.status}`);
    return (await res.json()) as ImageHit | null;
  }).catch(() => null);
}

/** The picture's small version as bytes, through our allow-listed proxy; null when it cannot be downloaded. */
export async function fetchImageBlob(hit: ImageHit): Promise<Blob | null> {
  try {
    const res = await fetch(`/api/image/file?u=${encodeURIComponent(hit.thumb)}`);
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.type.startsWith("image/") ? blob : null;
  } catch {
    return null;
  }
}

export async function recentLookups(): Promise<string[]> {
  const row = await db.cache.get(RECENT_KEY);
  return Array.isArray(row?.value) ? (row.value as string[]) : [];
}

/** Put a looked-up word first in the recent list (no duplicates, at most 20). */
export async function pushRecent(q: string): Promise<string[]> {
  const word = q.trim().replace(/\s+/g, " ");
  const norm = normalizeQuery(word);
  if (!norm) return recentLookups();
  const list = [word, ...(await recentLookups()).filter((w) => normalizeQuery(w) !== norm)].slice(0, MAX_RECENT);
  await db.cache.put({ key: RECENT_KEY, value: list, at: Date.now() });
  return list;
}
