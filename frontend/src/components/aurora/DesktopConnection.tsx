"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { isDesktopRuntime } from "@/features/desktop/runtime";
import { getApiUrl } from "@/services/api";

export type ConnectionStatus = "online" | "reconnecting" | "offline";

const notice = "aurora-api-unavailable";
const PROBE_TIMEOUT_MS = 7000;
const QUICK_RETRY_MS = 2000;
const OFFLINE_RETRY_MS = 15000;
const ONLINE_RETRY_MS = 60000;
const MAX_CONSECUTIVE_FAILURES = 2;

export function startDesktopConnection(): () => void {
  const base = getApiUrl();
  let status: ConnectionStatus | undefined;
  let failures = 0;
  let inFlight: AbortController | undefined;
  let retryTimer: number | undefined;
  let disposed = false;

  function syncRootStatus(next: ConnectionStatus | undefined) {
    const root = document.documentElement;
    if (!root?.dataset) return;
    if (next) root.dataset.connectionStatus = next;
    else delete root.dataset.connectionStatus;
  }

  function setStatus(next: ConnectionStatus) {
    if (status === next) return;
    status = next;
    syncRootStatus(next);
    window.dispatchEvent(
      new CustomEvent("pareto:connection-status", { detail: { status: next } }),
    );
  }

  // Probe from the WebView so the check also exercises its origin and CORS policy.
  // Process health alone must never mark a document or a message as synchronized.
  async function probe(manual = false) {
    if (disposed || inFlight) return;
    window.clearTimeout(retryTimer);
    retryTimer = undefined;
    const request = new AbortController();
    inFlight = request;
    const timeout = window.setTimeout(() => request.abort(), PROBE_TIMEOUT_MS);
    try {
      const result = await fetch(base + "/health", {
        signal: request.signal,
        cache: "no-store",
        credentials: "omit",
      });
      if (!result.ok || (await result.json())?.status !== "ok") {
        throw new Error("API indisponível");
      }
      if (disposed) return;
      const recoveredFromOffline = status === "offline";
      failures = 0;
      if (recoveredFromOffline) {
        toast.dismiss(notice);
        toast.success("Conexão restabelecida", { duration: 3000 });
      }
      setStatus("online");
    } catch {
      if (disposed) return;
      failures += 1;
      if (failures >= MAX_CONSECUTIVE_FAILURES) {
        const alreadyOffline = status === "offline";
        setStatus("offline");
        if (!alreadyOffline || manual) {
          toast.warning("Não foi possível conectar ao servidor", {
            id: notice,
            description: "Confira a conexão com " + new URL(base, window.location.origin).host +
              ". Alterações pendentes podem estar apenas neste computador.",
            duration: 12000,
            action: { label: "Tentar de novo", onClick: () => void probe(true) },
          });
        }
      } else {
        setStatus("reconnecting");
      }
    } finally {
      window.clearTimeout(timeout);
      if (inFlight === request) inFlight = undefined;
      if (!disposed) {
        const delay = failures === 0
          ? ONLINE_RETRY_MS
          : failures >= MAX_CONSECUTIVE_FAILURES
            ? OFFLINE_RETRY_MS
            : QUICK_RETRY_MS;
        retryTimer = window.setTimeout(() => void probe(), delay);
      }
    }
  }

  const reconnect = () => {
    if (disposed || inFlight) return;
    void probe();
  };
  const onVisibilityChange = () => {
    if (document.visibilityState === "visible") reconnect();
  };

  void probe();
  window.addEventListener("online", reconnect);
  window.addEventListener("offline", reconnect);
  document.addEventListener("visibilitychange", onVisibilityChange);
  return () => {
    disposed = true;
    window.removeEventListener("online", reconnect);
    window.removeEventListener("offline", reconnect);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.clearTimeout(retryTimer);
    inFlight?.abort();
    syncRootStatus(undefined);
    if (status === "offline") toast.dismiss(notice);
  };
}

export function DesktopConnection() {
  useEffect(() => {
    if (!isDesktopRuntime()) return;
    return startDesktopConnection();
  }, []);

  return null;
}
