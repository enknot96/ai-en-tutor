import HomeClient from "@/components/home-client";
import { getUser } from "@/lib/auth/get-user";
import { getProfile, isOwner } from "@/lib/lesson/usage";
import { redirect } from "next/navigation";
import { Suspense } from "react";

// Sends visitors without a profile to onboarding and loads the profile.
// It reads the session, so it sits inside Suspense
async function Gate() {
  const user = await getUser();
  if (!user) redirect("/login");

  const profile = await getProfile(user.id);
  if (!profile) redirect("/onboarding");

  // The owner (engine override set in SQL) sees the spike settings. Only "live" allows GPT-Live
  return (
    <HomeClient
      isOwner={isOwner(profile)}
      liveAllowed={profile.engineOverride === "live"}
    />
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="p-4 text-sm opacity-60">Loading...</p>}>
      <Gate />
    </Suspense>
  );
}
