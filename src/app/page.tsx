import HomeClient from "@/components/home-client";
import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import { getUser } from "@/lib/auth/get-user";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Suspense } from "react";

// Sends visitors without a profile to onboarding. It reads the session, so it sits inside Suspense
async function Gate() {
  const user = await getUser();
  if (!user) redirect("/login");

  const [profile] = await db
    .select({ userId: userProfiles.userId })
    .from(userProfiles)
    .where(eq(userProfiles.userId, user.id))
    .limit(1);
  if (!profile) redirect("/onboarding");

  return <HomeClient />;
}

export default function Page() {
  return (
    <Suspense fallback={<p className="p-4 text-sm opacity-60">Loading...</p>}>
      <Gate />
    </Suspense>
  );
}
