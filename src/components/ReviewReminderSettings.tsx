"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Copy } from "lucide-react";
import { db } from "@/lib/db";
import { useClientValue } from "@/hooks/useStored";
import { REMINDER_ENABLED_KEY, REMINDER_LAST_KEY } from "@/lib/review-reminder";

type Perm = NotificationPermission | "unsupported";

const FOLDER_KEY = "reminder:folder";

function CommandLine({ label, cmd }: { label: string; cmd: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-1">
      <div className="text-xs text-muted">{label}</div>
      <div className="flex items-start gap-2">
        <code className="block min-w-0 flex-1 break-all rounded-lg border border-line bg-ink px-3 py-2 text-xs">{cmd}</code>
        <button
          className="btn-icon"
          aria-label="Sao chép lệnh"
          title={copied ? "Đã sao chép" : "Sao chép"}
          onClick={() =>
            void navigator.clipboard.writeText(cmd).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            })
          }
        >
          <Copy size={14} className={copied ? "text-good" : ""} />
        </button>
      </div>
    </div>
  );
}

/** Settings block: browser reminder of due words, plus the commands for the Windows reminder that works while the app is closed. */
export default function ReviewReminderSettings() {
  const initialPerm = useClientValue<Perm>(() => (typeof Notification === "undefined" ? "unsupported" : Notification.permission), "default");
  const [perm, setPerm] = useState<Perm | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [folder, setFolder] = useState("");

  useEffect(() => {
    void Promise.all([db.cache.get(REMINDER_ENABLED_KEY), db.cache.get(FOLDER_KEY)]).then(([e, f]) => {
      setEnabled(e?.value === true);
      if (typeof f?.value === "string") setFolder(f.value);
    });
  }, []);

  const permission = perm ?? initialPerm;
  const on = enabled && permission === "granted";

  const turnOn = async () => {
    const p = await Notification.requestPermission();
    setPerm(p);
    if (p !== "granted") return;
    // Clear "already reminded today" so the next app start can remind straight away.
    await db.cache.delete(REMINDER_LAST_KEY);
    await db.cache.put({ key: REMINDER_ENABLED_KEY, value: true, at: Date.now() });
    setEnabled(true);
  };
  const turnOff = async () => {
    await db.cache.put({ key: REMINDER_ENABLED_KEY, value: false, at: Date.now() });
    setEnabled(false);
  };
  const saveFolder = (v: string) => {
    setFolder(v);
    void db.cache.put({ key: FOLDER_KEY, value: v, at: Date.now() });
  };

  const dir = folder.trim().replace(/^"+|"+$/g, "") || "D:\\Thu muc sao luu";
  const install = `powershell -ExecutionPolicy Bypass -File scripts\\install-review-reminder.ps1 -BackupFolder "${dir}" -At 07:30`;
  const test = `powershell -ExecutionPolicy Bypass -File scripts\\review-reminder.ps1 -BackupFolder "${dir}"`;
  const remove = `powershell -ExecutionPolicy Bypass -File scripts\\install-review-reminder.ps1 -Uninstall`;

  return (
    <section className="card space-y-4 p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <Bell size={18} className="text-brand" /> Nhắc ôn từ vựng
      </h2>

      <div className="space-y-2">
        <p className="text-sm text-muted">
          Khi mở app mà có từ đến hạn ôn, trình duyệt hiện một thông báo (tối đa 1 lần mỗi ngày). Chấm đỏ cạnh mục “Từ vựng” luôn cho biết số từ cần ôn.
        </p>
        {permission === "unsupported" ? (
          <p className="text-sm text-warn">Trình duyệt này không hỗ trợ thông báo.</p>
        ) : permission === "denied" ? (
          <p className="text-sm text-warn">
            Thông báo đang bị chặn. Bấm biểu tượng ổ khoá cạnh thanh địa chỉ → Thông báo → Cho phép, rồi tải lại trang.
          </p>
        ) : on ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="chip chip-on">
              <Bell size={13} /> Đã bật
            </span>
            <button className="btn-ghost" onClick={() => void turnOff()}>
              <BellOff size={16} /> Tắt
            </button>
          </div>
        ) : (
          <button className="btn-primary" onClick={() => void turnOn()}>
            <Bell size={16} /> Bật thông báo ôn từ
          </button>
        )}
      </div>

      <div className="space-y-3 border-t border-line pt-4">
        <h3 className="text-sm font-semibold">Nhắc cả khi app đang tắt (Windows)</h3>
        <p className="text-sm text-muted">
          Một tác vụ Windows chạy mỗi sáng, đọc file sao lưu tự động mới nhất và hiện thông báo “Có N từ cần ôn”; bấm vào sẽ mở app ở trang Từ vựng. Cần bật{" "}
          <b className="text-text">Sao lưu tự động</b> ở trên. Nhập đường dẫn đầy đủ của thư mục sao lưu, rồi mở PowerShell trong thư mục app và chạy lệnh cài đặt.
        </p>
        <input
          className="input"
          value={folder}
          onChange={(e) => saveFolder(e.target.value)}
          placeholder="Ví dụ: G:\My Drive\EWL backup"
          aria-label="Đường dẫn thư mục sao lưu"
        />
        <CommandLine label="Cài đặt (nhắc lúc 07:30 mỗi ngày; đổi giờ ở -At)" cmd={install} />
        <CommandLine label="Thử ngay một thông báo" cmd={test} />
        <CommandLine label="Gỡ bỏ" cmd={remove} />
      </div>
    </section>
  );
}
