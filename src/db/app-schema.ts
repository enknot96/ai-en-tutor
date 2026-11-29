import { sql } from "drizzle-orm";
import {
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

// One row per learner, made when onboarding is finished. No row means "not onboarded yet"
export const userProfiles = pgTable("user_profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  displayName: text("display_name"),
  level: text("level", { enum: ["A2", "B1", "B2", "C1"] }).notNull(),
  // Tech topics the learner likes (React, Backend, AI, ...)
  tags: text("tags")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  // Language of the lesson report
  feedbackLang: text("feedback_lang", { enum: ["ja", "en"] })
    .notNull()
    .default("ja"),
  tz: text("tz").notNull().default("Asia/Tokyo"),
  // Lets the owner try the other voice engine for one account ("cascade" or "live")
  engineOverride: text("engine_override", { enum: ["cascade", "live"] }),
  // Seconds per day this learner may talk. null means the default (DAILY_LIMIT_SEC in config.ts).
  // The owner changes it with one SQL line, and the paid plans of M9 can use it too
  dailyLimitSec: integer("daily_limit_sec"),
  onboardedAt: timestamp("onboarded_at", { withTimezone: true }).defaultNow().notNull(),
});

// One item of a saved conversation
export type TranscriptItem = {
  role: "user" | "assistant";
  text: string;
  isSos?: boolean;
  // ISO time
  at: string;
};

// One lesson. Time used = lastActivityAt - startedAt, so a closed browser tab needs no cleanup
export const lessons = pgTable(
  "lessons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    engine: text("engine", { enum: ["cascade", "live"] }).notNull(),
    ttsModel: text("tts_model"),
    // Id of the article in its source (the Guardian id for now). No article text is stored
    articleRef: text("article_ref"),
    status: text("status", { enum: ["active", "ended"] })
      .notNull()
      .default("active"),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).defaultNow().notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    transcript: jsonb("transcript")
      .$type<TranscriptItem[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
  },
  (t) => [index("lessons_user_started_idx").on(t.userId, t.startedAt)],
);

// What one turn cost. Raw amounts are kept, so the cost can be calculated again when prices change
export const usageEvents = pgTable(
  "usage_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // The cost record stays even if the lesson is deleted
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
    kind: text("kind", {
      enum: ["stt_sec", "tts_chars", "llm_in", "llm_cached", "llm_out", "translate"],
    }).notNull(),
    amount: doublePrecision("amount").notNull(),
    costUsd: numeric("cost_usd", { precision: 12, scale: 6 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("usage_events_user_created_idx").on(t.userId, t.createdAt),
    index("usage_events_lesson_idx").on(t.lessonId),
  ],
);
