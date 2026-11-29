// Spike settings for the Cascade engine (STT -> LLM -> TTS)
// Prices are USD from the official pages read on 2026-11-29. Re-check before relying on them.

export type EngineKind = "cascade" | "live";
export const DEFAULT_ENGINE: EngineKind = "cascade";

// The browser waits this long in silence before it decides the learner stopped
export const SILENCE_MS = 1200;
// Speech shorter than this is ignored (coughs, clicks)
export const MIN_SPEECH_MS = 400;

// How long one learner may talk per day (their own time zone). A profile can override it (daily_limit_sec)
export const DAILY_LIMIT_SEC = 15 * 60;
// The browser tells the server it is still in the lesson this often
export const HEARTBEAT_SEC = 30;
// The lesson screen warns when this little time is left
export const WARN_REMAINING_SEC = 120;
// The TTS model every learner gets. Only the owner can pick another one
export const DEFAULT_TTS: TtsKey = "flash";

// Keeps the tutor's reply short (about three spoken sentences)
export const MAX_REPLY_TOKENS = 200;

export const USD_TO_JPY = 150;

// ElevenLabs models to compare. The id is what the API expects.
// creditsPerChar through the API (pricing FAQ, read 2026-11-29): "Eleven v4, v3, and Multilingual v2 ... cost 1 credit,
// while Turbo, Flash, and v3 Conversational models cost 0.5". For v4 Turbo the FAQ does not say, but the ElevenAPI
// plan table of the account shows 20,000 characters for 10,000 free credits, which is 0.5 credit per character
export const TTS_MODELS = {
  flash: { id: "eleven_flash_v2_5", label: "Flash v2.5", creditsPerChar: 0.5 },
  v3c: { id: "eleven_v3_conversational", label: "v3 Conversational", creditsPerChar: 0.5 },
  v4t: { id: "eleven_v4_turbo", label: "v4 Turbo", creditsPerChar: 0.5 },
} as const;
export type TtsKey = keyof typeof TTS_MODELS;

export function isTtsKey(value: unknown): value is TtsKey {
  return typeof value === "string" && value in TTS_MODELS;
}

export const PRICES = {
  sttPerMin: 0.0045, // gpt-transcribe
  // gpt-5.4-mini, per 1M tokens. OpenAI pricing page header "Model | Input | Output | Cached input", read 2026-11-29
  llmInPerM: 0.75,
  llmOutPerM: 4.5,
  llmCachedInPerM: 0.075,
  livePerMin: 0.05, // gpt-live-1.1 active
} as const;

// ElevenLabs takes credits from the plan, not dollars per character (credits per character: see TTS_MODELS).
// Price of one credit on the ElevenAPI Creator plan: $22 for 550,000 Flash characters = 275,000 credits
// (plan table in the account, screenshot of 2026-11-29). That is $0.04 per 1,000 characters of Flash, v3 Conversational
// and v4 Turbo, the same on every plan. The 121,000 credits seen on the ElevenCreative tab are another product
export const CREDIT_USD = 22 / 275_000;
