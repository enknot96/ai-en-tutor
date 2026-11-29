"use client";

import Diagnostics from "@/components/diagnostics";
import LessonScreen from "@/components/lesson-screen";
import PrepareScreen from "@/components/prepare-screen";
import SpikeSettings from "@/components/spike-settings";
import ThemeToggle from "@/components/theme-toggle";
import { useCascadeSession } from "@/hooks/use-cascade-session";
import { useLiveSession } from "@/hooks/use-live-session";
import { type Article } from "@/lib/articles/types";
import { authClient } from "@/lib/auth-client";
import { DEFAULT_ENGINE, DEFAULT_TTS, type EngineKind, type TtsKey } from "@/lib/config";
import { useState } from "react";

export default function HomeClient({
  isOwner,
  liveAllowed,
}: {
  // Only the owner sees the spike settings. Everyone else gets Cascade and the default TTS model
  isOwner: boolean;
  // GPT-Live can be chosen only with engine_override = 'live'
  liveAllowed: boolean;
}) {
  // The hook results are taken apart right here, because the lint rule for refs
  // does not allow reading fields of an object that holds a ref during render
  const {
    audioRef,
    status: liveStatus,
    lastEvent: liveLastEvent,
    events: liveEvents,
    errorText: liveErrorText,
    track: liveTrack,
    tutorState: liveTutorState,
    muted: liveMuted,
    start: startLive,
    stop: stopLive,
    toggleMute: toggleLiveMute,
  } = useLiveSession();
  const {
    status: cascadeStatus,
    lastEvent: cascadeLastEvent,
    events: cascadeEvents,
    errorText: cascadeErrorText,
    track: cascadeTrack,
    tutorState: cascadeTutorState,
    muted: cascadeMuted,
    phase,
    captions,
    metricsLines,
    translating,
    remainingSec,
    start: startCascade,
    stop: stopCascade,
    toggleMute: toggleCascadeMute,
    finishTurn,
    translateLast,
  } = useCascadeSession();

  // Spike: which engine runs the next lesson (chosen on the prepare screen)
  const [engine, setEngine] = useState<EngineKind>(DEFAULT_ENGINE);
  const [ttsKey, setTtsKey] = useState<TtsKey>(DEFAULT_TTS);
  const [useAck, setUseAck] = useState(false);
  // A learner who is not the owner cannot change the engine, whatever the state says
  const isCascade = !isOwner || engine === "cascade";

  const status = isCascade ? cascadeStatus : liveStatus;
  const lastEvent = isCascade ? cascadeLastEvent : liveLastEvent;
  const events = isCascade ? cascadeEvents : liveEvents;
  const errorText = isCascade ? cascadeErrorText : liveErrorText;
  const track = isCascade ? cascadeTrack : liveTrack;
  const tutorState = isCascade ? cascadeTutorState : liveTutorState;
  const muted = isCascade ? cascadeMuted : liveMuted;
  const toggleMute = isCascade ? toggleCascadeMute : toggleLiveMute;

  const [selected, setSelected] = useState<Article | null>(null);
  const [questions, setQuestions] = useState<string[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [prepareError, setPrepareError] = useState("");
  const [view, setView] = useState<"prepare" | "lesson">("prepare");

  function stopAll() {
    stopLive();
    stopCascade();
  }

  async function logout() {
    stopAll();
    await authClient.signOut();
    // Full reload clears client state on logout (Next.js "Preserving UI state" guide)
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/login";
  }

  async function selectArticle(article: Article) {
    setSelected(article);
    setQuestions([]);
    setPrepareError("");
    setPreparing(true);

    try {
      const res = await fetch("/api/lessons/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleId: article.id }),
      });
      if (!res.ok) {
        setPrepareError(`prepare failed: ${res.status}`);
        return;
      }
      const data = await res.json();
      setQuestions(data.questions);
    } catch {
      setPrepareError("Network error");
    } finally {
      setPreparing(false);
    }
  }

  const canStart = selected !== null && questions.length > 0 && !preparing;
  async function startLesson() {
    if (!selected || questions.length === 0) return;
    setView("lesson");
    const lesson = { articleId: selected.id, questions };
    // The hook calls this when it ends the lesson itself (time is up, or the lesson is gone)
    const ok = isCascade
      ? await startCascade(
          lesson,
          // The server decides the TTS model of a learner who is not the owner
          isOwner ? { ttsKey, useAck } : { ttsKey: DEFAULT_TTS, useAck: false },
          () => setView("prepare"),
        )
      : await startLive(lesson);
    if (!ok) {
      stopAll();
      setView("prepare");
    }
  }

  function endLesson() {
    stopAll();
    setView("prepare");
  }

  const diagnostics = (
    <Diagnostics
      status={status}
      lastEvent={lastEvent}
      track={track}
      events={events}
      errorText={errorText}
    />
  );

  return (
    <main>
      <ThemeToggle />
      {view === "prepare" ? (
        <>
          {isOwner && (
            <SpikeSettings
              engine={engine}
              onEngine={setEngine}
              ttsKey={ttsKey}
              onTtsKey={setTtsKey}
              useAck={useAck}
              onUseAck={setUseAck}
              liveAllowed={liveAllowed}
            />
          )}
          <PrepareScreen
            selected={selected}
            questions={questions}
            preparing={preparing}
            prepareError={prepareError}
            canStart={canStart}
            onSelect={selectArticle}
            onStart={startLesson}
            onLogout={logout}
            diagnostics={diagnostics}
          />
        </>
      ) : (
        <LessonScreen
          tutorState={tutorState}
          status={status}
          onEnd={endLesson}
          diagnostics={diagnostics}
          muted={muted}
          onToggleMute={toggleMute}
          captions={isCascade ? captions : undefined}
          onFinishTurn={isCascade ? finishTurn : undefined}
          onTranslate={isCascade ? translateLast : undefined}
          translating={isCascade ? translating : undefined}
          metricsLines={isCascade ? metricsLines : undefined}
          phase={isCascade ? phase : undefined}
          remainingSec={isCascade ? remainingSec : undefined}
        />
      )}
      <audio
        ref={audioRef}
        autoPlay
      ></audio>
    </main>
  );
}
