import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import { getUser } from "@/lib/auth/get-user";
import { profileSchema } from "@/lib/profile";

// Saves the onboarding answers. Calling it again changes them
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = profileSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid profile" }, { status: 400 });
  }
  const { level, tags, feedbackLang } = parsed.data;

  await db
    .insert(userProfiles)
    .values({ userId: user.id, displayName: user.name, level, tags, feedbackLang })
    .onConflictDoUpdate({ target: userProfiles.userId, set: { level, tags, feedbackLang } });

  return Response.json({ ok: true });
}
