import { GuardianSource } from "@/lib/articles/guardian";
import { getUser } from "@/lib/auth/get-user";

export async function GET() {
  if (!(await getUser())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const candidates = await new GuardianSource().listCandidates();
    return Response.json({ candidates });
  } catch (e) {
    console.error("candidates failed:", e instanceof Error ? e.message : "unknown");
    return Response.json({ error: "Failed to load articles" }, { status: 502 });
  }
}
