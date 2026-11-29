const BASE_URL = "https://api.elevenlabs.io";
const OUTPUT_FORMAT = "mp3_44100_128";

let cachedVoiceId: string | null = null;

function getApiKey(): string {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY is not set");
  return key;
}

// The error body is JSON with a "detail" property (official errors page). Never include the key
async function toError(label: string, res: Response): Promise<Error> {
  const body = await res.json().catch(() => null);
  const detail = body?.detail;
  const code = typeof detail === "string" ? detail : (detail?.code ?? "");
  return new Error(`ElevenLabs ${label} failed: ${res.status} ${code}`.trim());
}

// ELEVENLABS_VOICE_ID wins. Otherwise use the first premade voice of the account
export async function resolveVoiceId(signal?: AbortSignal): Promise<string> {
  const fromEnv = process.env.ELEVENLABS_VOICE_ID;
  if (fromEnv) return fromEnv;
  if (cachedVoiceId) return cachedVoiceId;

  const res = await fetch(`${BASE_URL}/v2/voices?category=premade&page_size=20`, {
    headers: { "xi-api-key": getApiKey() },
    signal,
  });
  if (!res.ok) throw await toError("voices", res);
  const data = await res.json();
  const voice = data?.voices?.[0];
  if (typeof voice?.voice_id !== "string") {
    throw new Error("No premade voice found. Set ELEVENLABS_VOICE_ID");
  }
  cachedVoiceId = voice.voice_id;
  console.log("tts voice:", voice.name, voice.voice_id);
  return voice.voice_id;
}

// One sentence in, MP3 bytes out
export async function synthesize(
  text: string,
  modelId: string,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const voiceId = await resolveVoiceId(signal);
  const res = await fetch(
    `${BASE_URL}/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${OUTPUT_FORMAT}`,
    {
      method: "POST",
      headers: { "xi-api-key": getApiKey(), "Content-Type": "application/json" },
      body: JSON.stringify({ text, model_id: modelId }),
      signal,
    },
  );
  if (!res.ok) throw await toError("tts", res);
  return res.arrayBuffer();
}
