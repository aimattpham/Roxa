"use client";

import React, { useState } from "react";
import {
  CalendarClock,
  Check,
  ChevronRight,
  Compass,
  Copy,
  Flame,
  Heart,
  MessageCircleHeart,
  Mic,
  Plus,
  Smartphone,
  Users,
  X,
} from "lucide-react";
import type { ActiveMode, Profile } from "@/lib/types";
import { Avatar } from "./Avatar";

export type NavTab = "discover" | "social" | "matches" | "calls" | "profile";

interface NavigationShellProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  activeMode: ActiveMode;
  onModeChange: (mode: ActiveMode) => void;
  viewer: Profile | null;
  personas: Profile[];
  onSwitchPersona: (userId: string) => void;
  matchCount: number;
  onlineCount?: number;
  onOpenComposer: () => void;
  onOpenVoiceOnboarding: () => void;
}

export function NavigationShell({
  activeTab,
  onTabChange,
  activeMode,
  onModeChange,
  viewer,
  personas,
  onSwitchPersona,
  matchCount,
  onlineCount = 12,
  onOpenComposer,
  onOpenVoiceOnboarding,
}: NavigationShellProps) {
  const [mobileModalOpen, setMobileModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const isDating = activeMode === "dating";

  const currentOrigin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  const navItems: {
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: "discover", label: "Discover", icon: Compass },
    { id: "social", label: "Social", icon: Users },
    { id: "matches", label: "Matches", icon: MessageCircleHeart, badge: matchCount },
    { id: "calls", label: "Calls & Schedule", icon: CalendarClock },
  ];

  function copyUrl() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(currentOrigin).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <>
      {/* Desktop Luxury Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col justify-between border-r border-ivory/[0.08] bg-espresso/[0.92] px-5 py-6 backdrop-blur-2xl lg:flex">
        <div className="space-y-6">
          {/* Brand Logo */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br shadow-lg ${
                  isDating
                    ? "from-coral via-coral to-coral-deep shadow-coral/30"
                    : "from-champagne via-champagne-deep to-coral-deep shadow-champagne-deep/30"
                }`}
              >
                <Flame className="h-5 w-5 text-ivory" />
              </div>
              <div>
                <div className="font-display text-[22px] font-semibold tracking-wide text-ivory">
                  Roxa
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-sage-soft">
                  <span className="h-1.5 w-1.5 rounded-full bg-sage animate-pulse" />
                  {onlineCount} women online
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileModalOpen(true)}
              aria-label="Open Roxa on your phone"
              className="inline-flex items-center gap-1.5 rounded-full border border-ivory/10 bg-ivory/[0.04] px-3 py-1.5 text-[11px] font-semibold text-taupe-soft transition hover:border-champagne/40 hover:text-ivory active:scale-95"
            >
              <Smartphone className="h-3.5 w-3.5" />
              Phone
            </button>
          </div>

          {/* Dating / Social Mode Toggle */}
          <div className="rounded-2xl border border-ivory/[0.08] bg-ivory/[0.03] p-1">
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => onModeChange("dating")}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all ${
                  isDating
                    ? "bg-gradient-to-r from-coral to-coral-deep text-ivory shadow-md shadow-coral/25"
                    : "text-taupe hover:text-ivory-dim"
                }`}
              >
                <Heart className="h-3.5 w-3.5" />
                Dating
              </button>
              <button
                type="button"
                onClick={() => onModeChange("social")}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all ${
                  !isDating
                    ? "bg-gradient-to-r from-champagne-deep to-coral-deep text-ivory shadow-md shadow-champagne-deep/25"
                    : "text-taupe hover:text-ivory-dim"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Social
              </button>
            </div>
          </div>

          {/* Primary Navigation */}
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full items-center justify-between rounded-full px-4 py-3 text-sm font-semibold transition-all active:scale-[0.98] ${
                    active
                      ? "bg-coral text-ivory shadow-coral"
                      : "text-taupe hover:bg-ivory/[0.05] hover:text-ivory"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className={`h-[18px] w-[18px] ${active ? "text-ivory" : "text-champagne/80"}`} />
                    {item.label}
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        isDating
                          ? "bg-coral/25 text-coral-pale"
                          : "bg-champagne-deep/25 text-champagne-soft"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Primary Actions */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={onOpenComposer}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-coral py-3.5 text-sm font-bold text-ivory shadow-coral transition hover:bg-coral-soft active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              New Vibe / Voice Note
            </button>
            <button
              type="button"
              onClick={onOpenVoiceOnboarding}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-champagne/35 bg-champagne/[0.07] py-3 text-xs font-bold text-champagne-soft transition hover:border-champagne/60 hover:bg-champagne/[0.12] active:scale-[0.98]"
            >
              <Mic className="h-3.5 w-3.5" />
              Voice Vibe Interview
            </button>
          </div>
        </div>

        {/* Bottom Viewer Switcher */}
        <div className="space-y-2.5 border-t border-ivory/[0.08] pt-4">
          {viewer && (
            <button
              type="button"
              onClick={() => onTabChange("profile")}
              aria-label="Open my vibe profile"
              className={`flex w-full items-center gap-3 rounded-full border p-2.5 pr-3 text-left transition active:scale-[0.98] ${
                activeTab === "profile"
                  ? "border-coral/50 bg-coral/[0.12]"
                  : "border-ivory/[0.08] bg-ivory/[0.03] hover:border-champagne/35 hover:bg-ivory/[0.06]"
              }`}
            >
              <Avatar
                src={viewer.avatar_url}
                name={viewer.display_name}
                online={true}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-ivory">
                  {viewer.display_name}, {viewer.age}
                </div>
                <div className="truncate text-[11px] text-taupe">
                  {viewer.neighborhood} · My Vibe
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-taupe" />
            </button>
          )}

          {personas.length > 0 && (
            <select
              aria-label="Active profile"
              value={viewer?.user_id || ""}
              onChange={(e) => onSwitchPersona(e.target.value)}
              className="w-full rounded-xl border border-ivory/10 bg-[#1E1915] px-3 py-2 text-xs text-taupe-soft focus:border-coral-soft focus:outline-none"
            >
              {personas.map((p) => (
                <option key={p.user_id} value={p.user_id}>
                  {p.display_name} ({p.neighborhood})
                </option>
              ))}
            </select>
          )}
        </div>
      </aside>

      {/* Mobile & Tablet Safe-Area Top Header */}
      <header className="safe-top sticky top-0 z-30 flex items-center justify-between border-b border-ivory/[0.08] bg-[#0B0908]/85 px-4 pb-3 backdrop-blur-2xl lg:hidden">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br shadow-md ${
              isDating
                ? "from-coral to-coral-deep shadow-coral/25"
                : "from-champagne to-coral-deep shadow-champagne-deep/25"
            }`}
          >
            <Flame className="h-4 w-4 text-ivory" />
          </div>
          <div>
            <span className="text-base font-extrabold tracking-tight text-ivory">
              Roxa
            </span>
            <div className="flex items-center gap-1 text-[10px] font-semibold text-sage-soft">
              <span className="h-1.5 w-1.5 rounded-full bg-sage animate-pulse" />
              {onlineCount} live
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-full border border-ivory/10 bg-ivory/[0.04] p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => onModeChange("dating")}
              className={`rounded-full px-3 py-1 transition ${
                isDating
                  ? "bg-gradient-to-r from-coral to-coral-deep text-ivory"
                  : "text-taupe"
              }`}
            >
              Dating
            </button>
            <button
              type="button"
              onClick={() => onModeChange("social")}
              className={`rounded-full px-3 py-1 transition ${
                !isDating
                  ? "bg-gradient-to-r from-champagne-deep to-coral-deep text-ivory"
                  : "text-taupe"
              }`}
            >
              Social
            </button>
          </div>
          <button
            type="button"
            onClick={() => setMobileModalOpen(true)}
            aria-label="Install on iPhone or Android"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-ivory/10 bg-ivory/[0.05] text-ivory-dim"
          >
            <Smartphone className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Mobile Floating Frosted-Glass Bottom Bar (iOS & Android Safe Area) */}
      <nav aria-label="Primary" className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-ivory/10 bg-espresso/[0.92] px-2 pt-2 backdrop-blur-2xl lg:hidden">
        <div className="mx-auto flex max-w-md items-end justify-around">
          {navItems.slice(0, 2).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-col items-center gap-1 rounded-2xl px-3 py-1.5 text-[11px] font-semibold transition active:scale-95 ${
                  active ? "text-ivory" : "text-taupe-dim"
                }`}
              >
                <Icon className={`h-5 w-5 transition ${active ? "scale-110 text-coral-soft" : ""}`} />
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute right-2 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[9px] font-bold text-ivory shadow">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenComposer}
            aria-label="New vibe or voice note"
            className="-mt-5 flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full bg-coral text-ivory shadow-coral ring-4 ring-espresso transition hover:bg-coral-soft active:scale-95"
          >
            <Plus className="h-6 w-6" />
          </button>
          {navItems.slice(2).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-col items-center gap-1 rounded-2xl px-3 py-1.5 text-[11px] font-semibold transition active:scale-95 ${
                  active ? "text-ivory" : "text-taupe-dim"
                }`}
              >
                <Icon className={`h-5 w-5 transition ${active ? "scale-110 text-coral-soft" : ""}`} />
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute right-1 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[9px] font-bold text-ivory shadow">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onTabChange("profile")}
            aria-current={activeTab === "profile" ? "page" : undefined}
            className={`flex flex-col items-center gap-1 rounded-2xl px-3 py-1.5 text-[11px] font-semibold transition active:scale-95 ${
              activeTab === "profile" ? "text-ivory" : "text-taupe-dim"
            }`}
          >
            {viewer ? (
              <Avatar src={viewer.avatar_url} name={viewer.display_name} size="xs" />
            ) : (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-smoked-3 text-[10px]">Me</span>
            )}
            <span>My Vibe</span>
          </button>
        </div>
      </nav>

      {/* Open on iPhone / Android PWA Install Modal */}
      {mobileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-espresso/75 p-4 backdrop-blur-md">
          <div role="dialog" aria-modal="true" aria-label="Install Roxa on your phone" className="glass-elevated animate-modal-in w-full max-w-md rounded-[2rem] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-ivory">
                <Smartphone className="h-4 w-4 text-coral-soft" />
                Install Roxa on iPhone &amp; Android
              </div>
              <button
                type="button"
                onClick={() => setMobileModalOpen(false)}
                className="rounded-full p-1.5 text-taupe hover:bg-ivory/10 hover:text-ivory"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-taupe-soft">
              Connect your iPhone or Android to the same Wi-Fi network as your
              Mac, open the LAN URL shown in your Roxa launcher window, and add
              it to your Home Screen for a full-screen native app experience.
            </p>

            <div className="flex items-center gap-2 rounded-2xl border border-ivory/10 bg-espresso/40 p-2.5">
              <code className="flex-1 truncate text-xs text-coral-pale">
                {currentOrigin}
              </code>
              <button
                type="button"
                onClick={copyUrl}
                className="inline-flex items-center gap-1 rounded-xl bg-ivory/10 px-3 py-1.5 text-xs font-semibold text-ivory hover:bg-ivory/20"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-sage" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>

            <div className="space-y-2 rounded-2xl border border-ivory/[0.08] bg-ivory/[0.03] p-3.5 text-xs text-taupe-soft">
              <div>
                <span className="font-bold text-ivory">iOS (Safari):</span> Tap
                the Share button → <span className="text-coral-pale">Add to Home Screen</span>.
              </div>
              <div>
                <span className="font-bold text-ivory">Android (Chrome):</span>{" "}
                Tap the menu (⋮) → <span className="text-champagne-soft">Install App</span>.
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
