import { describe, expect, it } from "vitest";
import { autoBackupDue, backupFileName, backupsToPrune } from "@/lib/autobackup";

describe("auto backup rules", () => {
  it("is due once per day", () => {
    expect(autoBackupDue(null, "2026-12-02")).toBe(true);
    expect(autoBackupDue("2026-12-02", "2026-12-02")).toBe(false);
    expect(autoBackupDue("2026-12-01", "2026-12-02")).toBe(true);
  });

  it("names files by day", () => {
    expect(backupFileName("2026-12-02")).toBe("english-work-life-backup-2026-12-02.json");
  });

  it("prunes all but the 7 newest backup files and ignores other files", () => {
    const names = Array.from({ length: 9 }, (_, i) => backupFileName(`2026-11-${String(20 + i).padStart(2, "0")}`));
    expect(backupsToPrune([...names, "notes.txt", "english-work-life-backup-old.json"]).sort()).toEqual(names.slice(0, 2));
    expect(backupsToPrune(names.slice(0, 3))).toEqual([]);
  });
});
