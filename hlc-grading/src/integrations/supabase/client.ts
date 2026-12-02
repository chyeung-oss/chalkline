import { createClient } from "@supabase/supabase-js";
import { PUBLIC_SUPABASE_PUBLISHABLE_KEY, PUBLIC_SUPABASE_URL } from "./public-env";
import type { Database } from "./types";

function readEnv(name: "URL" | "KEY"): string {
  const viteName = name === "URL" ? "VITE_SUPABASE_URL" : "VITE_SUPABASE_PUBLISHABLE_KEY";
  const serverName = name === "URL" ? "SUPABASE_URL" : "SUPABASE_PUBLISHABLE_KEY";
  const fallback = name === "URL" ? PUBLIC_SUPABASE_URL : PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return import.meta.env[viteName] || process.env[serverName] || process.env[viteName] || fallback;
}

export const supabase = createClient<Database>(readEnv("URL"), readEnv("KEY"), {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

let googleAccessToken: string | null = null;

if (typeof window !== "undefined") {
  supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.provider_token) googleAccessToken = session.provider_token;
  });
}

/** Google access token from the latest sign-in, kept if a later session refresh omits it. */
export function latestGoogleAccessToken() {
  return googleAccessToken;
}
