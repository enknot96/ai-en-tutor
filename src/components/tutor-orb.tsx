import { type TutorState } from "@/lib/lesson/tutor-state";

export default function TutorOrb({ state, poor = false }: { state: TutorState; poor?: boolean }) {
  return (
    <div className={state === "speaking" && !poor ? "orb-speaking-outer" : ""}>
      <div
        className={`${poor ? "orb-poor" : `orb-${state}`} h-56 w-56 rounded-full bg-linear-to-br from-blue-500 via-white to-indigo-300`}
      />
    </div>
  );
}
