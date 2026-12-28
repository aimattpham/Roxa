"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  BadgeCheck,
  Briefcase,
  Captions,
  ChevronLeft,
  ChevronRight,
  Flame,
  Heart,
  LayoutGrid,
  MapPin,
  Mic,
  Pause,
  Play,
  Ruler,
  Sparkles,
  SquareStack,
  Video,
  X,
} from "lucide-react";
import { roxaApi } from "@/lib/api";
import type { ActiveMode, DiscoverCandidate } from "@/lib/types";
import { MediaCaptureBar, type CapturedMediaPayload } from "./MediaCaptureBar";

interface DiscoveryViewProps {
  candidates: DiscoverCandidate[];
  viewerId: string;
  activeMode: ActiveMode;
  antiScrollPolicy?: string | null;
  onSparkAndChat: (
    targetUserId: string,
    introText?: string,
    messageKind?: "video_note" | "voice_note"
  ) => Promise<void>;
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
  onSparkAndChat: (
    targetUserId: string,
    introText?: string,
    messageKind?: "video_note" | "voice_note"
  ) => Promise<void>;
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
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyTargetLabel, setReplyTargetLabel] = useState<string>("profile video");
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

  async function handleSpark() {
    setSparking(true);
    try { await onSparkAndChat(profile.user_id); } finally { setSparking(false); }
  }

  async function handleProfileReply(payload: CapturedMediaPayload) {
    setSparking(true);
    try {
      await onSparkAndChat(profile.user_id, payload.transcript, payload.kind);
      setReplyOpen(false);
    } finally {
      setSparking(false);
    }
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
        className={`relative w-full overflow-hidden bg-espresso select-none ${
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
                    ? "bg-ivory shadow-[0_0_8px_rgba(246,240,230,0.8)]"
                    : "bg-ivory/30 hover:bg-ivory/55"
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
              className="absolute left-3 top-1/2 z-20 hidden -translate-y-1/2 rounded-full bg-espresso/45 p-1.5 text-ivory/90 backdrop-blur-md transition hover:bg-espresso/75 sm:flex opacity-0 group-hover:opacity-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={nextPhoto}
              className="absolute right-3 top-1/2 z-20 hidden -translate-y-1/2 rounded-full bg-espresso/45 p-1.5 text-ivory/90 backdrop-blur-md transition hover:bg-espresso/75 sm:flex opacity-0 group-hover:opacity-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        )}

        {/* Top Badges: Online + Match Score */}
        <div className="pointer-events-none absolute inset-x-4 top-7 z-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {profile.online && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sage/35 bg-espresso/55 px-2.5 py-1 text-[11px] font-semibold text-sage-soft backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-sage animate-pulse" />
                Active Now
              </span>
            )}
            {profile.intent && (
              <span className="hidden sm:inline-flex items-center rounded-full border border-ivory/15 bg-espresso/50 px-2.5 py-1 text-[11px] font-medium text-ivory backdrop-blur-md">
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
            aria-label={`Inspect compatibility, ${item.vibe_score} percent vibe match`}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-champagne/40 bg-espresso/60 py-1 pl-1 pr-3 text-xs font-bold text-ivory shadow-warm backdrop-blur-md transition hover:border-champagne/70 hover:bg-espresso/80 active:scale-95"
          >
            <span className="relative flex h-9 w-9 items-center justify-center">
              <svg viewBox="0 0 36 36" className="h-9 w-9 -rotate-90" aria-hidden="true">
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(246,240,230,0.16)" strokeWidth="3" />
                <circle
                  cx="18" cy="18" r="15.5" fill="none" stroke="#EB5E47" strokeWidth="3" strokeLinecap="round"
                  strokeDasharray={`${(Math.min(100, Math.max(0, item.vibe_score)) / 100) * 97.4} 97.4`}
                />
              </svg>
              <span className="absolute text-[10px] font-extrabold">{item.vibe_score}</span>
            </span>
            % Vibe Match
          </button>
        </div>

        {/* Bottom Editorial Gradient + Identity + Playable Voice Intro */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#120F0D] via-[#120F0D]/75 to-transparent" />

        <div className="absolute inset-x-0 bottom-0 z-20 p-5">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate font-display text-[28px] font-semibold leading-tight text-ivory drop-shadow">
                  {profile.display_name}, {profile.age}
                </h3>
                {profile.is_verified && (
                  <BadgeCheck className="h-5 w-5 shrink-0 text-champagne drop-shadow" />
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ivory-dim/90">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-coral-soft" />
                  {profile.neighborhood}
                </span>
                {profile.occupation && (
                  <span className="inline-flex items-center gap-1">
                    <Briefcase className="h-3 w-3 text-taupe-soft" />
                    {profile.occupation}
                  </span>
                )}
                {profile.height && (
                  <span className="inline-flex items-center gap-1 text-taupe-soft">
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
              aria-label={playingIntro ? "Pause voice intro" : "Play voice intro"}
              className={`pointer-events-auto flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold backdrop-blur-xl transition active:scale-95 ${
                playingIntro
                  ? "border-coral-soft/60 bg-coral/35 text-ivory shadow-lg shadow-coral/30"
                  : "border-ivory/20 bg-ivory/[0.12] text-ivory hover:bg-ivory/20"
              }`}
            >
              {playingIntro ? (
                <Pause className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
              <span className="flex h-4 items-center gap-[3px]" aria-hidden="true">
                {[0.45, 0.8, 0.55, 1, 0.65, 0.9, 0.5].map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${h * 100}%`, animationDelay: `${i * 0.09}s` }}
                    className={`w-[3px] rounded-full ${playingIntro ? "animate-eq bg-coral-pale" : "bg-champagne-soft/80"}`}
                  />
                ))}
              </span>
              <span>{loadingIntro ? "Loading…" : playingIntro ? "Playing" : "Voice Intro"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Editorial Body Below Photo */}
      <div className="flex flex-1 flex-col justify-between space-y-4 p-5">
        <div className="space-y-3.5">
          {/* Video Intro Spelled-Out Captions */}
          {profile.voice_intro && (
            <div className="rounded-2xl border border-coral-deep/20 bg-gradient-to-r from-coral-deep/[0.09] via-coral/[0.06] to-transparent px-3.5 py-2.5 text-left">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={toggleVoiceIntro}
                  className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-champagne-soft hover:text-ivory"
                >
                  <Captions className="h-3 w-3" />
                  Video Captions (Spelled Out)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTargetLabel(`${profile.display_name.split(" ")[0]}'s video intro`);
                    setReplyOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-champagne/35 bg-champagne/10 px-2.5 py-0.5 text-[10px] font-bold text-champagne-soft hover:bg-champagne/20"
                >
                  <Mic className="h-2.5 w-2.5" />
                  Voice Reply
                </button>
              </div>
              <p className="mt-1 text-xs italic leading-relaxed text-ivory-dim">
                &ldquo;{profile.voice_intro}&rdquo;
              </p>
            </div>
          )}

          {/* Featured Video Prompt (Captions + Voice-Default Reply) */}
          {profile.vibe_prompts?.[0] && (
            <div className="rounded-2xl border border-ivory/[0.07] bg-ivory/[0.025] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-coral-pale/90">
                  {profile.vibe_prompts[0].question}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTargetLabel(profile.vibe_prompts[0].question);
                    setReplyOpen(true);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-ivory/15 bg-ivory/[0.06] px-2.5 py-0.5 text-[10px] font-bold text-ivory-dim hover:border-champagne/40 hover:text-champagne-soft"
                >
                  <Mic className="h-2.5 w-2.5" />
                  Reply
                </button>
              </div>
              <p className="mt-1 text-xs italic font-medium leading-relaxed text-ivory">
                &ldquo;{profile.vibe_prompts[0].answer}&rdquo;
              </p>
            </div>
          )}

          {/* Inline Profile Reply Recorder: VOICE DEFAULT, VIDEO OPTION, ZERO TYPING */}
          {replyOpen && (
            <div className="rounded-2xl border border-champagne/35 bg-espresso/75 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-champagne-soft">
                  Respond to {replyTargetLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setReplyOpen(false)}
                  className="text-[10px] font-semibold text-taupe hover:text-ivory"
                >
                  Cancel
                </button>
              </div>
              <MediaCaptureBar
                defaultMode="voice"
                compact
                sending={sparking}
                contextLabel="Voice-only default • Video option • No typing"
                fallbackPromptText={`Hey ${profile.display_name.split(" ")[0]}, had to respond to your ${replyTargetLabel.toLowerCase()} — your vibe is elite.`}
                onSend={handleProfileReply}
              />
            </div>
          )}

          {/* Dual-Vector Mutual Chemistry Meter */}
          <div className="rounded-2xl border border-ivory/[0.06] bg-espresso/30 p-3">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-taupe">
              <span>Dual-Vector Chemistry</span>
              <span className="text-ivory-dim">
                You → Her {myToTheir}% • Her → You {theirToMy}%
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="h-1.5 overflow-hidden rounded-full bg-ivory/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-coral to-champagne"
                  style={{ width: `${Math.min(100, Math.max(40, myToTheir))}%` }}
                />
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-ivory/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-champagne to-champagne"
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
                      ? "border border-coral-soft/40 bg-coral/15 text-coral-pale"
                      : "border border-ivory/[0.08] bg-ivory/[0.03] text-taupe-soft"
                  }`}
                >
                  {shared ? "✦ " : "#"}
                  {tag}
                </span>
              );
            })}
          </div>
        </div>

        {/* Bottom action bar: every action labeled, one coral primary */}
        <div className="grid grid-cols-2 items-stretch gap-2 pt-2">
          <button
            type="button"
            onClick={() => onPass(profile.user_id)}
            aria-label={`Pass on ${profile.display_name}`}
            className="flex h-12 items-center justify-center gap-1.5 rounded-full border border-ivory/[0.12] bg-ivory/[0.04] px-4 text-xs font-semibold text-taupe transition hover:border-ivory/25 hover:bg-ivory/10 hover:text-ivory active:scale-95"
          >
            <X className="h-4 w-4" />
            Pass
          </button>
          <button
            type="button"
            onClick={() => onOpenCompatibility(profile.user_id)}
            aria-label={`Inspect compatibility with ${profile.display_name}`}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-champagne/30 bg-champagne/[0.06] px-4 text-xs font-semibold text-champagne-soft transition hover:border-champagne/55 hover:bg-champagne/[0.12] active:scale-95 sm:flex"
          >
            <Sparkles className="h-4 w-4" />
            Compatibility
          </button>
          <button
            type="button"
            onClick={() => {
              setReplyTargetLabel(`${profile.display_name.split(" ")[0]}'s profile`);
              setReplyOpen((v) => !v);
            }}
            aria-label={`Reply to ${profile.display_name} with voice or video`}
            className="flex h-12 items-center justify-center gap-1.5 rounded-full border border-champagne/40 bg-champagne/[0.1] px-3 text-xs font-bold text-champagne-soft transition hover:bg-champagne/[0.18] active:scale-95"
          >
            <Mic className="h-4 w-4" />
            Voice / Video Reply
          </button>
          <button
            type="button"
            onClick={handleSpark}
            disabled={sparking}
            aria-label={`Match and start video chat with ${profile.display_name}`}
            className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-coral px-2 text-sm font-bold text-ivory shadow-coral transition hover:bg-coral-soft active:scale-[0.97] disabled:opacity-60"
          >
            {sparking ? (
              <>
                <Heart className="h-4 w-4 animate-ping fill-current" />
                Matching…
              </>
            ) : (
              <>
                <Video className="h-4 w-4" />
                Match &amp; Video
              </>
            )}
          </button>
        </div>
        <p className="text-center text-[11px] text-taupe-dim sm:hidden">
          Tap the % Vibe Match ring to inspect compatibility.
        </p>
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
            ? "border-coral/25 bg-gradient-to-br from-coral/15 via-coral-deep/10 to-[#151210]"
            : "border-champagne/25 bg-gradient-to-br from-champagne-deep/15 via-coral-deep/10 to-[#151210]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-ivory/10 bg-espresso/30 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-coral-pale">
              <Flame className="h-3.5 w-3.5 text-coral-soft" />
              {filtered.length} Curated{" "}
              {isDating ? "High-Chemistry Women" : "Local Vibes"} • Live Voice Intros
            </div>
            <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-ivory sm:text-3xl">
              {isDating ? "Tonight's Chemistry Slate" : "Discover Your Crew"}
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-taupe-soft sm:text-sm">
              Tap any photo to flip galleries, hit{" "}
              <span className="font-semibold text-ivory">Voice</span> to hear her intro,
              or hit <span className="font-semibold text-ivory">Match &amp; Chat</span> to
              jump straight into a live conversation.
            </p>
          </div>

          {/* Layout Mode Switcher + Voice DNA */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-2xl border border-ivory/10 bg-espresso/40 p-1">
              <button
                type="button"
                onClick={() => setViewLayout("grid")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  viewLayout === "grid"
                    ? "bg-ivory text-espresso shadow"
                    : "text-taupe hover:text-ivory"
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
                    ? "bg-ivory text-espresso shadow"
                    : "text-taupe hover:text-ivory"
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
                className="inline-flex items-center gap-1.5 rounded-2xl border border-ivory/15 bg-ivory/[0.08] px-3.5 py-2 text-xs font-semibold text-ivory backdrop-blur transition hover:bg-ivory/15"
              >
                <Sparkles className="h-3.5 w-3.5 text-champagne-soft" />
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
                    ? "border-ivory/30 bg-ivory text-espresso shadow"
                    : "border-ivory/10 bg-espresso/30 text-taupe-soft hover:border-ivory/25 hover:text-ivory"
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
              className="shrink-0 rounded-full border border-champagne/30 bg-champagne-deep/15 px-3.5 py-1.5 text-xs font-semibold text-champagne-soft hover:bg-champagne-deep/25"
            >
              Restore {passedIds.size} Passed
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="luxury-card flex flex-col items-center justify-center rounded-[2rem] p-12 text-center">
          <Sparkles className="h-8 w-8 text-coral-soft" />
          <h3 className="mt-3 text-lg font-bold text-ivory">
            You&apos;ve seen everyone in this filter
          </h3>
          <p className="mt-1 text-xs text-taupe">
            Switch back to All Vibes or restore passed profiles to keep exploring.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter("all");
              setPassedIds(new Set());
            }}
            className="mt-4 rounded-2xl bg-ivory px-5 py-2.5 text-xs font-bold text-espresso hover:bg-ivory-dim"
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
                className="inline-flex items-center gap-1.5 rounded-2xl border border-ivory/10 bg-ivory/[0.05] px-4 py-2 text-xs font-semibold text-ivory-dim hover:bg-ivory/10"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>
              <span className="text-xs font-medium text-taupe">
                {(deckIndex % filtered.length) + 1} / {filtered.length}
              </span>
              <button
                type="button"
                onClick={() => setDeckIndex((i) => (i + 1) % filtered.length)}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-ivory/10 bg-ivory/[0.05] px-4 py-2 text-xs font-semibold text-ivory-dim hover:bg-ivory/10"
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
