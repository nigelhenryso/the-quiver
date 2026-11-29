"use client";

import { useEffect } from "react";
import { serializeCookieHeader } from "@supabase/ssr";
import { AWAY_GRACE_MS, HEARTBEAT_MS, LAST_SEEN_COOKIE } from "@/src/lib/supabase/rememberMe";

function writeLastSeen(at: number) {
  document.cookie = serializeCookieHeader(LAST_SEEN_COOKIE, String(at), {
    path: "/",
    sameSite: "lax",
  });
}

function readLastSeen() {
  const match = document.cookie.match(new RegExp(`(?:^|; )${LAST_SEEN_COOKIE}=([^;]*)`));
  return match ? Number(decodeURIComponent(match[1])) : 0;
}

/**
 * Call right before sending the student to another site we expect them back from (Maya Checkout).
 * No Quiver tab is open while they're there, so without this a non-remembered login would count as
 * "browser closed" and be logged out on return. Stamps "last seen" a while into the future instead.
 */
export function keepSessionWhileAway(ms = AWAY_GRACE_MS) {
  writeLastSeen(Date.now() + ms);
}

/** Stamps "a tab is open right now" for the proxy's idle logout (see rememberMe.ts). Renders nothing. */
export default function SessionHeartbeat() {
  useEffect(() => {
    const stamp = () => {
      // Leaving for Maya fires visibilitychange; don't overwrite the away stamp with "now".
      if (readLastSeen() > Date.now()) return;
      writeLastSeen(Date.now());
    };
    stamp();
    const timer = setInterval(stamp, HEARTBEAT_MS);
    document.addEventListener("visibilitychange", stamp);
    window.addEventListener("focus", stamp);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", stamp);
      window.removeEventListener("focus", stamp);
    };
  }, []);

  return null;
}
