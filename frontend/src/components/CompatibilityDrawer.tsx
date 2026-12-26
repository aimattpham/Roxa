"use client";

import React, { useEffect, useState } from "react";
import {
  CalendarHeart,
  Cpu,
  MessageCircleHeart,
  RefreshCw,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { roxaApi } from "@/lib/api";
import type {
  ActiveMode,
  CompatibilityResponse,
  Profile,
} from "@/lib/types";
import { Avatar } from "./Avatar";

interface CompatibilityDrawerProps {
  targetUserId: string | null;
  targetProfile?: Profile | null;
  viewerId: string;
  activeMode: ActiveMode;
  onClose: () => void;
  onSendHangoutInvite: (targetUserId: string, inviteText: string) => void;
}

export function CompatibilityDrawer({
  targetUserId,
  targetProfile,
  viewerId,
  activeMode,
  onClose,
  onSendHangoutInvite,
}: CompatibilityDrawerProps) {
  const [data, setData] = useState<CompatibilityResponse | null>(null);
  const [profile, setProfile] = useState<Profile | null>(targetProfile || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!targetUserId) return;
    let cancelled = false;
    async function load(force = false) {
      try {
        setLoading(true);
        setError(null);
        const [compatRes, personas] = await Promise.all([
          roxaApi.analyzeCompatibility(viewerId, targetUserId!, force),
          targetProfile
            ? Promise.resolve(null)
            : roxaApi.getPersonas(viewerId),
        ]);
        if (cancelled) return;
        setData(compatRes);
        if (targetProfile) {
          setProfile(targetProfile);
        } else if (personas) {
          setProfile(
            personas.find((p) => p.user_id === targetUserId) || null
          );
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to run AI Compatibility Agent"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load(false);
    return () => {
      cancelled = true;
    };
  }, [targetUserId, viewerId, targetProfile]);

  async function handleForceRefresh() {
    if (!targetUserId) return;
    try {
      setLoading(true);
      const fresh = await roxaApi.analyzeCompatibility(
        viewerId,
        targetUserId,
        true
      );
      setData(fresh);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  if (!targetUserId) return null;

  const isDating = activeMode === "dating";

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-espresso/70 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-label="Compatibility breakdown" className="animate-drawer-in flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-champagne/20 bg-smoked p-6 shadow-warm-lg">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2 rounded-full border border-ivory/10 bg-ivory/[0.04] px-3 py-1 text-xs font-semibold text-ivory-dim">
            <Sparkles className="h-3.5 w-3.5 text-coral-soft" />
            Compatibility Breakdown
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close compatibility breakdown"
            className="flex items-center gap-1 rounded-full border border-ivory/10 px-3 py-1.5 text-xs font-semibold text-taupe transition hover:bg-ivory/10 hover:text-ivory active:scale-95"
          >
            Close
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Profile Summary */}
        {profile && (
          <div className="mt-5 flex items-center gap-3.5 rounded-2xl border border-ivory/10 bg-ivory/[0.03] p-3.5">
            <Avatar
              src={profile.avatar_url}
              name={profile.display_name}
              online={profile.online}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <div className="font-display text-xl font-semibold text-ivory">
                {profile.display_name}, {profile.age}
              </div>
              <div className="text-xs text-taupe">
                {profile.neighborhood} • {profile.pronouns}
              </div>
              <div className="mt-1 truncate text-xs text-taupe-soft">
                {profile.looking_for}
              </div>
            </div>
          </div>
        )}

        {loading && !data ? (
          <div className="mt-8 space-y-4" aria-busy="true" aria-label="Loading compatibility breakdown">
            <div className="skeleton h-36 rounded-3xl" />
            <div className="skeleton h-24 rounded-3xl" />
            <div className="skeleton h-24 rounded-3xl" />
            <p className="text-center text-sm font-medium text-taupe">
              Reading your shared vibes…
            </p>
          </div>
        ) : error ? (
          <div role="alert" className="mt-6 rounded-3xl border border-coral/35 bg-coral/10 p-4 text-sm text-coral-pale">
            <p className="font-bold text-ivory">Couldn’t load compatibility</p>
            <p className="mt-1 text-xs leading-relaxed">{error}</p>
            <button
              type="button"
              onClick={handleForceRefresh}
              disabled={loading}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-coral px-4 py-2 text-xs font-bold text-ivory transition hover:bg-coral-soft active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Try again
            </button>
          </div>
        ) : data ? (
          <div className="mt-5 space-y-5">
            {/* Score Hero */}
            <div
              className={`rounded-3xl border p-5 ${
                isDating
                  ? "border-coral/30 bg-gradient-to-br from-coral/15 via-coral-deep/10 to-transparent"
                  : "border-champagne/30 bg-gradient-to-br from-champagne-deep/15 via-coral-deep/10 to-transparent"
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium uppercase tracking-wider text-taupe">
                    Calibrated Vibe Score
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-display text-5xl font-semibold text-ivory">
                      {data.report.vibe_score}%
                    </span>
                    <span className="text-xs text-taupe">
                      ({data.vector_score.toFixed(2)} Qdrant cosine)
                    </span>
                  </div>
                </div>
                <button
                  onClick={handleForceRefresh}
                  disabled={loading}
                  aria-label="Re-run compatibility analysis"
                  className="inline-flex items-center gap-1.5 rounded-full border border-ivory/10 bg-ivory/5 px-3 py-2 text-[11px] font-semibold text-taupe-soft transition hover:bg-ivory/10 active:scale-95 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                  Re-run
                </button>
              </div>
              <h3 className="mt-3 text-base font-bold leading-snug text-ivory">
                {data.report.headline}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-taupe-soft">
                {data.report.summary}
              </p>
              <div className="mt-5 space-y-3.5">
                {[
                  { label: "Overall vibe match", value: data.report.vibe_score },
                  { label: "Voice & taste similarity", value: Math.round(Math.min(1, Math.max(0, data.vector_score)) * 100) },
                ].map((bar) => (
                  <div key={bar.label}>
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span className="text-taupe-soft">{bar.label}</span>
                      <span className="text-champagne-soft">{bar.value}%</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ivory/10" role="progressbar" aria-valuenow={bar.value} aria-valuemin={0} aria-valuemax={100} aria-label={bar.label}>
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-coral-deep via-coral to-champagne transition-all duration-700"
                        style={{ width: `${Math.min(100, Math.max(0, bar.value))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Shared Hooks Evidence */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-taupe">
                Shared Vibes
              </h4>
              {data.report.shared_hooks.map((hook, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-ivory/[0.08] bg-ivory/[0.03] p-3.5"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-ivory">
                    <Zap className="h-3.5 w-3.5 text-champagne" />
                    {hook.theme}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-taupe">
                    {hook.evidence}
                  </p>
                </div>
              ))}
            </div>

            {/* Energy Dynamic */}
            <div className="rounded-2xl border border-ivory/[0.08] bg-ivory/[0.02] p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-taupe">
                Chemistry &amp; Energy Dynamic
              </div>
              <p className="mt-1 text-xs leading-relaxed text-ivory-dim">
                {data.report.energy_dynamic}
              </p>
            </div>

            {/* Suggested First IRL Hangout + 1-Click Send */}
            <div className="rounded-2xl border border-sage/25 bg-sage-deep/10 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sage-soft">
                <CalendarHeart className="h-4 w-4" />
                Suggested First IRL Hangout
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ivory">
                {data.report.suggested_first_hangout}
              </p>
              <button
                type="button"
                onClick={() =>
                  onSendHangoutInvite(
                    targetUserId,
                    `Hey! Roxa spotted our shared vibe — down to try this? ${data.report.suggested_first_hangout}`
                  )
                }
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-coral py-3.5 text-sm font-bold text-ivory shadow-coral transition hover:bg-coral-soft active:scale-[0.98]"
              >
                <MessageCircleHeart className="h-4 w-4" />
                Start Voice/Text Chat
              </button>
              <p className="mt-2 text-center text-[11px] text-taupe">
                Opens chat and sends this hangout plan as your opener.
              </p>
            </div>

            {/* Hybrid Routing Telemetry */}
            <div className="rounded-xl border border-ivory/[0.06] bg-espresso/40 p-3 text-[11px] text-taupe">
              <div className="flex items-center gap-1.5 font-medium text-taupe-soft">
                <Cpu className="h-3.5 w-3.5 text-champagne" />
                Observability &amp; Routing
              </div>
              {data.cached ? (
                <p className="mt-1">Served from Redis Compatibility Cache (0 ms LLM cost).</p>
              ) : (
                data.routing.map((r, idx) => (
                  <p key={idx} className="mt-1">
                    Node <span className="text-ivory-dim">{r.node}</span> •{" "}
                    <span className="text-champagne-soft">
                      {r.provider}/{r.model}
                    </span>{" "}
                    ({r.latency_ms} ms{r.fallback_used ? ", cloud fallback" : ""})
                  </p>
                ))
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
