import { LayoutDashboard, Mic, Settings, User, Wifi, WifiOff } from "lucide-react";
import type { NavTab } from "../types";

interface NavbarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isOnline: boolean;
  liveActive: boolean;
  pendingCount: number;
}

const NAV_ITEMS: { id: NavTab; label: string; Icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { id: "playground", label: "Playground", Icon: Mic },
  { id: "settings", label: "Settings", Icon: Settings },
  { id: "account", label: "Account", Icon: User },
];

export function Navbar({
  activeTab,
  onSelectTab,
  isOnline,
  liveActive,
  pendingCount,
}: NavbarProps) {
  return (
    <>
      {/* Desktop & Tablet Top Header Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E6DFD3] bg-[#FFFDF9]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => onSelectTab("playground")}
            className="flex items-center gap-3 text-left transition-opacity hover:opacity-85"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#5B7355] text-[#FFFDF9] shadow-sm">
              <span className="text-sm font-extrabold tracking-tight">WIT</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-[#243023]">
                  What Is This?
                </span>
                <span className="rounded-full bg-[#EBF1E8] px-2 py-0.5 text-[11px] font-semibold text-[#5B7355]">
                  Hybrid AI
                </span>
              </div>
              <p className="text-xs text-[#5F6B5D]">
                Voice-First Visual Field Companion
              </p>
            </div>
          </button>

          {/* Web Top Navigation Buttons */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1.5 rounded-2xl border border-[#E6DFD3] bg-[#F7F4EE] p-1 md:flex"
          >
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  className={`relative flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                    active
                      ? id === "playground"
                        ? "bg-[#C86446] text-[#FFFDF9] shadow-sm"
                        : "bg-[#5B7355] text-[#FFFDF9] shadow-sm"
                      : "text-[#5F6B5D] hover:bg-[#FFFDF9] hover:text-[#243023]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                  {id === "dashboard" && pendingCount > 0 && (
                    <span className="ml-0.5 rounded-full bg-[#C86446] px-1.5 py-0.5 text-[10px] font-bold text-[#FFFDF9]">
                      {pendingCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Status Pill */}
          <div className="flex items-center gap-2">
            {liveActive && (
              <span className="flex items-center gap-1.5 rounded-full bg-[#F8EAE4] px-3 py-1 text-xs font-semibold text-[#C86446]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#C86446]" />
                Live Voice
              </span>
            )}
            <span
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                isOnline
                  ? "bg-[#EBF1E8] text-[#5B7355]"
                  : "bg-[#F8EAE4] text-[#C86446]"
              }`}
            >
              {isOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Online · Hybrid</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Offline · Local</span>
                </>
              )}
            </span>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-[#E6DFD3] bg-[#FFFDF9]/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            const isPlayground = id === "playground";
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-2xl py-2 text-[11px] font-semibold transition-all ${
                  active
                    ? isPlayground
                      ? "bg-[#F8EAE4] text-[#C86446]"
                      : "bg-[#EBF1E8] text-[#5B7355]"
                    : "text-[#5F6B5D] active:bg-[#F7F4EE]"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${
                    isPlayground && active ? "text-[#C86446]" : ""
                  }`}
                />
                <span>{label}</span>
                {id === "dashboard" && pendingCount > 0 && (
                  <span className="absolute right-3 top-1.5 rounded-full bg-[#C86446] px-1.5 text-[9px] font-bold text-[#FFFDF9]">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
