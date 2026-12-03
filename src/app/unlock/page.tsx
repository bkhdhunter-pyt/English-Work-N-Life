import { Lock } from "lucide-react";
import UnlockForm from "./UnlockForm";

/** Passcode page. `?remote=1`: opened from another device while the laptop has no APP_PASSCODE. */
export default async function UnlockPage({ searchParams }: PageProps<"/unlock">) {
  const { remote } = await searchParams;
  if (remote !== "1") return <UnlockForm />;
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-md space-y-3 p-6">
        <div className="flex items-center gap-2 text-lg font-bold">
          <Lock size={18} className="text-brand" /> English, Work &amp; Life
        </div>
        <p className="text-sm">App trên laptop chỉ mở cho chính laptop vì chưa đặt mã truy cập.</p>
        <p className="text-sm text-muted">
          Để mở từ điện thoại: thêm dòng <code className="text-text">APP_PASSCODE=mã-của-bạn</code> vào file <code className="text-text">.env.local</code>, khởi động lại app, rồi tải lại trang này. Xem <code className="text-text">docs/phone-access.md</code>.
        </p>
      </div>
    </div>
  );
}
