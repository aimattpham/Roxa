"use client";

import React, { useState } from "react";
import { CalendarHeart, Captions, Sparkles, Video, X } from "lucide-react";
import { roxaApi } from "@/lib/api";
import type { ActiveMode, AppMode, PostKind, VibePost } from "@/lib/types";
import { MediaCaptureBar, type CapturedMediaPayload } from "./MediaCaptureBar";

interface PostComposerModalProps {
  open: boolean;
  onClose: () => void;
  viewerId: string;
  defaultMode: ActiveMode;
  onCreated: (post: VibePost) => void;
}

const HANGOUT_TIME_PRESETS = [
  "Tonight • 8:30 PM",
  "Tonight • 10:00 PM",
  "Tomorrow • 7:00 PM",
  "This Weekend",
];

const VIBE_TAG_PRESETS = [
  "Late-Night KBBQ",
  "Vinyl House",
  "Rooftop Drinks",
  "Espresso Walk",
  "Live DJ Set",
  "Tacos & Salsa",
];

export function PostComposerModal({
  open,
  onClose,
  viewerId,
  defaultMode,
  onCreated,
}: PostComposerModalProps) {
  const [kind, setKind] = useState<PostKind>("voice_vibe");
  const [mode, setMode] = useState<AppMode>(defaultMode === "dating" ? "dating" : "both");
  const [hangoutTime, setHangoutTime] = useState(HANGOUT_TIME_PRESETS[0]);
  const [selectedTags, setSelectedTags] = useState<string[]>(["Late-Night KBBQ", "Vinyl House"]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function toggleTag(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag].slice(0, 5)
    );
  }

  async function handlePublishVideo(payload: CapturedMediaPayload) {
    try {
      setSubmitting(true);
      setError(null);
      const caption = payload.transcript.trim();
      const created = await roxaApi.createPost(viewerId, {
        mode,
        kind,
        content: caption,
        vibe_tags: selectedTags.length > 0 ? selectedTags : ["Video Vibe"],
        voice_transcript: caption,
        hangout_title: kind === "hangout" ? caption.slice(0, 80) : null,
        location_name: kind === "hangout" ? "Local Spot" : null,
        hangout_time: kind === "hangout" ? hangoutTime : null,
        max_spots: kind === "hangout" ? 6 : null,
      });
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish video drop");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-espresso/75 p-4 backdrop-blur-md">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Record a video drop"
        className="glass-elevated animate-modal-in relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[2rem] p-6 sm:p-7"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-coral-pale">
              <Video className="h-3.5 w-3.5 text-coral-soft" />
              Video-Only Drop • Auto-Captions • Zero Typing
            </div>
            <h2 className="mt-0.5 font-display text-2xl font-semibold text-ivory">
              Record a Video Drop
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close composer"
            className="flex shrink-0 items-center gap-1 rounded-full border border-ivory/10 px-3 py-1.5 text-xs font-semibold text-taupe transition hover:bg-ivory/10 hover:text-ivory active:scale-95"
          >
            <X className="h-3.5 w-3.5" />
            Close
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {/* Video Drop Kind Selector */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "voice_vibe", label: "Video Vibe", icon: Video },
                { id: "hangout", label: "Video Hangout", icon: CalendarHeart },
                { id: "moment", label: "Video Moment", icon: Sparkles },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => setKind(opt.id)}
                  aria-pressed={kind === opt.id}
                  className={`flex items-center justify-center gap-1.5 rounded-full border py-2.5 text-xs font-bold transition active:scale-95 ${
                    kind === opt.id
                      ? "border-coral bg-coral text-ivory shadow-coral"
                      : "border-ivory/10 bg-ivory/[0.03] text-taupe hover:border-champagne/40 hover:text-ivory"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Visibility Mode */}
          <div className="flex items-center justify-between rounded-2xl border border-ivory/10 bg-espresso/30 px-3.5 py-2 text-xs">
            <span className="text-taupe">Show in feed:</span>
            <div className="flex gap-1.5">
              {(["both", "dating", "social"] as AppMode[]).map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setMode(m)}
                  className={`rounded-lg px-2.5 py-1 font-medium capitalize transition ${
                    mode === m
                      ? "bg-ivory/15 text-ivory"
                      : "text-taupe hover:text-ivory-dim"
                  }`}
                >
                  {m === "both" ? "Social + Dating" : m}
                </button>
              ))}
            </div>
          </div>

          {/* Hangout Time Tap Presets (No Typing) */}
          {kind === "hangout" && (
            <div className="space-y-2 rounded-2xl border border-ivory/10 bg-ivory/[0.02] p-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-champagne-soft">
                When (Tap to Select)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {HANGOUT_TIME_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setHangoutTime(preset)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      hangoutTime === preset
                        ? "border-coral bg-coral/20 text-ivory"
                        : "border-ivory/10 bg-espresso/40 text-taupe hover:text-ivory"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Vibe Tag Tap Chips (No Typing) */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-taupe-soft">
              <Captions className="h-3 w-3 text-champagne-soft" />
              Vibe Tags (Captions spell out automatically from your video)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {VIBE_TAG_PRESETS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      active
                        ? "border-champagne/45 bg-champagne/15 text-champagne-soft"
                        : "border-ivory/10 bg-ivory/[0.03] text-taupe hover:text-ivory"
                    }`}
                  >
                    #{tag}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-2xl border border-coral/35 bg-coral/10 px-3.5 py-2.5 text-xs font-medium text-coral-pale"
            >
              {error}
            </p>
          )}

          {/* Video-Default Recorder — Zero Typing */}
          <div className="rounded-2xl border border-ivory/10 bg-espresso/45 p-4">
            <MediaCaptureBar
              defaultMode="video"
              sending={submitting}
              contextLabel="Speak on camera — your words auto-caption on the video"
              fallbackPromptText={
                kind === "hangout"
                  ? `Heading out ${hangoutTime.toLowerCase()} for ${selectedTags[0] || "drinks & music"} — drop a voice or video reply if you're down to join.`
                  : `Quick video vibe check — obsessed with ${selectedTags[0] || "late-night music"} lately, tell me your go-to spot.`
              }
              onSend={handlePublishVideo}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
