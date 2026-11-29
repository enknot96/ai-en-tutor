import { GuardianSource } from "@/lib/articles/guardian";
import { getUser } from "@/lib/auth/get-user";
import { DEFAULT_TTS, isTtsKey } from "@/lib/config";
import { setInstructions } from "@/lib/lesson/cascade-cache";
import { buildCascadeInstructions } from "@/lib/lesson/instructions";
import { QUESTION_COUNT } from "@/lib/lesson/questions";
import { createLesson, getProfile, getUsage, isOwner } from "@/lib/lesson/usage";

// Starts a Cascade lesson: checks today's time, loads the article, builds the tutor's instructions
// and makes the lesson record. The turn route then only needs the lesson id
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const { articleId, questions, ttsModel } = body ?? {};
  const validQuestions =
    Array.isArray(questions) &&
    questions.length === QUESTION_COUNT &&
    questions.every((q) => typeof q === "string");
  if (typeof articleId !== "string" || !validQuestions) {
    return Response.json({ error: "Invalid lesson" }, { status: 400 });
  }

  const usage = await getUsage(user.id);
  if (usage.remainingSec <= 0) {
    return Response.json({ error: "limit", ...usage }, { status: 429 });
  }

  // Only the owner may choose the TTS model
  const profile = await getProfile(user.id);
  const ttsKey = isOwner(profile) && isTtsKey(ttsModel) ? ttsModel : DEFAULT_TTS;

  let instructions: string;
  try {
    const article = await new GuardianSource().getArticle(articleId);
    instructions = buildCascadeInstructions(article, questions);
  } catch (e) {
    console.error("article fetch failed:", e instanceof Error ? e.message : "unknown");
    return Response.json({ error: "Failed to load article" }, { status: 502 });
  }

  const lessonId = await createLesson(user.id, {
    engine: "cascade",
    ttsModel: ttsKey,
    articleRef: articleId,
  });
  setInstructions(lessonId, instructions);

  return Response.json({ lessonId, ttsModel: ttsKey, ...usage });
}
