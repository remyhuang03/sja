"use client";

import { useEffect, useReducer, useState } from "react";
import { APIError, useRequestJSON } from "@/lib/api";

const sessionEvent = "sja.account-session-changed";

export type Account = { email: string | null; available: boolean };

export function signalSessionChange() {
  window.dispatchEvent(new Event(sessionEvent));
  try {
    window.localStorage.setItem(sessionEvent, String(Date.now()));
  } catch {
    // Cross-tab notifications are optional when browser storage is disabled.
  }
}

export function jsonRequest(
  body: Record<string, unknown>,
  method: "POST" | "PATCH" = "POST",
): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

type Resource<T> =
  | { state: "loading" }
  | { state: "ready"; data: T }
  | { state: "error"; error: unknown };

export function useHistoryResource<T>(url: string) {
  const request = useRequestJSON();
  const [attempt, reload] = useReducer((value: number) => value + 1, 0);
  const [loaded, setLoaded] = useState<{
    url: string;
    attempt: number;
    result: Resource<T>;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    request<T>(url, {
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]),
    }).then(
      (data) => {
        if (!controller.signal.aborted)
          setLoaded({ url, attempt, result: { state: "ready", data } });
      },
      (error: unknown) => {
        if (!controller.signal.aborted)
          setLoaded({ url, attempt, result: { state: "error", error } });
      },
    );
    return () => controller.abort();
  }, [request, url, attempt]);

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === sessionEvent) reload();
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted && url.startsWith("/api/history")) reload();
    }
    window.addEventListener(sessionEvent, reload);
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener(sessionEvent, reload);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [url]);

  const result: Resource<T> =
    loaded?.url === url && loaded.attempt === attempt
      ? loaded.result
      : { state: "loading" };
  return { result, reload };
}

export function useAccount() {
  return useHistoryResource<Account>("/api/account");
}

export function hasStatus(error: unknown, status: number) {
  return error instanceof APIError && error.status === status;
}

export function requestMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
