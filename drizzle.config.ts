import { defineConfig } from "drizzle-kit";

// Read .env.local when it exists (Node's own loader). A DATABASE_URL already set in the shell wins,
// which is how the migration against the VPS (through an SSH tunnel) is run
try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
