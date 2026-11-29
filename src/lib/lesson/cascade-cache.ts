// The tutor's instructions of each running lesson are kept in memory (one server process).
// They contain the article text, which must not be stored in the database.
// After a restart the lesson is gone and the learner starts again (the turn route answers 410)
const TTL_MS = 2 * 60 * 60 * 1000;

const instructionsByLesson = new Map<string, { instructions: string; at: number }>();

export function setInstructions(lessonId: string, instructions: string) {
  const now = Date.now();
  // Forget old lessons
  for (const [id, entry] of instructionsByLesson) {
    if (now - entry.at > TTL_MS) instructionsByLesson.delete(id);
  }
  instructionsByLesson.set(lessonId, { instructions, at: now });
}

export function getInstructions(lessonId: string): string | null {
  return instructionsByLesson.get(lessonId)?.instructions ?? null;
}
