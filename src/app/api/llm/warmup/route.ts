import { warmUpLocal } from "@/lib/llm";

/** Loads the local model in the background so the first real answer is fast. */
export async function POST() {
  const status = await warmUpLocal();
  return Response.json({ ok: status.up });
}
