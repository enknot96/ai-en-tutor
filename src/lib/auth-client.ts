import { createAuthClient } from "better-auth/react";

// Browser side: signIn.social({ provider: "google" }), signOut(). Same domain as the server, so no baseURL
export const authClient = createAuthClient();
