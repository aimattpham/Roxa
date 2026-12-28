"use client";

import React, { useState } from "react";
import {
  Check,
  Compass,
  Copy,
  Flame,
  Heart,
  MessageCircleHeart,
  Mic,
  Plus,
  Smartphone,
  Sparkles,
  UserCircle2,
  Users,
  X,
} from "lucide-react";
import type { ActiveMode, Profile } from "@/lib/types";
import { Avatar } from "./Avatar";

export type NavTab = "feed" | "discover" | "chat" | "profile";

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
    { id: "discover", label: "Discover", icon: Sparkles },
    { id: "chat", label: "Matches", icon: MessageCircleHeart, badge: matchCount },
    { id: "feed", label: "Vibe Feed", icon: Compass },
    { id: "profile", label: "My Vibe", icon: UserCircle2 },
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
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col justify-between border-r border-white/[0.08] bg-[#07070C]/92 px-5 py-6 backdrop-blur-2xl lg:flex">
        <div className="space-y-6">
          {/* Brand Logo */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br shadow-lg ${
                  isDating
                    ? "from-rose-500 via-pink-500 to-fuchsia-600 shadow-rose-500/30"
                    : "from-cyan-400 via-sky-500 to-violet-600 shadow-cyan-500/30"
                }`}
              >
                <Flame className="h-5 w-5 text-white" />
              </div>
              <div>
                <div className="text-lg font-extrabold tracking-tight text-white">
                  Roxa
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {onlineCount} women online
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileModalOpen(true)}
              title="Open on iPhone or Android"
              className="rounded-xl border border-white/10 bg-white/[0.04] p-2 text-zinc-300 transition hover:bg-white/10 hover:text-white"
            >
              <Smartphone className="h-4 w-4" />
            </button>
          </div>

          {/* Dating / Social Mode Toggle */}
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1">
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => onModeChange("dating")}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all ${
                  isDating
                    ? "bg-gradient-to-r from-rose-500 to-fuchsia-600 text-white shadow-md shadow-rose-500/25"
                    : "text-zinc-400 hover:text-zinc-200"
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
                    ? "bg-gradient-to-r from-cyan-500 to-violet-600 text-white shadow-md shadow-cyan-500/25"
                    : "text-zinc-400 hover:text-zinc-200"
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
                  className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-sm font-semibold transition-all ${
                    active
                      ? "border border-white/15 bg-white/[0.09] text-white shadow-sm"
                      : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`h-4 w-4 ${
                        active
                          ? isDating
                            ? "text-rose-400"
                            : "text-cyan-400"
                          : "text-zinc-400"
                      }`}
                    />
                    {item.label}
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        isDating
                          ? "bg-rose-500/25 text-rose-200"
                          : "bg-cyan-500/25 text-cyan-200"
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
              onClick={onOpenVoiceOnboarding}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-fuchsia-400/35 bg-gradient-to-r from-fuchsia-500/20 via-rose-500/15 to-cyan-500/15 py-3 text-xs font-bold text-white transition hover:border-fuchsia-300/60"
            >
              <Mic className="h-3.5 w-3.5 text-fuchsia-300" />
              Voice Vibe Interview
            </button>

            <button
              type="button"
              onClick={onOpenComposer}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-bold text-white shadow-lg transition hover:brightness-110 active:scale-[0.98] ${
                isDating
                  ? "bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-600 shadow-rose-500/25"
                  : "bg-gradient-to-r from-cyan-500 via-sky-500 to-violet-600 shadow-cyan-500/25"
              }`}
            >
              <Plus className="h-4 w-4" />
              Drop a Vibe or Plan
            </button>
          </div>
        </div>

        {/* Bottom Viewer Switcher */}
        <div className="space-y-2.5 border-t border-white/[0.08] pt-4">
          {viewer && (
            <div className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-2.5">
              <Avatar
                src={viewer.avatar_url}
                name={viewer.display_name}
                online={true}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-white">
                  {viewer.display_name}, {viewer.age}
                </div>
                <div className="truncate text-[11px] text-zinc-400">
                  {viewer.neighborhood}
                </div>
              </div>
            </div>
          )}

          {personas.length > 0 && (
            <select
              aria-label="Active profile"
              value={viewer?.user_id || ""}
              onChange={(e) => onSwitchPersona(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0E0E16] px-3 py-2 text-xs text-zinc-300 focus:border-rose-400 focus:outline-none"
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
      <header className="safe-top sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.08] bg-[#06060A]/85 px-4 pb-3 backdrop-blur-2xl lg:hidden">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br shadow-md ${
              isDating
                ? "from-rose-500 to-fuchsia-600 shadow-rose-500/25"
                : "from-cyan-400 to-violet-600 shadow-cyan-500/25"
            }`}
          >
            <Flame className="h-4 w-4 text-white" />
          </div>
          <div>
            <span className="text-base font-extrabold tracking-tight text-white">
              Roxa
            </span>
            <div className="flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {onlineCount} live
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-full border border-white/10 bg-white/[0.04] p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => onModeChange("dating")}
              className={`rounded-full px-3 py-1 transition ${
                isDating
                  ? "bg-gradient-to-r from-rose-500 to-fuchsia-600 text-white"
                  : "text-zinc-400"
              }`}
            >
              Dating
            </button>
            <button
              type="button"
              onClick={() => onModeChange("social")}
              className={`rounded-full px-3 py-1 transition ${
                !isDating
                  ? "bg-gradient-to-r from-cyan-500 to-violet-600 text-white"
                  : "text-zinc-400"
              }`}
            >
              Social
            </button>
          </div>
          <button
            type="button"
            onClick={() => setMobileModalOpen(true)}
            aria-label="Install on iPhone or Android"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-zinc-200"
          >
            <Smartphone className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Mobile Floating Frosted-Glass Bottom Bar (iOS & Android Safe Area) */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#08080F]/92 px-3 pt-2 backdrop-blur-2xl lg:hidden">
        <div className="mx-auto flex max-w-md items-center justify-around">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative flex flex-col items-center gap-1 rounded-2xl px-4 py-1.5 text-[11px] font-semibold transition ${
                  active ? "text-white" : "text-zinc-500"
                }`}
              >
                <Icon
                  className={`h-5 w-5 transition ${
                    active
                      ? isDating
                        ? "text-rose-400 scale-110"
                        : "text-cyan-400 scale-110"
                      : ""
                  }`}
                />
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute right-2 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white shadow">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Open on iPhone / Android PWA Install Modal */}
      {mobileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="glass-elevated w-full max-w-md rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Smartphone className="h-4 w-4 text-rose-400" />
                Install Roxa on iPhone &amp; Android
              </div>
              <button
                type="button"
                onClick={() => setMobileModalOpen(false)}
                className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-zinc-300">
              Connect your iPhone or Android to the same Wi-Fi network as your
              Mac, open the LAN URL shown in your Roxa launcher window, and add
              it to your Home Screen for a full-screen native app experience.
            </p>

            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-black/40 p-2.5">
              <code className="flex-1 truncate text-xs text-rose-300">
                {currentOrigin}
              </code>
              <button
                type="button"
                onClick={copyUrl}
                className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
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

            <div className="space-y-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5 text-xs text-zinc-300">
              <div>
                <span className="font-bold text-white">iOS (Safari):</span> Tap
                the Share button → <span className="text-rose-300">Add to Home Screen</span>.
              </div>
              <div>
                <span className="font-bold text-white">Android (Chrome):</span>{" "}
                Tap the menu (⋮) → <span className="text-cyan-300">Install App</span>.
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
