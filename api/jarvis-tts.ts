import { synthesizeJarvisSpeech } from "../src/server/jarvisApi.js";

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const { text } = body;
    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "Missing text for speech synthesis." });
    }
    const audio = await synthesizeJarvisSpeech({ text });
    return res.status(200).json(audio);
  } catch (error: any) {
    const status = typeof error?.statusCode === "number" ? error.statusCode : 500;
    console.error("[Vercel /api/jarvis-tts] error:", error);
    return res
      .status(status)
      .json({ error: error?.message || "Failed to synthesize speech." });
  }
}
