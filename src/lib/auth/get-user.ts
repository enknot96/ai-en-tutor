import { getAuth } from "@/lib/auth";
import { headers } from "next/headers";

// The signed-in user, or null. This checks the session in the database, so every route that costs
// money calls it first. The proxy only looks for the cookie, which Better Auth says is not secure by itself
export async function getUser() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  return session?.user ?? null;
}
