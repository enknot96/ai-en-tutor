import { db } from "@/db";
import { lessons, usageEvents, userProfiles, type TranscriptItem } from "@/db/schema";
import { DAILY_LIMIT_SEC } from "@/lib/config";
import { and, eq, sql } from "drizzle-orm";

export async function getProfile(userId: string) {
  const [profile] = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);
  return profile ?? null;
}

// The owner (someone with an engine override) may pick the engine and the TTS model
export function isOwner(profile: { engineOverride: string | null } | null): boolean {
  return profile?.engineOverride != null;
}

export type Usage = { limitSec: number; usedSec: number; remainingSec: number };

// Time used today. Used time of a lesson = last activity - start, counted on the day it started
// (in the learner's time zone), so a closed tab needs no cleanup
export async function getUsage(userId: string): Promise<Usage> {
  const profile = await getProfile(userId);
  const tz = profile?.tz ?? "Asia/Tokyo";
  const limitSec = profile?.dailyLimitSec ?? DAILY_LIMIT_SEC;

  const startOfToday = sql`(date_trunc('day', now() at time zone ${tz}) at time zone ${tz})`;
  const [row] = await db
    .select({
      used: sql<string>`coalesce(sum(extract(epoch from (${lessons.lastActivityAt} - ${lessons.startedAt}))), 0)`,
    })
    .from(lessons)
    .where(and(eq(lessons.userId, userId), sql`${lessons.startedAt} >= ${startOfToday}`));

  const usedSec = Math.round(Number(row?.used ?? 0));
  return { limitSec, usedSec, remainingSec: Math.max(0, limitSec - usedSec) };
}

// Starts a lesson. A learner has one active lesson at a time: the others end at their last activity,
// so two tabs do not use up the time twice as fast
export async function createLesson(
  userId: string,
  lesson: { engine: "cascade" | "live"; ttsModel: string | null; articleRef: string | null },
) {
  await db
    .update(lessons)
    .set({ status: "ended", endedAt: lessons.lastActivityAt })
    .where(and(eq(lessons.userId, userId), eq(lessons.status, "active")));

  const [created] = await db
    .insert(lessons)
    .values({ userId, ...lesson })
    .returning({ id: lessons.id });
  return created.id;
}

// The learner's own active lesson, or null (also for a lesson of another learner)
export async function getActiveLesson(userId: string, lessonId: string) {
  const [lesson] = await db
    .select()
    .from(lessons)
    .where(and(eq(lessons.id, lessonId), eq(lessons.userId, userId), eq(lessons.status, "active")))
    .limit(1);
  return lesson ?? null;
}

// The heartbeat. Returns false when there is no such active lesson
export async function touchLesson(userId: string, lessonId: string): Promise<boolean> {
  const updated = await db
    .update(lessons)
    .set({ lastActivityAt: sql`now()` })
    .where(and(eq(lessons.id, lessonId), eq(lessons.userId, userId), eq(lessons.status, "active")))
    .returning({ id: lessons.id });
  return updated.length > 0;
}

export async function endLesson(userId: string, lessonId: string): Promise<boolean> {
  const updated = await db
    .update(lessons)
    .set({ status: "ended", endedAt: sql`now()`, lastActivityAt: sql`now()` })
    .where(and(eq(lessons.id, lessonId), eq(lessons.userId, userId), eq(lessons.status, "active")))
    .returning({ id: lessons.id });
  return updated.length > 0;
}

// Adds items to the saved conversation (and counts as activity)
export async function appendTranscript(lessonId: string, items: TranscriptItem[]) {
  await db
    .update(lessons)
    .set({
      transcript: sql`${lessons.transcript} || ${JSON.stringify(items)}::jsonb`,
      lastActivityAt: sql`now()`,
    })
    .where(eq(lessons.id, lessonId));
}

export type UsageEventInput = {
  kind: "stt_sec" | "tts_chars" | "llm_in" | "llm_cached" | "llm_out" | "translate";
  amount: number;
  costUsd: number;
};

export async function recordUsage(userId: string, lessonId: string | null, events: UsageEventInput[]) {
  if (events.length === 0) return;
  await db.insert(usageEvents).values(
    events.map((e) => ({
      userId,
      lessonId,
      kind: e.kind,
      amount: e.amount,
      // numeric columns take strings
      costUsd: e.costUsd.toFixed(6),
    })),
  );
}
