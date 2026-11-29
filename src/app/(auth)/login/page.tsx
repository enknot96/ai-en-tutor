"use client";

import { authClient } from "@/lib/auth-client";
import { useState } from "react";

export default function LoginPage() {
  const [pending, setPending] = useState(false);

  async function signIn() {
    setPending(true);
    // Goes to Google and comes back to "/". The page there sends new learners to onboarding
    await authClient.signIn.social({ provider: "google", callbackURL: "/" });
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4">
      <button
        onClick={signIn}
        disabled={pending}
        className="cursor-pointer rounded border border-foreground/30 px-4 py-2 disabled:cursor-wait disabled:opacity-50"
      >
        Sign in with Google
      </button>
    </main>
  );
}
