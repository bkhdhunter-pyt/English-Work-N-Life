"use client";

import { useEffect, useState } from "react";
import { FolderSync, Loader2 } from "lucide-react";
import { useClientValue } from "@/hooks/useStored";
import {
  autoBackupStatus,
  autoBackupSupported,
  disableAutoBackup,
  pickBackupFolder,
  requestBackupPermission,
  runAutoBackup,
  type AutoBackupResult,
} from "@/lib/autobackup";

type Status = Awaited<ReturnType<typeof autoBackupStatus>>;

const RESULT_VI: Record<AutoBackupResult, string> = {
  written: "Đã ghi file sao lưu hôm nay.",
  "not-due": "Hôm nay đã sao lưu rồi.",
  "no-folder": "Chưa chọn thư mục.",
  "need-permission": "Trình duyệt cần bạn cấp lại quyền ghi vào thư mục.",
  unsupported: "Trình duyệt này không hỗ trợ.",
  error: "Không ghi được file (thư mục bị xoá, đổi tên hoặc đầy?). Hãy chọn lại thư mục.",
};

const viDay = (d: string) => d.split("-").reverse().join("/");

/** Settings block for the daily folder backup (Chrome/Edge on a computer). */
export default function AutoBackupSettings() {
  const supported = useClientValue(autoBackupSupported, false);
  const [status, setStatus] = useState<Status | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (supported) void autoBackupStatus().then(setStatus);
  }, [supported, version]);

  const act = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    try {
      setNote(await fn());
    } catch (e) {
      if ((e as DOMException)?.name !== "AbortError") setNote(`Lỗi: ${(e as Error).message}`);
    } finally {
      setBusy(false);
      setVersion((v) => v + 1);
    }
  };

  return (
    <section className="card space-y-3 p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <FolderSync size={18} className="text-brand" /> Sao lưu tự động
      </h2>
      {!supported ? (
        <p className="text-sm text-muted">Chỉ có trên Chrome/Edge máy tính. Trên điện thoại hãy dùng “Khôi phục từ file” ở mục Dữ liệu.</p>
      ) : (
        <>
          <p className="text-sm text-muted">
            Mỗi ngày, lần đầu mở app sẽ ghi một file sao lưu vào thư mục bạn chọn và giữ 7 file mới nhất. Mẹo: chọn một thư mục trong <b className="text-text">Google Drive</b> (Google
            Drive for desktop) để bản sao lưu tự lên Drive, điện thoại khôi phục được ngay.
          </p>
          {status?.folder ? (
            <p className="text-sm">
              Thư mục: <b>{status.folder}</b> · Lần gần nhất: {status.last ? viDay(status.last) : "chưa có"}
              {status.permission !== "granted" && <span className="text-warn"> · cần cấp lại quyền</span>}
            </p>
          ) : (
            <p className="text-sm text-muted">Đang tắt.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost" disabled={busy} onClick={() => act(async () => (await pickBackupFolder(), RESULT_VI[await runAutoBackup({ force: true })]))}>
              {busy && <Loader2 size={14} className="animate-spin" />} {status?.folder ? "Đổi thư mục" : "Chọn thư mục"}
            </button>
            {status?.folder && status.permission !== "granted" && (
              <button className="btn-primary" disabled={busy} onClick={() => act(async () => ((await requestBackupPermission()) ? RESULT_VI[await runAutoBackup()] : RESULT_VI["need-permission"]))}>
                Cấp lại quyền
              </button>
            )}
            {status?.folder && status.permission === "granted" && (
              <button className="btn-ghost" disabled={busy} onClick={() => act(async () => RESULT_VI[await runAutoBackup({ force: true })])}>
                Sao lưu ngay
              </button>
            )}
            {status?.folder && (
              <button className="btn-ghost ml-auto" disabled={busy} onClick={() => act(async () => (await disableAutoBackup(), "Đã tắt sao lưu tự động (các file cũ vẫn giữ nguyên)."))}>
                Tắt
              </button>
            )}
          </div>
          {note && <p className="text-sm text-brand">{note}</p>}
        </>
      )}
    </section>
  );
}
