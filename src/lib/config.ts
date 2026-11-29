// Spike settings for the Cascade engine (STT -> LLM -> TTS)
// Prices are USD from the official pages read on 2026-11-29. Re-check before relying on them.

export type EngineKind = "cascade" | "live";
export const DEFAULT_ENGINE: EngineKind = "cascade";

// The browser waits this long in silence before it decides the learner stopped
export const SILENCE_MS = 1200;
// Speech shorter than this is ignored (coughs, clicks)
export const MIN_SPEECH_MS = 400;

// Keeps the tutor's reply short (about three spoken sentences)
export const MAX_REPLY_TOKENS = 200;

export const USD_TO_JPY = 150;

// ElevenLabs models to compare. The id is what the API expects.
// creditsPerChar through the API (pricing FAQ, read 2026-11-29): "Eleven v4, v3, and Multilingual v2 ... cost 1 credit,
// while Turbo, Flash, and v3 Conversational models cost 0.5". For v4 Turbo the FAQ does not say, so 1 is assumed
export const TTS_MODELS = {
  flash: { id: "eleven_flash_v2_5", label: "Flash v2.5", creditsPerChar: 0.5 },
  v3c: { id: "eleven_v3_conversational", label: "v3 Conversational", creditsPerChar: 0.5 },
  v4t: { id: "eleven_v4_turbo", label: "v4 Turbo", creditsPerChar: 1 },
} as const;
export type TtsKey = keyof typeof TTS_MODELS;

export function isTtsKey(value: unknown): value is TtsKey {
  return typeof value === "string" && value in TTS_MODELS;
}

export const PRICES = {
  sttPerMin: 0.0045, // gpt-transcribe
  llmInPerM: 0.75, // gpt-5.4-mini input per 1M tokens (column order is an assumption)
  llmOutPerM: 4.5, // gpt-5.4-mini output per 1M tokens
  livePerMin: 0.05, // gpt-live-1.1 active
} as const;

// ElevenLabs takes credits from the plan, not dollars per character (credits per character: see TTS_MODELS).
// Price of one credit on the Creator plan of the account page ($22 for 121,000 credits, screenshot of 2026-11-29).
// This is about 2.3 times the API list price: the ElevenAPI pricing page shows Creator as 550,000 characters
// of Flash for $22 ($0.04 per 1,000 characters). The two pages do not agree, so check the real usage in the dashboard
export const CREDIT_USD = 22 / 121_000;
