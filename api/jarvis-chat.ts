import { runJarvisChat } from "../src/server/jarvisApi.js";

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const { systemInstruction, input } = body;
    if (!input) {
      return res.status(400).json({ error: "Missing chat input." });
    }
    const result = await runJarvisChat({ systemInstruction, input });
    return res.status(200).json(result);
  } catch (error: any) {
    const status = typeof error?.statusCode === "number" ? error.statusCode : 500;
    console.error("[Vercel /api/jarvis-chat] error:", error);
    return res
      .status(status)
      .json({ error: error?.message || "Failed to contact Jarvis." });
  }
}
