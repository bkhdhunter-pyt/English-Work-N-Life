import { connection } from "next/server";
import { fetchVoices, ttsDown } from "@/lib/tts-server";

export async function GET() {
  await connection();
  try {
    return Response.json({ voices: await fetchVoices(3_000) });
  } catch {
    return ttsDown();
  }
}
