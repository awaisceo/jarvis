import { GoogleGenAI } from "@google/genai";

export const JARVIS_INTERACTION_TOOLS = [
  {
    type: "function" as const,
    name: "remember_fact",
    description:
      "Save a new fact, service rule, FAQ, or client note permanently into Jarvis's brain database so Jarvis remembers it in future conversations.",
    parameters: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Short descriptive title (max 160 chars).",
        },
        category: {
          type: "string",
          enum: ["Identity", "Services", "Fees", "Contact", "Clients", "Custom"],
          description: "Category for the memory record.",
        },
        content: {
          type: "string",
          description: "Full detail of the fact or instruction to remember.",
        },
      },
      required: ["title", "category", "content"],
    },
  },
  {
    type: "function" as const,
    name: "update_owner_info",
    description:
      "Update core owner or office profile fields in Jarvis's brain database (e.g. minimumFeePkr, officeHours, contactPhone, contactEmail, servicesSummary, greetingMessage, feePolicy).",
    parameters: {
      type: "object",
      properties: {
        field: {
          type: "string",
          enum: [
            "assistantName",
            "ownerName",
            "companyName",
            "greetingMessage",
            "creatorStory",
            "servicesSummary",
            "minimumFeePkr",
            "feePolicy",
            "contactEmail",
            "contactPhone",
            "officeHours",
            "languageStyle",
          ],
          description: "Profile field name to update.",
        },
        value: {
          type: "string",
          description:
            "New value for the field (for minimumFeePkr pass numeric string like '700').",
        },
      },
      required: ["field", "value"],
    },
  },
  {
    type: "function" as const,
    name: "forget_fact",
    description:
      "Delete a previously remembered fact or note from Jarvis's database by its title or keyword.",
    parameters: {
      type: "object",
      properties: {
        titleQuery: {
          type: "string",
          description: "Title or keyword of the memory record to remove.",
        },
      },
      required: ["titleQuery"],
    },
  },
];

export function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim();
}

export function missingApiKeyMessage(): string {
  return "GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in your hosting Environment Variables (e.g. Vercel Project Settings > Environment Variables) or Settings > Secrets, then redeploy.";
}

let cachedAiKey = "";
let cachedAi: GoogleGenAI | null = null;
let cachedAudioAiKey = "";
let cachedAudioAi: GoogleGenAI | null = null;

function getSharedAi(apiKey: string): GoogleGenAI {
  if (!cachedAi || cachedAiKey !== apiKey) {
    cachedAiKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedAi;
}

function getAudioAi(apiKey: string): GoogleGenAI {
  if (!cachedAudioAi || cachedAudioAiKey !== apiKey) {
    cachedAudioAiKey = apiKey;
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedAudioAi;
}

export async function runJarvisChat(params: {
  systemInstruction?: unknown;
  input: any;
}) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    const err = new Error(missingApiKeyMessage());
    (err as any).statusCode = 503;
    throw err;
  }

  const ai = getSharedAi(apiKey);
  const interaction = await ai.interactions.create({
    model: "gemini-3.5-flash-lite",
    input: params.input,
    system_instruction:
      typeof params.systemInstruction === "string" &&
      params.systemInstruction.trim()
        ? params.systemInstruction
        : "You are Jarvis, Awais Yousaf Sahib's AI assistant.",
    tools: JARVIS_INTERACTION_TOOLS,
    generation_config: { thinking_level: "minimal" },
    store: false,
  });

  const functionCalls = (interaction.steps ?? []).filter(
    (step: any) => step?.type === "function_call",
  );

  return {
    id: interaction.id,
    outputText: interaction.output_text || "",
    steps: interaction.steps || [],
    functionCalls,
  };
}

export async function transcribeJarvisAudio(params: {
  audioBase64: string;
  mimeType: string;
}): Promise<string> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    const err = new Error(missingApiKeyMessage());
    (err as any).statusCode = 503;
    throw err;
  }

  const audioAi = getAudioAi(apiKey);
  const cleanMime = params.mimeType.split(";")[0].trim() || "audio/webm";
  const interaction = await audioAi.interactions.create({
    model: "gemini-3.5-transcribe",
    input: [
      {
        type: "audio",
        data: params.audioBase64,
        mime_type: cleanMime,
      },
      {
        type: "text",
        text: "Transcribe what the speaker says accurately (Roman Urdu, Urdu, Hindi, or English). Return only the spoken text.",
      },
    ],
    store: false,
  });

  return (interaction.output_text || "").trim();
}

export async function synthesizeJarvisSpeech(params: {
  text: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    const err = new Error(missingApiKeyMessage());
    (err as any).statusCode = 503;
    throw err;
  }

  const audioAi = getAudioAi(apiKey);
  const trimmed = params.text.trim().slice(0, 1200);
  const interaction = await audioAi.interactions.create({
    model: "gemini-3.8-flash-lite-tts",
    input: [
      {
        type: "text",
        text: trimmed,
        annotations: [
          {
            type: "speech_metadata",
            style: "Clear, polite, helpful AI assistant speaking Urdu and English naturally",
          },
        ],
      },
    ],
    response_format: { type: "audio" },
    generation_config: {
      speech_config: [{ voice: "Puck" }],
    },
    store: false,
  });

  return {
    audioBase64: interaction.output_audio?.data || "",
    mimeType: interaction.output_audio?.mime_type || "audio/wav",
  };
}
