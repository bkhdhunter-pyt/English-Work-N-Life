"use client";

import { db, exportAll } from "@/lib/db";
import { dayKey } from "@/lib/stats";

/* Daily backup into a folder the user picked (File System Access API: Chrome/Edge on a computer). */

const DIR_KEY = "autobackup:dir";
const LAST_KEY = "autobackup:last";
const KEEP = 7;
const FILE_RE = /^english-work-life-backup-\d{4}-\d{2}-\d{2}\.json$/;

export const backupFileName = (day: string) => `english-work-life-backup-${day}.json`;

export function autoBackupDue(lastDate: string | null, today: string): boolean {
  return lastDate !== today;
}

/** Backup files to delete so only the `keep` newest remain (names sort by date). Other files are ignored. */
export function backupsToPrune(names: string[], keep = KEEP): string[] {
  const ours = names.filter((n) => FILE_RE.test(n)).sort();
  return ours.slice(0, Math.max(0, ours.length - keep));
}

/* Parts of the File System Access API that lib.dom does not declare everywhere. */
type Perm = "granted" | "prompt" | "denied";
interface DirHandle {
  name: string;
  queryPermission(o: { mode: "readwrite" }): Promise<Perm>;
  requestPermission(o: { mode: "readwrite" }): Promise<Perm>;
  getFileHandle(name: string, o?: { create?: boolean }): Promise<{ createWritable(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }> }>;
  removeEntry(name: string): Promise<void>;
  keys(): AsyncIterable<string>;
}

export function autoBackupSupported(): boolean {
  return typeof window !== "undefined" && "showDirectoryPicker" in window;
}

async function getDir(): Promise<DirHandle | null> {
  return ((await db.cache.get(DIR_KEY))?.value as DirHandle | undefined) ?? null;
}

/** Ask for a folder (must run from a click). Throws AbortError if the user cancels. */
export async function pickBackupFolder(): Promise<void> {
  const pick = (window as unknown as { showDirectoryPicker(o: { id: string; mode: "readwrite" }): Promise<DirHandle> }).showDirectoryPicker;
  const dir = await pick.call(window, { id: "ewl-backup", mode: "readwrite" });
  await db.cache.put({ key: DIR_KEY, value: dir, at: Date.now() });
}

/** Re-grant access after a browser restart (must run from a click). */
export async function requestBackupPermission(): Promise<boolean> {
  const dir = await getDir();
  return !!dir && (await dir.requestPermission({ mode: "readwrite" })) === "granted";
}

export async function disableAutoBackup(): Promise<void> {
  await db.cache.bulkDelete([DIR_KEY, LAST_KEY]);
}

export async function autoBackupStatus(): Promise<{ folder: string | null; last: string | null; permission: Perm | null }> {
  const dir = await getDir();
  const last = ((await db.cache.get(LAST_KEY))?.value as string | undefined) ?? null;
  let permission: Perm | null = null;
  if (dir) {
    try {
      permission = await dir.queryPermission({ mode: "readwrite" });
    } catch {
      permission = "denied";
    }
  }
  return { folder: dir?.name ?? null, last, permission };
}

export type AutoBackupResult = "written" | "not-due" | "no-folder" | "need-permission" | "unsupported" | "error";

/** Write today's backup (once a day unless forced) and keep the 7 newest. Never throws. */
export async function runAutoBackup({ force = false }: { force?: boolean } = {}): Promise<AutoBackupResult> {
  try {
    if (!autoBackupSupported()) return "unsupported";
    const dir = await getDir();
    if (!dir) return "no-folder";
    const today = dayKey();
    const last = ((await db.cache.get(LAST_KEY))?.value as string | undefined) ?? null;
    if (!force && !autoBackupDue(last, today)) return "not-due";
    if ((await dir.queryPermission({ mode: "readwrite" })) !== "granted") return "need-permission";

    const file = await dir.getFileHandle(backupFileName(today), { create: true });
    const w = await file.createWritable();
    await w.write(await exportAll());
    await w.close();

    const names: string[] = [];
    for await (const n of dir.keys()) names.push(n);
    for (const n of backupsToPrune(names)) await dir.removeEntry(n).catch(() => undefined);

    await db.cache.put({ key: LAST_KEY, value: today, at: Date.now() });
    return "written";
  } catch {
    return "error";
  }
}
