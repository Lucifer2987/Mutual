"use client";

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      const version = encodeURIComponent(process.env.NEXT_PUBLIC_SW_VERSION ?? "dev");
      void navigator.serviceWorker.register(`/sw.js?v=${version}`).catch(() => {
        // Ignore registration errors in unsupported/private contexts.
      });
    };

    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
    }
  }, []);

  return null;
}
