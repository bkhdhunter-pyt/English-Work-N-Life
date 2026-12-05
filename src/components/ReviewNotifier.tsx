"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { db } from "@/lib/db";
import { dayKey } from "@/lib/stats";
import { nowMs, REMINDER_ENABLED_KEY, REMINDER_LAST_KEY, shouldNotify } from "@/lib/review-reminder";

async function remindIfDue(open: (href: string) => void): Promise<void> {
  if (typeof Notification === "undefined") return;
  const [enabled, last] = await Promise.all([db.cache.get(REMINDER_ENABLED_KEY), db.cache.get(REMINDER_LAST_KEY)]);
  const now = nowMs();
  const dueCards = await db.vocab.where("due").belowOrEqual(now).sortBy("due");
  const today = dayKey();
  if (
    !shouldNotify({
      enabled: enabled?.value === true,
      permission: Notification.permission,
      due: dueCards.length,
      lastDate: typeof last?.value === "string" ? last.value : null,
      today,
    })
  )
    return;
  const n = new Notification(`Có ${dueCards.length} từ cần ôn`, {
    body: dueCards
      .slice(0, 3)
      .map((c) => c.text)
      .join(", "),
    icon: "/icons/icon-192.png",
    tag: "ewl-review",
  });
  n.onclick = () => {
    window.focus();
    open("/vocab");
    n.close();
  };
  await db.cache.put({ key: REMINDER_LAST_KEY, value: today, at: now });
}

/** Browser reminder of due words, once a day, a few seconds after the app opens (if turned on in Settings). Renders nothing. */
export default function ReviewNotifier() {
  const router = useRouter();
  useEffect(() => {
    const t = window.setTimeout(() => void remindIfDue((href) => router.push(href)).catch(() => {}), 5000);
    return () => window.clearTimeout(t);
  }, [router]);
  return null;
}
