import { getUser } from "@/lib/auth/get-user";
import { getUsage } from "@/lib/lesson/usage";

// Today's time: the limit, what is used and what is left. The prepare screen shows it
export async function GET() {
  const user = await getUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return Response.json(await getUsage(user.id));
}
