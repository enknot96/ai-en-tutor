import { db } from "@/db";
import * as schema from "@/db/schema";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

// Made on first use, not at import. `next build` imports every route file, and in production
// Better Auth throws when BETTER_AUTH_SECRET is missing, which the CI build does not have
function createAuth() {
  // The secret comes from BETTER_AUTH_SECRET and the base URL from BETTER_AUTH_URL (Better Auth reads them itself)
  return betterAuth({
    database: drizzleAdapter(db, { provider: "pg", schema }),
    // Google only for now. The callback URL is {BETTER_AUTH_URL}/api/auth/callback/google
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID as string,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
      },
    },
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  instance ??= createAuth();
  return instance;
}
