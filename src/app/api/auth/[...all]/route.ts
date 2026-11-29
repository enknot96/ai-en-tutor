import { getAuth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

// Sign-in with Google, the callback, sign-out and the session endpoints all go through here.
// The old password routes (login, logout) in the folders next to this file win for their own paths
export async function GET(request: Request) {
  return toNextJsHandler(getAuth()).GET(request);
}

export async function POST(request: Request) {
  return toNextJsHandler(getAuth()).POST(request);
}
