import { MODELS } from "@/lib/ai/models";
import { getUser } from "@/lib/auth/get-user";
import {
  CREDIT_USD,
  DEFAULT_TTS,
  isTtsKey,
  MAX_REPLY_TOKENS,
  PRICES,
  TTS_MODELS,
  type TtsKey,
} from "@/lib/config";
import { getInstructions } from "@/lib/lesson/cascade-cache";
import {
  appendTranscript,
  getActiveLesson,
  getUsage,
  recordUsage,
  type UsageEventInput,
} from "@/lib/lesson/usage";
import { japaneseRatio, SOS_RATIO } from "@/lib/voice/language";
import { createSentenceSplitter } from "@/lib/voice/sentence-splitter";
import { synthesize } from "@/lib/voice/tts-elevenlabs";
import type { TranscriptItem } from "@/db/schema";
import { openai } from "@ai-sdk/openai";
import { streamText, transcribe } from "ai";

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const MAX_HISTORY = 60;
const MAX_TEXT_LENGTH = 2000;

// The tutor speaks first. There is no learner audio in the first turn of a lesson
const GREETING_PROMPT =
  "Start the lesson now with the warm-up: one short greeting and one light small-talk question.";

type HistoryItem = { role: "user" | "assistant"; text: string };
type Meta = {
  lessonId: string;
  history: HistoryItem[];
};

function parseMeta(raw: unknown): Meta | null {
  if (typeof raw !== "string") return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  const m = value as Record<string, unknown> | null;
  if (!m || typeof m.lessonId !== "string" || m.lessonId.length === 0 || m.lessonId.length > 64) {
    return null;
  }
  const history = m.history;
  if (!Array.isArray(history) || history.length > MAX_HISTORY) return null;
  const validHistory = history.every(
    (h) =>
      (h?.role === "user" || h?.role === "assistant") &&
      typeof h.text === "string" &&
      h.text.length <= MAX_TEXT_LENGTH,
  );
  if (!validHistory) return null;

  return { lessonId: m.lessonId, history: history as HistoryItem[] };
}

// Saving must never stop a reply, so a failure is only logged (the message, not the text)
async function saveTranscript(lessonId: string, items: TranscriptItem[]) {
  if (items.length === 0) return;
  try {
    await appendTranscript(lessonId, items);
  } catch (e) {
    console.error("transcript save failed:", e instanceof Error ? e.message : "unknown");
  }
}

async function saveUsage(userId: string, lessonId: string, events: UsageEventInput[]) {
  try {
    await recordUsage(userId, lessonId, events);
  } catch (e) {
    console.error("usage save failed:", e instanceof Error ? e.message : "unknown");
  }
}

export async function POST(request: Request) {
  const t0 = performance.now();

  const user = await getUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!process.env.OPENAI_API_KEY || !process.env.ELEVENLABS_API_KEY) {
    console.error("OPENAI_API_KEY or ELEVENLABS_API_KEY is not set");
    return Response.json({ error: "API key is not set" }, { status: 500 });
  }

  const form = await request.formData().catch(() => null);
  const meta = parseMeta(form?.get("meta"));
  if (!form || !meta) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const audio = form.get("audio");
  const hasAudio = audio instanceof File && audio.size > 0;
  if (hasAudio && audio.size > MAX_AUDIO_BYTES) {
    return Response.json({ error: "Audio too large" }, { status: 413 });
  }

  // Only the learner's own active lesson. A lesson of someone else looks the same as no lesson
  let lesson: Awaited<ReturnType<typeof getActiveLesson>>;
  let usage: Awaited<ReturnType<typeof getUsage>>;
  try {
    lesson = await getActiveLesson(user.id, meta.lessonId);
    if (!lesson) return Response.json({ error: "Not found" }, { status: 404 });
    usage = await getUsage(user.id);
  } catch (e) {
    // When the time cannot be checked the turn is refused, so the cost cannot run away
    console.error("usage check failed:", e instanceof Error ? e.message : "unknown");
    return Response.json({ error: "Usage check failed" }, { status: 503 });
  }
  // The turn in progress is allowed to finish, so this checks only before the work starts
  if (usage.remainingSec <= 0) {
    return Response.json({ error: "limit", ...usage }, { status: 429 });
  }

  // The instructions have the article text, so they live in memory and are lost on a restart
  const instructions = getInstructions(lesson.id);
  if (!instructions) {
    return Response.json({ error: "Lesson expired" }, { status: 410 });
  }

  // The model comes from the database, never from the browser
  const ttsKey: TtsKey = isTtsKey(lesson.ttsModel) ? lesson.ttsModel : DEFAULT_TTS;
  const lessonId = lesson.id;

  const modelId = TTS_MODELS[ttsKey].id;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // The client may have gone away (barge-in), so a failed enqueue is not an error
      const send = (event: object) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          // stream already closed
        }
      };

      try {
        // 1. Speech to text
        let userText: string | null = null;
        let sttMs = 0;
        let sttSec = 0;
        let isSos = false;
        if (hasAudio) {
          const bytes = new Uint8Array(await audio.arrayBuffer());
          // 16 kHz, 16-bit, mono WAV: 32,000 bytes per second after a 44-byte header
          sttSec = Math.max(0, (bytes.length - 44) / 32000);
          const tStt = performance.now();
          const result = await transcribe({
            model: openai.transcription(MODELS.transcribe),
            audio: bytes,
            providerOptions: { openai: { languages: ["en", "ja"] } },
            abortSignal: request.signal,
          });
          sttMs = performance.now() - tStt;
          userText = result.text.trim();
          if (userText.length === 0) {
            // Nothing is saved to the transcript, but the transcription was paid for
            await saveUsage(user.id, lessonId, [
              { kind: "stt_sec", amount: sttSec, costUsd: (sttSec / 60) * PRICES.sttPerMin },
            ]);
            send({ type: "empty", stt_ms: Math.round(sttMs) });
            return;
          }
          isSos = japaneseRatio(userText) >= SOS_RATIO;
          send({ type: "transcript", text: userText, is_sos: isSos, stt_ms: Math.round(sttMs) });
        }

        // 2. The tutor's reply, cut into sentences as it streams. Each sentence goes to TTS at once
        const userContent =
          userText === null ? GREETING_PROMPT : isSos ? `[JA] ${userText}` : userText;
        const tLlm = performance.now();
        const result = streamText({
          model: openai(MODELS.chat),
          system: instructions,
          messages: [
            ...meta.history.map((h) => ({ role: h.role, content: h.text })),
            { role: "user" as const, content: userContent },
          ],
          maxOutputTokens: MAX_REPLY_TOKENS,
          abortSignal: request.signal,
        });

        const splitter = createSentenceSplitter();
        let seq = 0;
        let ttsChars = 0;
        let ttsFirstMs: number | null = null;
        let firstAudioMs: number | null = null;
        let chain: Promise<void> = Promise.resolve();

        // TTS runs one sentence at a time so the audio events stay in order
        const speak = (sentence: string) => {
          const n = seq++;
          const queuedAt = performance.now();
          chain = chain.then(async () => {
            const tTts = performance.now();
            const mp3 = await synthesize(sentence, modelId, request.signal);
            ttsChars += sentence.length;
            if (n === 0) {
              ttsFirstMs = performance.now() - queuedAt;
              firstAudioMs = performance.now() - t0;
            }
            send({
              type: "audio",
              seq: n,
              text: sentence,
              data: Buffer.from(mp3).toString("base64"),
              tts_ms: Math.round(performance.now() - tTts),
            });
          });
          // Mark as handled now. The failure is thrown again at "await chain" below
          chain.catch(() => {});
        };

        let reply = "";
        let llmFirstMs: number | null = null;
        for await (const delta of result.textStream) {
          if (llmFirstMs === null) llmFirstMs = performance.now() - tLlm;
          reply += delta;
          for (const sentence of splitter.push(delta)) speak(sentence);
        }
        const rest = splitter.flush();
        if (rest) speak(rest);
        const llmMs = performance.now() - tLlm;
        await chain;

        // 3. Numbers for the comparison table
        const usage = await result.totalUsage;
        const inputTokens = usage.inputTokens ?? 0;
        const outputTokens = usage.outputTokens ?? 0;
        // Input that OpenAI served from its prompt cache costs a tenth (inputTokens includes it)
        const cachedTokens = usage.inputTokenDetails?.cacheReadTokens ?? 0;
        const ttsCredits = ttsChars * TTS_MODELS[ttsKey].creditsPerChar;
        const uncachedTokens = Math.max(0, inputTokens - cachedTokens);
        const llmInCost = (uncachedTokens / 1_000_000) * PRICES.llmInPerM;
        const llmCachedCost = (cachedTokens / 1_000_000) * PRICES.llmCachedInPerM;
        const llmOutCost = (outputTokens / 1_000_000) * PRICES.llmOutPerM;
        const cost = {
          stt: (sttSec / 60) * PRICES.sttPerMin,
          llm: llmInCost + llmCachedCost + llmOutCost,
          tts: ttsCredits * CREDIT_USD,
        };
        const metrics = {
          stt_ms: Math.round(sttMs),
          stt_sec: Number(sttSec.toFixed(1)),
          llm_first_token_ms: llmFirstMs === null ? null : Math.round(llmFirstMs),
          llm_total_ms: Math.round(llmMs),
          tts_first_ms: ttsFirstMs === null ? null : Math.round(ttsFirstMs),
          first_audio_ms: firstAudioMs === null ? null : Math.round(firstAudioMs),
          server_total_ms: Math.round(performance.now() - t0),
          tts_chars: ttsChars,
          tts_credits: ttsCredits,
          input_tokens: inputTokens,
          cached_tokens: cachedTokens,
          output_tokens: outputTokens,
          cost_usd: { ...cost, total: cost.stt + cost.llm + cost.tts },
        };
        console.log(JSON.stringify({ kind: "turn", tts: ttsKey, ...metrics }));

        // 4. Save the conversation and what the turn cost. A failure here must not stop the reply
        const at = new Date().toISOString();
        const items: TranscriptItem[] = [];
        if (userText !== null) items.push({ role: "user", text: userText, isSos, at });
        if (reply.trim()) items.push({ role: "assistant", text: reply.trim(), at });
        await saveTranscript(lessonId, items);
        await saveUsage(user.id, lessonId, [
          { kind: "stt_sec", amount: sttSec, costUsd: cost.stt },
          { kind: "tts_chars", amount: ttsChars, costUsd: cost.tts },
          { kind: "llm_in", amount: uncachedTokens, costUsd: llmInCost },
          { kind: "llm_cached", amount: cachedTokens, costUsd: llmCachedCost },
          { kind: "llm_out", amount: outputTokens, costUsd: llmOutCost },
        ]);

        send({ type: "done", reply: reply.trim(), metrics });
      } catch (e) {
        if (!request.signal.aborted) {
          const message = e instanceof Error ? e.message : "unknown";
          console.error("turn failed:", message);
          send({ type: "error", message });
        }
      } finally {
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      // Tells Nginx not to hold the stream back
      "X-Accel-Buffering": "no",
    },
  });
}
