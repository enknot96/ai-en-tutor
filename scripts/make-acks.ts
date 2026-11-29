// Makes the short reactions (Mm-hm, I see, ...) once, with the same voice and model as the lesson.
// Run: node --env-file=.env.local scripts/make-acks.ts
// The files go to public/ack/ and are committed (the deploy copies public/).
import { mkdir, writeFile } from "node:fs/promises";

const BASE_URL = "https://api.elevenlabs.io";
const MODEL_ID = process.env.ACK_MODEL_ID ?? "eleven_flash_v2_5";
const PHRASES = ["Mm-hm.", "I see.", "Right."];

const key = process.env.ELEVENLABS_API_KEY;
if (!key) {
  console.error("ELEVENLABS_API_KEY is not set");
  process.exit(1);
}

async function voiceId(): Promise<string> {
  if (process.env.ELEVENLABS_VOICE_ID) return process.env.ELEVENLABS_VOICE_ID;
  const res = await fetch(`${BASE_URL}/v2/voices?category=premade&page_size=20`, {
    headers: { "xi-api-key": key! },
  });
  if (!res.ok) throw new Error(`voices failed: ${res.status}`);
  const data = await res.json();
  console.log("voice:", data.voices?.[0]?.name, data.voices?.[0]?.voice_id);
  return data.voices[0].voice_id;
}

const voice = await voiceId();
await mkdir("public/ack", { recursive: true });

for (const [i, text] of PHRASES.entries()) {
  const res = await fetch(
    `${BASE_URL}/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ text, model_id: MODEL_ID }),
    },
  );
  if (!res.ok) throw new Error(`tts failed for "${text}": ${res.status}`);
  await writeFile(`public/ack/${i + 1}.mp3`, Buffer.from(await res.arrayBuffer()));
  console.log("wrote", `public/ack/${i + 1}.mp3`, text);
}
