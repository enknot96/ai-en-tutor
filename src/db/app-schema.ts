import { sql } from "drizzle-orm";
import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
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
  onboardedAt: timestamp("onboarded_at", { withTimezone: true }).defaultNow().notNull(),
});
