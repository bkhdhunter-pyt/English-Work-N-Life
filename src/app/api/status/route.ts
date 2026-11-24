import { connection } from "next/server";
import { hasGemini, modelName } from "@/lib/gemini";

export async function GET() {
  await connection();
  return Response.json({ gemini: hasGemini(), model: modelName("main"), fastModel: modelName("fast") });
}
