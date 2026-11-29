import { getUser } from "@/lib/auth/get-user";
import { getUsage, touchLesson } from "@/lib/lesson/usage";

// The heartbeat. The browser calls it every HEARTBEAT_SEC while the lesson is open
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

  // 404 for a lesson that is not yours or is already over (does not tell which)
  if (!(await touchLesson(user.id, lessonId))) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  return Response.json(await getUsage(user.id));
}
