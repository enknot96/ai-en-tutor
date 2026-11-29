import { getUser } from "@/lib/auth/get-user";
import { endLesson, getUsage } from "@/lib/lesson/usage";

// The learner pressed End (or the time ran out)
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const lessonId = body?.lessonId;
  if (typeof lessonId !== "string") {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  // Ending a lesson that is already over is not an error for the learner
  await endLesson(user.id, lessonId);
  return Response.json(await getUsage(user.id));
}
