"use client";
import { useEffect } from "react";

export function useVisibleVisit(endpoint?: string) {
  useEffect(() => {
    if (!endpoint) return;
    const url = endpoint;
    let timer: number | undefined;
    let sent = false;
    function countVisible() {
      window.clearTimeout(timer);
      if (sent || document.visibilityState !== "visible") return;
      timer = window.setTimeout(() => {
        sent = true;
        void fetch(url, {
          method: "POST",
          credentials: "omit",
          keepalive: true,
          referrerPolicy: "no-referrer",
        }).catch(() => {});
      }, 1000);
    }
    countVisible();
    document.addEventListener("visibilitychange", countVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", countVisible);
    };
  }, [endpoint]);
}
