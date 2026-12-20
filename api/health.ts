import { getGeminiApiKey } from "../src/server/jarvisApi.js";

export default function handler(_req: any, res: any) {
  res.status(200).json({
    status: "ok",
    hasKey: Boolean(getGeminiApiKey()),
    supportsLiveWs: false,
    runtime: "vercel",
  });
}
