"use client";

import { authClient } from "@/lib/auth-client";
import { FEEDBACK_LANGS, LEVELS, TAGS } from "@/lib/profile";
import { useState } from "react";

const LEVEL_LABELS: Record<(typeof LEVELS)[number], string> = {
  A2: "A2 (TOEIC about 500)",
  B1: "B1 (TOEIC about 600-700)",
  B2: "B2 (TOEIC about 800+)",
  C1: "C1 (TOEIC 900+)",
};

const LANG_LABELS: Record<(typeof FEEDBACK_LANGS)[number], string> = {
  ja: "日本語",
  en: "English",
};

const choice = (selected: boolean) =>
  `cursor-pointer rounded-full border px-4 py-2 text-sm ${
    selected ? "border-foreground bg-foreground text-background" : "border-foreground/30"
  }`;

export default function OnboardingForm() {
  const [level, setLevel] = useState<(typeof LEVELS)[number] | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [feedbackLang, setFeedbackLang] = useState<(typeof FEEDBACK_LANGS)[number]>("ja");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const canSave = level !== null && tags.length >= 1 && !saving;

  function toggleTag(tag: string) {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 5 ? [...prev, tag] : prev,
    );
  }

  async function save() {
    if (!level) return;
    setSaving(true);
    setError("");
    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ level, tags, feedbackLang }),
    }).catch(() => null);
    if (!res?.ok) {
      setError("Could not save. Try again");
      setSaving(false);
      return;
    }
    // Full reload so the home page checks the profile again (same pattern as the logout in home-client.tsx)
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/";
  }

  // For someone who signed in with the wrong Google account
  async function signOut() {
    await authClient.signOut();
    // Full reload so the next page starts without the old session
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/login";
  }

  return (
    <main className="mx-auto flex max-w-md flex-col gap-8 px-4 py-8">
      <h1 className="text-xl font-semibold">Let&apos;s set up your lessons</h1>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Your English level</h2>
        <div className="flex flex-wrap gap-2">
          {LEVELS.map((l) => (
            <button
              key={l}
              onClick={() => setLevel(l)}
              className={choice(level === l)}
            >
              {LEVEL_LABELS[l]}
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Tech topics you like (up to 5)</h2>
        <div className="flex flex-wrap gap-2">
          {TAGS.map((tag) => (
            <button
              key={tag}
              onClick={() => toggleTag(tag)}
              className={choice(tags.includes(tag))}
            >
              {tag}
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Language of your lesson report</h2>
        <div className="flex gap-2">
          {FEEDBACK_LANGS.map((lang) => (
            <button
              key={lang}
              onClick={() => setFeedbackLang(lang)}
              className={choice(feedbackLang === lang)}
            >
              {LANG_LABELS[lang]}
            </button>
          ))}
        </div>
      </section>

      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        onClick={save}
        disabled={!canSave}
        className="cursor-pointer rounded bg-foreground px-4 py-3 text-background disabled:cursor-not-allowed disabled:opacity-50"
      >
        Start
      </button>
      <button
        onClick={signOut}
        className="cursor-pointer self-center text-sm underline opacity-60"
      >
        Sign out
      </button>
    </main>
  );
}
