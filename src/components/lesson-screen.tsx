import { type Caption } from "@/hooks/use-cascade-session";
import { WARN_REMAINING_SEC } from "@/lib/config";
import { type TutorState } from "@/lib/lesson/tutor-state";
import { ReactNode } from "react";
import TutorOrb from "./tutor-orb";

// 125 -> "2:05"
function formatTime(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export default function LessonScreen({
  tutorState,
  status,
  onEnd,
  diagnostics,
  muted,
  onToggleMute,
  captions,
  onFinishTurn,
  onTranslate,
  translating,
  metricsLines,
  phase,
  remainingSec,
}: {
  tutorState: TutorState;
  status: string;
  onEnd: () => void;
  diagnostics: ReactNode;
  muted: boolean;
  onToggleMute: () => void;
  // Cascade engine only
  captions?: Caption[];
  onFinishTurn?: () => void;
  onTranslate?: () => void;
  translating?: boolean;
  metricsLines?: string[];
  phase?: "your-turn" | "hearing" | "thinking" | "speaking";
  // Today's time left. The Live engine does not count time, so it is empty there
  remainingSec?: number | null;
}) {
  const poor = status === "disconnected" || status === "failed";
  const showTime = typeof remainingSec === "number";
  const warn = showTime && remainingSec <= WARN_REMAINING_SEC;

  return (
    <div className="flex min-h-[85dvh] flex-col items-center justify-between px-4 py-6">
      {/* Top block: keeps the orb in the middle. Shows the time left today */}
      <div className="flex flex-col items-center gap-1 text-sm">
        {showTime && (
          <p
            aria-label="Time left today"
            className={warn ? "font-medium text-red-600" : "opacity-70"}
          >
            {formatTime(remainingSec)} left today
          </p>
        )}
        {warn && <p className="text-xs text-red-600">Today&apos;s time is almost used up</p>}
      </div>

      <div className="flex flex-col items-center gap-4">
        <TutorOrb
          state={tutorState}
          poor={poor}
        />
        {poor && <p className="text-sm opacity-70">Poor connection</p>}
        {phase && (
          <p className="text-sm font-medium">
            {
              {
                "your-turn": "🎤 Your turn: just speak, then pause",
                hearing: "👂 Listening to you...",
                thinking: "💭 Thinking...",
                speaking: "🔊 Tutor is speaking (talk to interrupt)",
              }[phase]
            }
          </p>
        )}
        {captions && (
          <ul className="flex w-full max-w-md flex-col gap-1 text-sm">
            {captions.slice(-4).map((c, i) => (
              <li
                key={i}
                className={
                  c.role === "user"
                    ? "text-right opacity-70"
                    : c.role === "translation"
                      ? "text-xs opacity-80"
                      : ""
                }
              >
                {c.sos && "🆘 "}
                {c.role === "translation" && "🇯🇵 "}
                {c.text}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex w-full flex-col items-center gap-3">
        <div className="flex justify-center gap-4">
          {onTranslate && (
            <button
              onClick={onTranslate}
              disabled={translating}
              className="h-14 cursor-pointer rounded-full bg-foreground/10 px-5 text-sm disabled:cursor-wait disabled:opacity-50"
            >
              日本語訳
            </button>
          )}
          {onFinishTurn && (
            <button
              onClick={onFinishTurn}
              className="h-14 cursor-pointer rounded-full bg-foreground/10 px-5 text-sm"
            >
              I&apos;m done
            </button>
          )}
          <button
            onClick={onToggleMute}
            aria-label={muted ? "Unmute" : "Mute"}
            className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-foreground/10"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <path d="M12 19v3" />
              {muted && <path d="M3 3l18 18" />}
            </svg>
          </button>
          <button
            onClick={onEnd}
            aria-label="End"
            className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-foreground text-background"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        {/* Debug: removed from this screen after the iPhone check (SPEC U6) */}
        <p className="text-xs opacity-60">{tutorState}</p>
        {metricsLines && metricsLines.length > 0 && (
          <pre className="max-w-full overflow-x-auto text-[10px] leading-tight opacity-70">
            {metricsLines.join("\n")}
          </pre>
        )}
        {diagnostics}
      </div>
    </div>
  );
}
