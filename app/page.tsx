"use client";

import { useState } from "react";
import { DiscoverView } from "@/components/DiscoverView";
import { type AppTab, TabBar } from "@/components/TabBar";

export default function Page() {
  const [activeTab, setActiveTab] = useState<AppTab>("Discover");

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-bg text-ink">
      <main className="flex-1 min-h-0 overflow-hidden">
        {activeTab === "Discover" ? <DiscoverView /> : null}
      </main>
      <TabBar activeTab={activeTab} onSelectTab={setActiveTab} />
    </div>
  );
}
