"use client";

import { authClient } from "@/lib/auth-client";
import Link from "next/link";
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
      <nav className="flex gap-4 text-sm opacity-70">
        <Link href="/about" className="underline underline-offset-2">
          サービス紹介
        </Link>
        <Link href="/privacy" className="underline underline-offset-2">
          プライバシーポリシー
        </Link>
        <Link href="/terms" className="underline underline-offset-2">
          利用規約
        </Link>
      </nav>
    </main>
  );
}
