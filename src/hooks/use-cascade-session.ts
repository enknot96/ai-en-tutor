import { HEARTBEAT_SEC, MIN_SPEECH_MS, SILENCE_MS, USD_TO_JPY, type TtsKey } from "@/lib/config";
import { type TutorState } from "@/lib/lesson/tutor-state";
import { AudioQueue } from "@/lib/voice/audio-queue";
import { encodeWav } from "@/lib/voice/wav";
import type { MicVAD } from "@ricky0123/vad-web";
import { useEffect, useRef, useState } from "react";

// "translation" is the Japanese text under the tutor's lines (shown on screen only, never spoken)
export type Caption = { role: "user" | "assistant" | "translation"; text: string; sos?: boolean };

// What the learner should know: talk now, the tutor hears me, the tutor is working, the tutor speaks
export type Phase = "your-turn" | "hearing" | "thinking" | "speaking";

type HistoryItem = { role: "user" | "assistant"; text: string };
type Options = { ttsKey: TtsKey; useAck: boolean };
// Why the hook ended the lesson by itself: the daily time is used up, or the server no longer has the lesson
export type EndReason = "limit" | "lost";

const LIMIT_TEXT = "Today's time is used up";
const JSON_HEADERS = { "Content-Type": "application/json" };

// One request to /api/lesson/turn
type Turn = {
  userText: string | null;
  spoken: string[]; // sentences whose sound has started
  fullReply: string;
  replyStarted: boolean;
  serverDone: boolean;
  committed: boolean;
  // The server numbers and the first sound arrive in either order, so each waits for the other
  firstSound: { afterSilence: number | null; sinceRequest: number } | null;
  doneMetrics: Record<string, unknown> | null;
};

// Pre-recorded short reactions (made by scripts/make-acks.ts)
const ACK_FILES = ["/ack/1.mp3", "/ack/2.mp3", "/ack/3.mp3"];

function concat(parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function base64ToBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

const sec = (ms: number | null | undefined) => (ms == null ? "-" : (ms / 1000).toFixed(1));

// Same shape as useLiveSession, so the lesson screen does not care which engine runs
export function useCascadeSession() {
  const audioRef = useRef<HTMLAudioElement>(null); // unused here, kept for the same shape

  const ctxRef = useRef<AudioContext | null>(null);
  const queueRef = useRef<AudioQueue | null>(null);
  const vadRef = useRef<MicVAD | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const historyRef = useRef<HistoryItem[]>([]);
  // The id comes from /api/lesson/start. The article and the questions stay on the server
  const lessonRef = useRef<{ id: string; options: Options } | null>(null);
  const onEndedRef = useRef<((reason: EndReason) => void) | null>(null);
  // Time left in today's limit. The deadline is a clock time, so a throttled timer does not drift
  const deadlineRef = useRef(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Learner audio of the current turn. Kept until the turn is committed, so a pause in the
  // middle of a thought is sent together with what comes after it
  const segmentsRef = useRef<Float32Array[]>([]);
  const activeRef = useRef<Turn | null>(null);
  const ackRef = useRef<ArrayBuffer[]>([]);
  const silenceAtRef = useRef<number | null>(null);
  const turnCountRef = useRef(0);
  const totalRef = useRef({
    usd: 0,
    chars: 0,
    credits: 0,
    tokensIn: 0,
    tokensCached: 0,
    tokensOut: 0,
    sttSec: 0,
  });
  const startedAtRef = useRef(0);

  const [status, setStatus] = useState("idle");
  const [lastEvent, setLastEvent] = useState("-");
  const [events, setEvents] = useState<string[]>([]);
  const [errorText, setErrorText] = useState("");
  const [tutorState, setTutorState] = useState<TutorState>("connecting");
  const [muted, setMuted] = useState(false);
  const [phase, setPhase] = useState<Phase>("thinking");
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [translating, setTranslating] = useState(false);
  const [metricsLines, setMetricsLines] = useState<string[]>([]);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  // Stops the timers when the page goes away
  useEffect(() => {
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
      if (pingRef.current) clearInterval(pingRef.current);
    };
  }, []);

  function clearTimers() {
    if (tickRef.current) clearInterval(tickRef.current);
    if (pingRef.current) clearInterval(pingRef.current);
    tickRef.current = null;
    pingRef.current = null;
  }

  // The server's number replaces the local countdown
  function syncRemaining(sec: number) {
    deadlineRef.current = Date.now() + sec * 1000;
    setRemainingSec(sec);
  }

  // The hook ends the lesson itself: stops everything and tells the screen to leave the lesson
  function endBy(reason: EndReason, message: string) {
    const onEnded = onEndedRef.current;
    stop();
    setErrorText(message);
    onEnded?.(reason);
  }

  // Counts down every second and tells the server every HEARTBEAT_SEC that the learner is still here
  function startTimers(lessonId: string) {
    clearTimers();
    tickRef.current = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      setRemainingSec(left);
      if (left <= 0) endBy("limit", LIMIT_TEXT);
    }, 1000);
    pingRef.current = setInterval(() => {
      void ping(lessonId);
    }, HEARTBEAT_SEC * 1000);
  }

  async function ping(lessonId: string) {
    try {
      const res = await fetch("/api/lesson/ping", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ lessonId }),
      });
      // The lesson ended somewhere else (a new lesson in another tab)
      if (res.status === 404) {
        if (lessonRef.current?.id === lessonId) endBy("lost", "The lesson has ended");
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (lessonRef.current?.id !== lessonId) return;
      syncRemaining(data.remainingSec);
      if (data.remainingSec <= 0) endBy("limit", LIMIT_TEXT);
    } catch {
      // A bad connection: the local countdown goes on and the next beat tries again
    }
  }

  function note(type: string) {
    setLastEvent(type);
    setEvents((prev) => [...prev, type].slice(-8));
  }

  function addCaption(caption: Caption) {
    setCaptions((prev) => [...prev, caption].slice(-20));
  }

  // Save the turn into the history that goes to the server with the next request
  function commit(partial: boolean) {
    const turn = activeRef.current;
    if (!turn || turn.committed) return;
    turn.committed = true;
    if (turn.userText) historyRef.current.push({ role: "user", text: turn.userText });
    const reply = partial ? turn.spoken.join(" ") : turn.fullReply;
    if (reply) historyRef.current.push({ role: "assistant", text: reply });
    // The learner's audio was used up by this turn
    if (turn.userText) segmentsRef.current = [];
  }

  function setupQueue(ctx: AudioContext) {
    const queue = new AudioQueue(ctx);
    queue.onIdle = () => {
      setTutorState("listening");
      const turn = activeRef.current;
      // While the server is still working on a turn, the tutor is "thinking", not waiting for the learner
      if (!turn || turn.serverDone) setPhase("your-turn");
      if (turn?.serverDone) {
        commit(false);
        activeRef.current = null;
      }
    };
    queueRef.current = queue;
  }

  async function loadAcks() {
    const loaded = await Promise.all(
      ACK_FILES.map(async (file) => {
        const res = await fetch(file).catch(() => null);
        return res?.ok ? res.arrayBuffer() : null;
      }),
    );
    ackRef.current = loaded.filter((b): b is ArrayBuffer => b !== null);
    note(`acks: ${ackRef.current.length}`);
  }

  function playAck() {
    const list = ackRef.current;
    if (list.length === 0) return;
    // decodeAudioData takes over the buffer, so give it a copy
    const buffer = list[Math.floor(Math.random() * list.length)].slice(0);
    queueRef.current?.enqueue(buffer);
  }

  function handleEvent(turn: Turn, ev: Record<string, unknown>, tRequest: number) {
    const type = ev.type as string;
    note(type);

    if (type === "transcript") {
      turn.userText = ev.text as string;
      addCaption({ role: "user", text: ev.text as string, sos: ev.is_sos === true });
    } else if (type === "audio") {
      const text = ev.text as string;
      queueRef.current?.enqueue(base64ToBuffer(ev.data as string), () => {
        if (activeRef.current !== turn) return;
        const first = !turn.replyStarted;
        turn.replyStarted = true;
        turn.spoken.push(text);
        setTutorState("speaking");
        setPhase("speaking");
        addCaption({ role: "assistant", text });
        if (first) {
          const now = performance.now();
          const afterSilence = silenceAtRef.current === null ? null : now - silenceAtRef.current;
          const sinceRequest = now - tRequest;
          note(`first sound ${sec(afterSilence ?? sinceRequest)}s`);
          turn.firstSound = { afterSilence, sinceRequest };
          flushMetrics(turn);
        }
      });
    } else if (type === "empty") {
      segmentsRef.current = [];
      activeRef.current = null;
      setTutorState("listening");
      setPhase("your-turn");
    } else if (type === "error") {
      setErrorText(String(ev.message));
      activeRef.current = null;
      setTutorState("listening");
      setPhase("your-turn");
    } else if (type === "done") {
      turn.fullReply = ev.reply as string;
      turn.serverDone = true;
      const metrics = ev.metrics as Record<string, unknown>;
      turn.doneMetrics = metrics;
      // With no sound at all (no characters sent to TTS), there is no first sound to wait for
      if (turn.firstSound || metrics.tts_chars === 0) flushMetrics(turn);
      if (!queueRef.current?.active) {
        commit(false);
        activeRef.current = null;
        setPhase("your-turn");
      }
    }
  }

  // Writes the numbers of a turn once both the server numbers and the first sound are known
  function flushMetrics(turn: Turn) {
    const m = turn.doneMetrics;
    if (!m) return;
    turn.doneMetrics = null;
    recordMetrics(m, turn.firstSound);
  }

  function recordMetrics(
    m: Record<string, unknown>,
    p: { afterSilence: number | null; sinceRequest: number } | null,
  ) {
    const cost = m.cost_usd as { total: number };
    const total = totalRef.current;
    total.usd += cost.total;
    total.chars += m.tts_chars as number;
    total.credits += m.tts_credits as number;
    total.tokensIn += m.input_tokens as number;
    total.tokensCached += m.cached_tokens as number;
    total.tokensOut += m.output_tokens as number;
    total.sttSec += m.stt_sec as number;
    turnCountRef.current += 1;

    const perceived =
      p === null
        ? "-"
        : p.afterSilence === null
          ? `${sec(p.sinceRequest)}s (greeting)`
          : `${sec(p.afterSilence)}s after silence (+${sec(SILENCE_MS)}s wait = ${sec(
              p.afterSilence + SILENCE_MS,
            )}s)`;
    const line =
      `#${turnCountRef.current} voice ${perceived} | stt ${sec(m.stt_ms as number)} ` +
      `llm1st ${sec(m.llm_first_token_ms as number | null)} tts1st ${sec(
        m.tts_first_ms as number | null,
      )} server ${sec(m.server_total_ms as number)} | ¥${(cost.total * USD_TO_JPY).toFixed(2)}`;
    // Cost per minute of the whole lesson, so a 15-minute lesson is simply 15 times this
    const minutes = (performance.now() - startedAtRef.current) / 60000;
    const yen = total.usd * USD_TO_JPY;
    const sum =
      `total ¥${yen.toFixed(1)} in ${minutes.toFixed(1)} min (¥${(yen / Math.max(minutes, 0.1)).toFixed(2)}/min) | ` +
      `tts ${total.chars} chars, ${total.credits.toFixed(0)} credits (assumed) | ` +
      `llm ${total.tokensIn}/${total.tokensOut} tok, cached ${total.tokensCached} | stt ${total.sttSec.toFixed(0)}s`;
    console.log("turn metrics:", line, "|", sum);
    setMetricsLines((prev) => [...prev.filter((l) => !l.startsWith("total ")), line, sum].slice(-8));
  }

  async function runTurn(samples: Float32Array | null) {
    const lesson = lessonRef.current;
    if (!lesson) return;

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const turn: Turn = {
      userText: null,
      spoken: [],
      fullReply: "",
      replyStarted: false,
      serverDone: false,
      committed: false,
      firstSound: null,
      doneMetrics: null,
    };
    activeRef.current = turn;

    // The server has the article, the questions and the TTS model since /api/lesson/start
    const meta = { lessonId: lesson.id, history: historyRef.current };
    const form = new FormData();
    form.append("meta", JSON.stringify(meta));
    if (samples) form.append("audio", encodeWav(samples), "turn.wav");

    const tRequest = performance.now();
    try {
      const res = await fetch("/api/lesson/turn", { method: "POST", body: form, signal: ac.signal });
      if (res.status === 429) {
        if (activeRef.current === turn) activeRef.current = null;
        endBy("limit", LIMIT_TEXT);
        return;
      }
      // The lesson is not active any more, or the server forgot it (restart)
      if (res.status === 404 || res.status === 410) {
        if (activeRef.current === turn) activeRef.current = null;
        endBy("lost", "The lesson has ended. Please start again");
        return;
      }
      if (!res.ok || !res.body) {
        setErrorText(`turn failed: ${res.status}`);
        if (activeRef.current === turn) activeRef.current = null;
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline: number;
        while ((newline = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          if (line) handleEvent(turn, JSON.parse(line), tRequest);
        }
      }
    } catch (e) {
      if (ac.signal.aborted) return; // replaced by a newer turn or a barge-in
      setErrorText(e instanceof Error ? `${e.name}: ${e.message}` : String(e));
      if (activeRef.current === turn) activeRef.current = null;
    }
  }

  function onSpeechRealStart() {
    const queue = queueRef.current;
    const turn = activeRef.current;
    if (queue?.isSounding) {
      queue.stop();
      abortRef.current?.abort();
      if (turn?.replyStarted) {
        // The learner talked over the tutor: keep only what was already spoken
        commit(true);
        note("barge-in");
      }
      activeRef.current = null;
      setTutorState("listening");
    } else if (turn && !turn.replyStarted) {
      // The learner kept talking before any reply sound: send both parts together
      abortRef.current?.abort();
      activeRef.current = null;
    }
  }

  function onSpeechEnd(audio: Float32Array) {
    silenceAtRef.current = performance.now();
    setPhase("thinking");
    segmentsRef.current.push(audio);
    if (lessonRef.current?.options.useAck) playAck();
    note("speech end");
    void runTurn(concat(segmentsRef.current));
  }

  // onEnded is called when the hook ends the lesson itself (time is up, the lesson is gone)
  async function start(
    lesson: { articleId: string; questions: string[] },
    options: Options,
    onEnded?: (reason: EndReason) => void,
  ) {
    // Created right after the tap: iPhone blocks audio otherwise. The VAD shares it
    const ctx = new AudioContext();
    ctxRef.current = ctx;
    void ctx.resume();

    setErrorText("");
    setLastEvent("");
    setEvents([]);
    setCaptions([]);
    setMetricsLines([]);
    setMuted(false);
    setTutorState("connecting");
    setStatus("connecting");
    setPhase("thinking");
    historyRef.current = [];
    segmentsRef.current = [];
    activeRef.current = null;
    clearTimers();
    onEndedRef.current = onEnded ?? null;
    setRemainingSec(null);
    silenceAtRef.current = null;
    turnCountRef.current = 0;
    totalRef.current = {
      usd: 0,
      chars: 0,
      credits: 0,
      tokensIn: 0,
      tokensCached: 0,
      tokensOut: 0,
      sttSec: 0,
    };
    startedAtRef.current = performance.now();
    lessonRef.current = null;

    try {
      // Before anything is loaded: the server checks today's time and makes the lesson
      const res = await fetch("/api/lesson/start", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ ...lesson, ttsModel: options.ttsKey }),
      });
      if (res.status === 429) {
        setErrorText(LIMIT_TEXT);
        setRemainingSec(0);
        return false;
      }
      if (!res.ok) {
        setErrorText(`start failed: ${res.status}`);
        return false;
      }
      const started = await res.json();
      lessonRef.current = { id: started.lessonId, options };
      syncRemaining(started.remainingSec);

      setupQueue(ctx);
      if (options.useAck) await loadAcks();

      // Loaded here, not at the top, because it needs the browser
      const { MicVAD } = await import("@ricky0123/vad-web");
      const vad = await MicVAD.new({
        audioContext: ctx,
        model: "v6",
        // The model, worklet and WASM files are copied here by scripts/copy-vad-assets.mjs
        baseAssetPath: "/vad/",
        onnxWASMBasePath: "/vad/",
        redemptionMs: SILENCE_MS,
        minSpeechMs: MIN_SPEECH_MS,
        // The "I'm done" button pauses the VAD, which sends the speech so far
        submitUserSpeechOnPause: true,
        // Also fires while the tutor speaks, which shows when the mic hears the speaker (echo)
        onSpeechStart: () => setPhase("hearing"),
        onVADMisfire: () => setPhase("your-turn"),
        onSpeechRealStart,
        onSpeechEnd,
      });
      vadRef.current = vad;
      await vad.start();

      setStatus("connected");
      setTutorState("listening");
      startTimers(started.lessonId);
      void runTurn(null); // the tutor speaks first
      return true;
    } catch (err) {
      console.error(err);
      setErrorText(err instanceof Error ? `${err.name}: ${err.message}` : String(err));
      return false;
    }
  }

  // The "Japanese" button: translate what the tutor said last. Text only, so no TTS cost
  async function translateLast() {
    const lines: string[] = [];
    for (let i = captions.length - 1; i >= 0 && captions[i].role === "assistant"; i--) {
      lines.unshift(captions[i].text);
    }
    if (lines.length === 0 || translating) return;

    setTranslating(true);
    try {
      const res = await fetch("/api/lesson/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: lines.join(" "), lessonId: lessonRef.current?.id }),
      });
      if (!res.ok) {
        setErrorText(`translate failed: ${res.status}`);
        return;
      }
      const data = await res.json();
      addCaption({ role: "translation", text: data.ja });
    } catch (e) {
      setErrorText(e instanceof Error ? `${e.name}: ${e.message}` : String(e));
    } finally {
      setTranslating(false);
    }
  }

  async function toggleMute() {
    const vad = vadRef.current;
    if (!vad) return;
    if (muted) {
      await vad.start();
      setMuted(false);
    } else {
      await vad.pause();
      setMuted(true);
    }
  }

  // The "I'm done" button: do not wait for the silence timer
  async function finishTurn() {
    const vad = vadRef.current;
    if (!vad || muted) return;
    await vad.pause();
    await vad.start();
  }

  function stop() {
    // Not awaited: the lesson time is counted up to the last activity anyway. keepalive lets it
    // finish when the page closes
    const lesson = lessonRef.current;
    if (lesson) {
      void fetch("/api/lesson/end", {
        method: "POST",
        keepalive: true,
        headers: JSON_HEADERS,
        body: JSON.stringify({ lessonId: lesson.id }),
      }).catch(() => {});
    }
    clearTimers();
    abortRef.current?.abort();
    queueRef.current?.stop();
    const vad = vadRef.current;
    vadRef.current = null;
    void vad?.destroy().catch(() => {});
    void ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    queueRef.current = null;
    activeRef.current = null;
    lessonRef.current = null;
    setStatus("stopped");
    setMuted(false);
  }

  return {
    audioRef,
    status,
    lastEvent,
    events,
    errorText,
    track: "n/a",
    tutorState,
    muted,
    phase,
    captions,
    metricsLines,
    translating,
    remainingSec,
    start,
    stop,
    toggleMute,
    finishTurn,
    translateLast,
  };
}
