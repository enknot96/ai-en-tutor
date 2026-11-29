import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// Kept on globalThis in development, so a hot reload does not open a new pool each time
const globalForDb = globalThis as unknown as { pgPool?: Pool };

// One pool per server process. max 5 keeps memory low on the 2 GB VPS
const pool = globalForDb.pgPool ?? new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
if (process.env.NODE_ENV !== "production") globalForDb.pgPool = pool;

export const db = drizzle({ client: pool, schema });
