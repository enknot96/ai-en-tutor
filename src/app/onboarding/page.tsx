import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import { getUser } from "@/lib/auth/get-user";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import OnboardingForm from "./onboarding-form";

// Reads the session, so it sits inside Suspense (Next.js Cache Components rule for request-time data)
async function Gate() {
  const user = await getUser();
  if (!user) redirect("/login");

  const [profile] = await db
    .select({ userId: userProfiles.userId })
    .from(userProfiles)
    .where(eq(userProfiles.userId, user.id))
    .limit(1);
  // Already onboarded
  if (profile) redirect("/");

  return <OnboardingForm />;
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<p className="p-4 text-sm opacity-60">Loading...</p>}>
      <Gate />
    </Suspense>
  );
}
