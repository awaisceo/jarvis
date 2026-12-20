import { transcribeJarvisAudio } from "../src/server/jarvisApi.js";

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const { audioBase64, mimeType } = body;
    if (!audioBase64 || typeof audioBase64 !== "string") {
      return res.status(400).json({ error: "Missing audio payload." });
    }
    const text = await transcribeJarvisAudio({
      audioBase64,
      mimeType: typeof mimeType === "string" ? mimeType : "audio/webm",
    });
    return res.status(200).json({ text });
  } catch (error: any) {
    const status = typeof error?.statusCode === "number" ? error.statusCode : 500;
    console.error("[Vercel /api/jarvis-transcribe] error:", error);
    return res
      .status(status)
      .json({ error: error?.message || "Failed to transcribe speech." });
  }
}
