import { z } from "zod";

// Answers collected in onboarding. The form and the API both use these, so they cannot drift apart
export const LEVELS = ["A2", "B1", "B2", "C1"] as const;
export const TAGS = ["React", "Frontend", "Backend", "AI", "Infra", "Security", "Career", "Rust"] as const;
export const FEEDBACK_LANGS = ["ja", "en"] as const;

export const profileSchema = z.object({
  level: z.enum(LEVELS),
  tags: z.array(z.enum(TAGS)).min(1).max(5),
  feedbackLang: z.enum(FEEDBACK_LANGS),
});

export type ProfileInput = z.infer<typeof profileSchema>;
