"use client";

import { getSession, signOut } from "next-auth/react";
import { toast } from "sonner";

let inFlight: Promise<boolean> | null = null;
let lastRecoveredAt = 0;

/** A second rejection this soon after a "successful" recovery means the token is dead for good. */
const RECOVERY_COOLDOWN_MS = 30_000;

function endSession() {
  toast.error("Your session has expired. Please sign in again.", { id: "session-expired" });
  void signOut({ redirectTo: "/login" });
}

/**
 * The backend rejected our token. Reading the session runs the server's jwt callback, which renews the
 * backend token when it can and clears the session when it can't. Resolves `true` when it's worth retrying;
 * otherwise the driver is signed out (or is offline, in which case we leave them be).
 * Concurrent callers share one attempt, so a burst of 401s triggers a single renewal.
 */
export function recoverSession(): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return Promise.resolve(false);

  inFlight ??= (async () => {
    if (Date.now() - lastRecoveredAt < RECOVERY_COOLDOWN_MS) {
      endSession();
      return false;
    }
    const session = await getSession();
    if (!session) {
      endSession();
      return false;
    }
    lastRecoveredAt = Date.now();
    return true;
  })().finally(() => {
    inFlight = null;
  });

  return inFlight;
}
