import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, POLL_MS } from "@/lib/api";
import {
  playHandoffAlertSound,
  startHandoffAlertRing,
  stopHandoffAlertRing,
  unlockHandoffAlertSound,
} from "@/lib/handoff-alert-sound";
import type { InboxItem } from "@/lib/types";

/**
 * Continuous call-style pings while handoff invites are waiting.
 * Mounted once in the app shell so reps hear it on any page, not only on My alerts.
 */
export function useHandoffAlertSound(enabled: boolean): void {
  const inbox = useQuery({
    queryKey: ["inbox"],
    queryFn: () => api.get<InboxItem[]>("/handoffs/inbox"),
    enabled,
    refetchInterval: enabled ? POLL_MS : false,
  });

  const seenIds = useRef<Set<string>>(new Set());
  const primed = useRef(false);
  const unlockBound = useRef(false);

  useEffect(() => {
    if (!enabled || unlockBound.current) return;
    unlockBound.current = true;
    const unlock = () => unlockHandoffAlertSound();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || inbox.isLoading || inbox.isError) return;
    const invited = (inbox.data ?? []).filter((i) => i.status === "invited");
    const ids = new Set(invited.map((i) => i.id));

    if (!primed.current) {
      primed.current = true;
      seenIds.current = ids;
      if (invited.length > 0) startHandoffAlertRing();
      return;
    }

    let newInvite = false;
    for (const id of ids) {
      if (!seenIds.current.has(id)) newInvite = true;
    }
    seenIds.current = ids;

    if (invited.length > 0) {
      if (newInvite) playHandoffAlertSound();
      startHandoffAlertRing();
    } else {
      stopHandoffAlertRing();
    }
  }, [enabled, inbox.data, inbox.dataUpdatedAt, inbox.isLoading, inbox.isError]);

  useEffect(() => {
    if (!enabled) stopHandoffAlertRing();
    return () => stopHandoffAlertRing();
  }, [enabled]);
}