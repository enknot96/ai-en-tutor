import { db } from "@/db";
import * as schema from "@/db/schema";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

// The secret comes from BETTER_AUTH_SECRET and the base URL from BETTER_AUTH_URL (Better Auth reads them itself)
export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  // Google only for now. The callback URL is {BETTER_AUTH_URL}/api/auth/callback/google
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    },
  },
});
