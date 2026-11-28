import { type TutorState } from "@/lib/lesson/tutor-state";
import { ReactNode } from "react";
import TutorOrb from "./tutor-orb";

export default function LessonScreen({
  tutorState,
  status,
  onEnd,
  diagnostics,
  muted,
  onToggleMute,
}: {
  tutorState: TutorState;
  status: string;
  onEnd: () => void;
  diagnostics: ReactNode;
  muted: boolean;
  onToggleMute: () => void;
}) {
  const poor = status === "disconnected" || status === "failed";

  return (
    <div className="flex min-h-[85dvh] flex-col items-center justify-between px-4 py-6">
      {/* Empty top block: keeps the orb in the middle */}
      <div />

      <div className="flex flex-col items-center gap-4">
        <TutorOrb
          state={tutorState}
          poor={poor}
        />
        {poor && <p className="text-sm opacity-70">Poor connection</p>}
      </div>

      <div className="flex w-full flex-col items-center gap-3">
        <div className="flex justify-center gap-4">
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
        {diagnostics}
      </div>
    </div>
  );
}
