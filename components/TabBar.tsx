"use client";

import { Compass, Home } from "lucide-react";

export type AppTab = "Home" | "Discover";

interface TabBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const TABS: { id: AppTab; label: string; Icon: typeof Home }[] = [
  { id: "Home", label: "Home", Icon: Home },
  { id: "Discover", label: "Discover", Icon: Compass },
];

export function TabBar({ activeTab, onSelectTab }: TabBarProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="shrink-0 w-full bg-bg border-t-[3px] border-ink px-4 pt-2 pb-[max(0.625rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex max-w-md items-center justify-around gap-3">
        {TABS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? "page" : undefined}
              className={`nb-focus flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
                isActive
                  ? "bg-pink text-ink nb-border-sm nb-shadow-sm"
                  : "bg-transparent text-ink/75 hover:text-ink"
              }`}
            >
              <Icon className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
