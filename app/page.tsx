"use client";

import { useState } from "react";

// Placeholder only. The real Discover UI comes in the frontend pass.
const TABS = ["Home", "Discover"] as const;

export default function Page() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Home");
  return (
    <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <section style={{ flex: 1, padding: 16 }}>{tab === "Discover" ? null : null}</section>
      <nav style={{ display: "flex", borderTop: "1px solid #ccc" }}>
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            aria-current={tab === t ? "page" : undefined}
            style={{ flex: 1, padding: 12, fontWeight: tab === t ? 700 : 400 }}
          >
            {t}
          </button>
        ))}
      </nav>
    </main>
  );
}
