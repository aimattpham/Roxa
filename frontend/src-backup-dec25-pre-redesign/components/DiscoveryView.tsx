"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  BadgeCheck,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Flame,
  Heart,
  LayoutGrid,
  MapPin,
  MessageCircleHeart,
  Pause,
  Play,
  Ruler,
  Sparkles,
  SquareStack,
  Volume2,
  X,
} from "lucide-react";
import { roxaApi } from "@/lib/api";
import type { ActiveMode, DiscoverCandidate } from "@/lib/types";

interface DiscoveryViewProps {
  candidates: DiscoverCandidate[];
  viewerId: string;
  activeMode: ActiveMode;
  antiScrollPolicy?: string | null;
  onSparkAndChat: (targetUserId: string) => void;
  onOpenCompatibility: (targetUserId: string) => void;
  onOpenVoiceOnboarding?: () => void;
}

type FilterKey = "all" | "online" | "Real chemistry" | "Spontaneous dates" | "Slow-burn romance" | "Something serious";

const FILTER_PILLS: { id: FilterKey; label: string }[] = [
  { id: "all", label: "All Vibes" },
  { id: "online", label: "Online Now" },
  { id: "Real chemistry", label: "Real Chemistry" },
  { id: "Spontaneous dates", label: "Spontaneous" },
  { id: "Slow-burn romance", label: "Slow-Burn" },
  { id: "Something serious", label: "Serious" },
];

function CandidateCard({
  item,
  viewerId,
  activeMode,
  spotlight = false,
  onSparkAndChat,
  onPass,
  onOpenCompatibility,
}: {
  item: DiscoverCandidate;
  viewerId: string;
  activeMode: ActiveMode;
  spotlight?: boolean;
  onSparkAndChat: (targetUserId: string) => void;
  onPass: (targetUserId: string) => void;
  onOpenCompatibility: (targetUserId: string) => void;
}) {
  const { profile } = item;
  const photos = useMemo(() => {
    const raw =
      profile.gallery_urls && profile.gallery_urls.length > 0
        ? profile.gallery_urls
        : [profile.avatar_url];
    return Array.from(new Set(raw.filter(Boolean)));
  }, [profile.gallery_urls, profile.avatar_url]);

  const [photoIdx, setPhotoIdx] = useState(0);
  const [playingIntro, setPlayingIntro] = useState(false);
  const [loadingIntro, setLoadingIntro] = useState(false);
  const [sparking, setSparking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const isDating = activeMode === "dating";
  const currentPhoto = photos[photoIdx % photos.length] || profile.avatar_url;

  function prevPhoto(e: React.MouseEvent) {
    e.stopPropagation();
    setPhotoIdx((i) => (i - 1 + photos.length) % photos.length);
  }

  function nextPhoto(e: React.MouseEvent) {
    e.stopPropagation();
    setPhotoIdx((i) => (i + 1) % photos.length);
  }

  async function toggleVoiceIntro(e: React.MouseEvent) {
    e.stopPropagation();
    if (playingIntro && audioRef.current) {
      audioRef.current.pause();
      setPlayingIntro(false);
      return;
    }
    try {
      setLoadingIntro(true);
      const preview = await roxaApi.getProfileVoiceIntro(
        viewerId,
        profile.user_id
      );
      const audio = new Audio(
        `data:audio/wav;base64,${preview.audio_wav_base64}`
      );
      audioRef.current = audio;
      audio.onended = () => setPlayingIntro(false);
      await audio.play();
      setPlayingIntro(true);
    } catch {
      setPlayingIntro(false);
    } finally {
      setLoadingIntro(false);
    }
  }

  function handleSpark() {
    setSparking(true);
    onSparkAndChat(profile.user_id);
    setTimeout(() => setSparking(false), 900);
  }

  const myToTheir = Math.round((item.my_desired_to_their_actual || 0.82) * 100);
  const theirToMy = Math.round((item.their_desired_to_my_actual || 0.8) * 100);

  return (
    <article
      className={`luxury-card group relative flex flex-col overflow-hidden rounded-[2rem] transition-all duration-300 ${
        spotlight ? "mx-auto w-full max-w-xl" : ""
      }`}
    >
      {/* Full-Bleed Editorial Photo Carousel */}
      <div
        className={`relative w-full overflow-hidden bg-zinc-950 select-none ${
          spotlight ? "aspect-[4/5] sm:aspect-[5/6]" : "aspect-[4/5]"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={currentPhoto}
          alt={`${profile.display_name} photo ${photoIdx + 1}`}
          className="h-full w-full object-cover object-center transition duration-500 group-hover:scale-[1.02]"
        />

        {/* Top Story Progress Bars */}
        {photos.length > 1 && (
          <div className="absolute inset-x-4 top-3 z-20 flex gap-1.5">
            {photos.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`View photo ${idx + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setPhotoIdx(idx);
                }}
                className={`h-1 flex-1 rounded-full transition-all ${
                  idx === photoIdx
                    ? "bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]"
                    : "bg-white/30 hover:bg-white/55"
                }`}
              />
            ))}
          </div>
        )}

        {/* Tap Zones for Instant Photo Flipping (Mobile + Desktop) */}
        {photos.length > 1 && (
          <>
            <button
              type="button"
              onClick={prevPhoto}
              aria-label="Previous photo"
              className="absolute inset-y-0 left-0 z-10 w-1/3 cursor-pointer focus:outline-none"
            />
            <button
              type="button"
              onClick={nextPhoto}
              aria-label="Next photo"
              className="absolute inset-y-0 right-0 z-10 w-1/3 cursor-pointer focus:outline-none"
            />
            <button
              type="button"
              onClick={prevPhoto}
              className="absolute left-3 top-1/2 z-20 hidden -translate-y-1/2 rounded-full bg-black/45 p-1.5 text-white/90 backdrop-blur-md transition hover:bg-black/75 sm:flex opacity-0 group-hover:opacity-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={nextPhoto}
              className="absolute right-3 top-1/2 z-20 hidden -translate-y-1/2 rounded-full bg-black/45 p-1.5 text-white/90 backdrop-blur-md transition hover:bg-black/75 sm:flex opacity-0 group-hover:opacity-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        )}

        {/* Top Badges: Online + Match Score */}
        <div className="pointer-events-none absolute inset-x-4 top-7 z-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {profile.online && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Active Now
              </span>
            )}
            {profile.intent && (
              <span className="hidden sm:inline-flex items-center rounded-full border border-white/15 bg-black/50 px-2.5 py-1 text-[11px] font-medium text-zinc-100 backdrop-blur-md">
                {profile.intent}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenCompatibility(profile.user_id);
            }}
            className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold backdrop-blur-md transition hover:scale-105 ${
              isDating
                ? "border-rose-400/50 bg-rose-500/30 text-white shadow-lg shadow-rose-950/50"
                : "border-cyan-400/50 bg-cyan-500/30 text-white shadow-lg shadow-cyan-950/50"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-200" />
            {item.vibe_score}% Vibe
          </button>
        </div>

        {/* Bottom Editorial Gradient + Identity + Playable Voice Intro */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#0B0B11] via-[#0B0B11]/75 to-transparent" />

        <div className="absolute inset-x-0 bottom-0 z-20 p-5">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate text-2xl font-extrabold tracking-tight text-white drop-shadow">
                  {profile.display_name}, {profile.age}
                </h3>
                {profile.is_verified && (
                  <BadgeCheck className="h-5 w-5 shrink-0 text-cyan-400 drop-shadow" />
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-200/90">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-rose-400" />
                  {profile.neighborhood}
                </span>
                {profile.occupation && (
                  <span className="inline-flex items-center gap-1">
                    <Briefcase className="h-3 w-3 text-zinc-300" />
                    {profile.occupation}
                  </span>
                )}
                {profile.height && (
                  <span className="inline-flex items-center gap-1 text-zinc-300">
                    <Ruler className="h-3 w-3" />
                    {profile.height}
                  </span>
                )}
              </div>
            </div>

            {/* Playable Voice Intro Pill */}
            <button
              type="button"
              onClick={toggleVoiceIntro}
              disabled={loadingIntro}
              title="Listen to her Voice Intro"
              className={`pointer-events-auto flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold backdrop-blur-xl transition active:scale-95 ${
                playingIntro
                  ? "border-rose-400/60 bg-rose-500/35 text-white shadow-lg shadow-rose-500/30"
                  : "border-white/20 bg-white/12 text-white hover:bg-white/20"
              }`}
            >
              {playingIntro ? (
                <>
                  <Pause className="h-3.5 w-3.5 fill-current" />
                  <span className="flex h-3 items-end gap-0.5">
                    <span className="w-0.5 h-full bg-rose-300 animate-eq" />
                    <span
                      className="w-0.5 h-2/3 bg-amber-200 animate-eq"
                      style={{ animationDelay: "0.15s" }}
                    />
                    <span
                      className="w-0.5 h-full bg-cyan-300 animate-eq"
                      style={{ animationDelay: "0.3s" }}
                    />
                  </span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{loadingIntro ? "..." : "Voice"}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Editorial Body Below Photo */}
      <div className="flex flex-1 flex-col justify-between space-y-4 p-5">
        <div className="space-y-3.5">
          {/* Voice Intro Transcript Quote */}
          {profile.voice_intro && (
            <button
              type="button"
              onClick={toggleVoiceIntro}
              className="w-full rounded-2xl border border-fuchsia-500/20 bg-gradient-to-r from-fuchsia-500/[0.09] via-rose-500/[0.06] to-transparent px-3.5 py-2.5 text-left transition hover:border-fuchsia-400/35"
            >
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-fuchsia-300">
                <Volume2 className="h-3 w-3" />
                Voice Intro
              </div>
              <p className="mt-1 text-xs italic leading-relaxed text-zinc-200">
                &ldquo;{profile.voice_intro}&rdquo;
              </p>
            </button>
          )}

          {/* Bio */}
          <p className="text-[13.5px] leading-relaxed text-zinc-300">
            {profile.bio}
          </p>

          {/* Featured Vibe Prompt */}
          {profile.vibe_prompts?.[0] && (
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300/90">
                {profile.vibe_prompts[0].question}
              </div>
              <p className="mt-1 text-xs font-medium leading-relaxed text-zinc-100">
                {profile.vibe_prompts[0].answer}
              </p>
            </div>
          )}

          {/* Dual-Vector Mutual Chemistry Meter */}
          <div className="rounded-2xl border border-white/[0.06] bg-black/30 p-3">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              <span>Dual-Vector Chemistry</span>
              <span className="text-zinc-200">
                You → Her {myToTheir}% • Her → You {theirToMy}%
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-400"
                  style={{ width: `${Math.min(100, Math.max(40, myToTheir))}%` }}
                />
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400"
                  style={{ width: `${Math.min(100, Math.max(40, theirToMy))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Vibe Tags */}
          <div className="flex flex-wrap gap-1.5">
            {profile.vibe_tags.slice(0, 5).map((tag) => {
              const shared = item.shared_tags
                .map((s) => s.toLowerCase())
                .includes(tag.toLowerCase());
              return (
                <span
                  key={tag}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                    shared
                      ? "border border-rose-400/40 bg-rose-500/15 text-rose-200"
                      : "border border-white/[0.08] bg-white/[0.03] text-zinc-300"
                  }`}
                >
                  {shared ? "✦ " : "#"}
                  {tag}
                </span>
              );
            })}
          </div>
        </div>

        {/* Tactile Bottom Action Dock */}
        <div className="flex items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => onPass(profile.user_id)}
            title="Pass"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-zinc-400 transition hover:border-white/20 hover:bg-white/10 hover:text-white active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => onOpenCompatibility(profile.user_id)}
            className="flex h-12 items-center justify-center gap-1.5 rounded-2xl border border-white/12 bg-white/[0.04] px-4 text-xs font-semibold text-zinc-200 transition hover:bg-white/10 active:scale-95"
          >
            <Sparkles className="h-4 w-4 text-amber-300" />
            Vibe DNA
          </button>

          <button
            type="button"
            onClick={handleSpark}
            disabled={sparking}
            className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-bold text-white shadow-xl transition active:scale-[0.98] ${
              isDating
                ? "bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-600 shadow-rose-500/25 hover:brightness-110"
                : "bg-gradient-to-r from-cyan-500 via-sky-500 to-violet-600 shadow-cyan-500/25 hover:brightness-110"
            }`}
          >
            {sparking ? (
              <>
                <Heart className="h-4 w-4 fill-current animate-ping" />
                Sparking...
              </>
            ) : (
              <>
                <MessageCircleHeart className="h-4 w-4" />
                Spark &amp; Chat
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

export function DiscoveryView({
  candidates,
  viewerId,
  activeMode,
  onSparkAndChat,
  onOpenCompatibility,
  onOpenVoiceOnboarding,
}: DiscoveryViewProps) {
  const [viewLayout, setViewLayout] = useState<"deck" | "grid">("grid");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [passedIds, setPassedIds] = useState<Set<string>>(new Set());
  const [deckIndex, setDeckIndex] = useState(0);

  const isDating = activeMode === "dating";

  const filtered = useMemo(() => {
    return candidates.filter((c) => {
      if (passedIds.has(c.profile.user_id)) return false;
      if (filter === "all") return true;
      if (filter === "online") return c.profile.online;
      return (c.profile.intent || "").toLowerCase() === filter.toLowerCase();
    });
  }, [candidates, passedIds, filter]);

  function handlePass(targetUserId: string) {
    setPassedIds((prev) => new Set(prev).add(targetUserId));
    void roxaApi.sparkUser(viewerId, targetUserId, activeMode, "pass").catch(() => {});
  }

  const activeDeckCard =
    filtered.length > 0 ? filtered[deckIndex % filtered.length] : null;

  return (
    <div className="space-y-5">
      {/* Luxury Header Banner */}
      <div
        className={`relative overflow-hidden rounded-[2rem] border p-5 sm:p-6 ${
          isDating
            ? "border-rose-500/25 bg-gradient-to-br from-rose-500/15 via-fuchsia-600/10 to-[#0C0C14]"
            : "border-cyan-400/25 bg-gradient-to-br from-cyan-500/15 via-violet-600/10 to-[#0C0C14]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-rose-200">
              <Flame className="h-3.5 w-3.5 text-rose-400" />
              {filtered.length} Curated{" "}
              {isDating ? "High-Chemistry Women" : "Local Vibes"} • Live Voice Intros
            </div>
            <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {isDating ? "Tonight's Chemistry Slate" : "Discover Your Crew"}
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-zinc-300 sm:text-sm">
              Tap any photo to flip galleries, hit{" "}
              <span className="font-semibold text-white">Voice</span> to hear her intro,
              or hit <span className="font-semibold text-white">Spark &amp; Chat</span> to
              jump straight into a live conversation.
            </p>
          </div>

          {/* Layout Mode Switcher + Voice DNA */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-2xl border border-white/10 bg-black/40 p-1">
              <button
                type="button"
                onClick={() => setViewLayout("grid")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  viewLayout === "grid"
                    ? "bg-white text-black shadow"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewLayout("deck")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  viewLayout === "deck"
                    ? "bg-white text-black shadow"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <SquareStack className="h-3.5 w-3.5" />
                Spotlight
              </button>
            </div>

            {onOpenVoiceOnboarding && (
              <button
                type="button"
                onClick={onOpenVoiceOnboarding}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.08] px-3.5 py-2 text-xs font-semibold text-white backdrop-blur transition hover:bg-white/15"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                Tune Vibe DNA
              </button>
            )}
          </div>
        </div>

        {/* Filter Chips */}
        <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto pb-1">
          {FILTER_PILLS.map((pill) => {
            const active = filter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setFilter(pill.id);
                  setDeckIndex(0);
                }}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-white/30 bg-white text-black shadow"
                    : "border-white/10 bg-black/30 text-zinc-300 hover:border-white/25 hover:text-white"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
          {passedIds.size > 0 && (
            <button
              type="button"
              onClick={() => setPassedIds(new Set())}
              className="shrink-0 rounded-full border border-amber-400/30 bg-amber-500/15 px-3.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              Restore {passedIds.size} Passed
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="luxury-card flex flex-col items-center justify-center rounded-[2rem] p-12 text-center">
          <Sparkles className="h-8 w-8 text-rose-400" />
          <h3 className="mt-3 text-lg font-bold text-white">
            You&apos;ve seen everyone in this filter
          </h3>
          <p className="mt-1 text-xs text-zinc-400">
            Switch back to All Vibes or restore passed profiles to keep exploring.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter("all");
              setPassedIds(new Set());
            }}
            className="mt-4 rounded-2xl bg-white px-5 py-2.5 text-xs font-bold text-black hover:bg-zinc-200"
          >
            Show All {candidates.length} Profiles
          </button>
        </div>
      ) : viewLayout === "deck" && activeDeckCard ? (
        /* Spotlight Single-Card Deck Mode */
        <div className="space-y-4">
          <CandidateCard
            key={activeDeckCard.profile.user_id}
            item={activeDeckCard}
            viewerId={viewerId}
            activeMode={activeMode}
            spotlight
            onSparkAndChat={onSparkAndChat}
            onPass={handlePass}
            onOpenCompatibility={onOpenCompatibility}
          />
          {filtered.length > 1 && (
            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() =>
                  setDeckIndex(
                    (i) => (i - 1 + filtered.length) % filtered.length
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>
              <span className="text-xs font-medium text-zinc-400">
                {(deckIndex % filtered.length) + 1} / {filtered.length}
              </span>
              <button
                type="button"
                onClick={() => setDeckIndex((i) => (i + 1) % filtered.length)}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Curated Multi-Column Editorial Grid */
        <div className="grid gap-5 sm:grid-cols-2">
          {filtered.map((item) => (
            <CandidateCard
              key={item.profile.user_id}
              item={item}
              viewerId={viewerId}
              activeMode={activeMode}
              onSparkAndChat={onSparkAndChat}
              onPass={handlePass}
              onOpenCompatibility={onOpenCompatibility}
            />
          ))}
        </div>
      )}
    </div>
  );
}
