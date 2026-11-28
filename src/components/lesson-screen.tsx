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
    <>
      <div className="flex justify-center py-8">
        <TutorOrb
          state={tutorState}
          poor={poor}
        />
      </div>
      <p>{tutorState}</p>
      {poor && <p>Poor connection</p>}
      <button
        onClick={onToggleMute}
        className="cursor-pointer"
      >
        {muted ? "Unmute" : "Mute"}
      </button>
      <button
        onClick={onEnd}
        className="cursor-pointer"
      >
        End
      </button>
      {diagnostics}
    </>
  );
}
