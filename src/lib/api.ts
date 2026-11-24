"use client";

import { useEffect, useState } from "react";

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

/** POST JSON to one of our route handlers; throws ApiError with the server's Vietnamese message. */
export async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new ApiError("Không kết nối được máy chủ. Kiểm tra lại `npm run dev` còn chạy không.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `Lỗi ${res.status}`, res.status, data.code);
  return data as T;
}

export interface ServerStatus {
  gemini: boolean;
  model: string;
  fastModel: string;
}

let statusPromise: Promise<ServerStatus> | null = null;

export function getStatus(): Promise<ServerStatus> {
  statusPromise ??= fetch("/api/status")
    .then((r) => r.json() as Promise<ServerStatus>)
    .catch(() => ({ gemini: false, model: "", fastModel: "" }));
  return statusPromise;
}

/** null while loading. */
export function useGeminiReady(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    void getStatus().then((s) => setOk(s.gemini));
  }, []);
  return ok;
}

export const NO_GEMINI_HINT = "Tính năng AI cần Gemini API key. Xem hướng dẫn ở mục Cài đặt.";
