import { createClient } from "@supabase/supabase-js";
import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { signedInWithGoogle } from "@/lib/scoring";
import { PUBLIC_SUPABASE_PUBLISHABLE_KEY, PUBLIC_SUPABASE_URL } from "./public-env";
import type { Database } from "./types";

function env(name: "URL" | "KEY"): string {
  const viteName = name === "URL" ? "VITE_SUPABASE_URL" : "VITE_SUPABASE_PUBLISHABLE_KEY";
  const serverName = name === "URL" ? "SUPABASE_URL" : "SUPABASE_PUBLISHABLE_KEY";
  const fallback = name === "URL" ? PUBLIC_SUPABASE_URL : PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return process.env[serverName] || process.env[viteName] || import.meta.env[viteName] || fallback;
}

export const requireSupabaseAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const request = getRequest();
  const authHeader = request?.headers?.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : "";
  if (token.split(".").length !== 3) throw new Error("Unauthorized: Invalid token");

  const supabase = createClient<Database>(env("URL"), env("KEY"), {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.getClaims(token);
  if (error || !data?.claims?.sub) throw new Error("Unauthorized: Invalid token");
  const userResult = await supabase.auth.getUser(token);
  const user = userResult.data.user;
  if (userResult.error || !user?.id || !user.email) throw new Error("Unauthorized: Invalid token");

  return next({
    context: {
      supabase,
      userId: user.id,
      claims: data.claims,
      email: user.email,
      appRole: user.app_metadata["role"],
      emailVerified: user.email_confirmed_at != null,
      google: signedInWithGoogle(user),
    },
  });
});
