"use client";

import React, { useState } from "react";
import { CalendarHeart, Mic, Sparkles, Wand2, X } from "lucide-react";
import { roxaApi } from "@/lib/api";
import type { ActiveMode, AppMode, PostKind, VibePost } from "@/lib/types";

interface PostComposerModalProps {
  open: boolean;
  onClose: () => void;
  viewerId: string;
  defaultMode: ActiveMode;
  onCreated: (post: VibePost) => void;
}

export function PostComposerModal({
  open,
  onClose,
  viewerId,
  defaultMode,
  onCreated,
}: PostComposerModalProps) {
  const [kind, setKind] = useState<PostKind>("hangout");
  const [mode, setMode] = useState<AppMode>("both");
  const [content, setContent] = useState("");
  const [hangoutTitle, setHangoutTitle] = useState("");
  const [locationName, setLocationName] = useState("");
  const [hangoutTime, setHangoutTime] = useState("Tonight • 8:30 PM");
  const [maxSpots, setMaxSpots] = useState(6);
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [tagsInput, setTagsInput] = useState("Late-Night KBBQ, Vinyl House");
  const [autoTagInfo, setAutoTagInfo] = useState<string | null>(null);
  const [tagging, setTagging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleAutoTag() {
    const source = `${hangoutTitle} ${content} ${voiceTranscript}`.trim();
    if (source.length < 4) return;
    try {
      setTagging(true);
      const res = await roxaApi.suggestTags(viewerId, source);
      setTagsInput(res.suggestion.tags.join(", "));
      setAutoTagInfo(
        `${res.suggestion.vibe_energy} • routed via ${res.routing.provider} (${res.routing.task_tier})`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto-tag failed");
    } finally {
      setTagging(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    try {
      setSubmitting(true);
      setError(null);
      const tags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const created = await roxaApi.createPost(viewerId, {
        mode,
        kind,
        content: content.trim(),
        vibe_tags: tags,
        voice_transcript:
          kind === "voice_vibe"
            ? (voiceTranscript.trim() || content.trim())
            : null,
        hangout_title: kind === "hangout" ? hangoutTitle.trim() : null,
        location_name: kind === "hangout" ? locationName.trim() : null,
        hangout_time: kind === "hangout" ? hangoutTime.trim() : null,
        max_spots: kind === "hangout" ? maxSpots : null,
      });
      onCreated(created);
      setContent("");
      setHangoutTitle("");
      setVoiceTranscript("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish post");
    } finally {
      setSubmitting(false);
    }
  }

  const isDating = defaultMode === "dating";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-espresso/75 p-4 backdrop-blur-md">
      <div role="dialog" aria-modal="true" aria-label="New vibe or voice note" className="glass-elevated animate-modal-in relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[2rem] p-6 sm:p-7">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold text-ivory">
              New Vibe / Voice Note
            </h2>
            <p className="mt-1 text-xs text-taupe">Pick a kind, write it like you talk, publish. One tap.</p>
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

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Post Kind Selector */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "hangout", label: "Live Hangout", icon: CalendarHeart },
                { id: "voice_vibe", label: "Voice Vibe", icon: Mic },
                { id: "moment", label: "Moment", icon: Sparkles },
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

          {kind === "hangout" && (
            <div className="space-y-2.5 rounded-2xl border border-ivory/10 bg-ivory/[0.02] p-3.5">
              <input
                type="text"
                required
                placeholder="Plan title (e.g. Ice Skating Sunday, Late-Night KBBQ)"
                value={hangoutTitle}
                onChange={(e) => setHangoutTitle(e.target.value)}
                className="w-full rounded-xl border border-ivory/10 bg-espresso/40 px-3 py-2 text-sm text-ivory placeholder-taupe-dim focus:border-coral-soft focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Spot / Neighborhood"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  className="rounded-xl border border-ivory/10 bg-espresso/40 px-3 py-2 text-xs text-ivory placeholder-taupe-dim focus:border-coral-soft focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="When (e.g. Tonight • 9 PM)"
                  value={hangoutTime}
                  onChange={(e) => setHangoutTime(e.target.value)}
                  className="rounded-xl border border-ivory/10 bg-espresso/40 px-3 py-2 text-xs text-ivory placeholder-taupe-dim focus:border-coral-soft focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between text-xs text-taupe">
                <span>Max crew spots</span>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={maxSpots}
                  onChange={(e) => setMaxSpots(Number(e.target.value))}
                  className="w-20 rounded-lg border border-ivory/10 bg-espresso/40 px-2.5 py-1 text-right text-ivory"
                />
              </div>
            </div>
          )}

          {kind === "voice_vibe" && (
            <input
              type="text"
              placeholder="Spoken voice prompt script (auto-synthesizes 16 kHz WAV preview)"
              value={voiceTranscript}
              onChange={(e) => setVoiceTranscript(e.target.value)}
              className="w-full rounded-xl border border-coral-deep/30 bg-coral-deep/5 px-3.5 py-2.5 text-xs text-ivory placeholder-taupe focus:border-champagne focus:outline-none"
            />
          )}

          <textarea
            rows={3}
            required
            placeholder="What's the vibe? Be specific — real music, food, or plans beat generic bios..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full rounded-2xl border border-ivory/10 bg-espresso/40 p-3.5 text-sm text-ivory placeholder-taupe-dim focus:border-coral-soft focus:outline-none"
          />

          {/* AI Auto-Tagger (Hybrid Local Ollama -> Cloud Router) */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Vibe tags (comma separated)"
                className="flex-1 rounded-xl border border-ivory/10 bg-espresso/40 px-3 py-2 text-xs text-ivory-dim focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAutoTag}
                disabled={tagging || content.trim().length < 4}
                className="inline-flex items-center gap-1.5 rounded-xl border border-champagne/30 bg-champagne-deep/15 px-3 py-2 text-xs font-semibold text-champagne-soft transition hover:bg-champagne-deep/25 disabled:opacity-40"
              >
                <Wand2 className="h-3.5 w-3.5" />
                {tagging ? "Tagging..." : "AI Auto-Tag"}
              </button>
            </div>
            {autoTagInfo && (
              <p className="text-[11px] text-champagne-soft">✨ {autoTagInfo}</p>
            )}
          </div>

          {error && <p role="alert" className="rounded-2xl border border-coral/35 bg-coral/10 px-3.5 py-2.5 text-xs font-medium text-coral-pale">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-coral py-3.5 text-sm font-bold text-ivory shadow-coral transition hover:bg-coral-soft active:scale-[0.98] disabled:opacity-50"
          >
            {submitting ? "Publishing…" : "Publish to Vibe Feed"}
          </button>
        </form>
      </div>
    </div>
  );
}
