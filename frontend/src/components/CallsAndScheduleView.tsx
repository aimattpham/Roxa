"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CalendarClock,
  Check,
  Clock,
  EyeOff,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  ShieldAlert,
  Sparkles,
  Users,
  Video,
  VideoOff,
  X,
  Zap,
} from "lucide-react";
import { platformApi, type ScheduledCallItem } from "@/lib/platformApi";
import type { MatchItem } from "@/lib/types";
import { Avatar } from "./Avatar";

interface CallsAndScheduleViewProps {
  viewerId: string;
  matches: MatchItem[];
  onToast: (msg: string) => void;
}

const PRESETS = [
  { id: "now", label: "Available Now", offsetHrs: 0.1, durationHrs: 1 },
  { id: "tonight", label: "This Evening", offsetHrs: 3, durationHrs: 2 },
  { id: "tomorrow_pm", label: "Tomorrow Afternoon", offsetHrs: 24, durationHrs: 2 },
  { id: "tomorrow_eve", label: "Tomorrow Evening", offsetHrs: 28, durationHrs: 2 },
  { id: "weekend", label: "This Weekend", offsetHrs: 48, durationHrs: 3 },
] as const;

export function CallsAndScheduleView({
  viewerId,
  matches,
  onToast,
}: CallsAndScheduleViewProps) {
  const tz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Los_Angeles"
      : "America/Los_Angeles";

  const [preset, setPreset] = useState<string>("tonight");
  const [callMode, setCallMode] = useState<"video" | "voice" | "either">("video");
  const [visibility, setVisibility] = useState<
    "nobody" | "all_matches" | "selected" | "all_except"
  >("selected");
  const [selectedMatchIds, setSelectedMatchIds] = useState<string[]>([]);
  const [scheduledCalls, setScheduledCalls] = useState<ScheduledCallItem[]>([]);
  const [overlaps, setOverlaps] = useState<
    Record<string, { start_utc: string; summary: string; call_mode: string }[]>
  >({});

  // Instant Chemistry & Live Call state
  const [chemMode, setChemMode] = useState<"video" | "voice" | "either">("either");
  const [chemMinutes, setChemMinutes] = useState<number>(30);
  const [chemActiveUntil, setChemActiveUntil] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<{
    callId: string;
    partnerName: string;
    mode: "voice" | "video";
    secondsLeft: number | null;
    muted: boolean;
    camOff: boolean;
    hideSelfView: boolean;
    blurBg: boolean;
  } | null>(null);
  const [postCallDecisionFor, setPostCallDecisionFor] = useState<string | null>(null);

  const loadSchedule = useCallback(async () => {
    try {
      const list = await platformApi.listScheduledCalls(viewerId);
      setScheduledCalls(list);
    } catch {
      /* ignore */
    }
  }, [viewerId]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  useEffect(() => {
    if (!activeCall || activeCall.secondsLeft === null) return;
    if (activeCall.secondsLeft <= 0) return;
    const t = setTimeout(() => {
      setActiveCall((prev) =>
        prev && prev.secondsLeft !== null
          ? { ...prev, secondsLeft: Math.max(0, prev.secondsLeft - 1) }
          : prev
      );
    }, 1000);
    return () => clearTimeout(t);
  }, [activeCall]);

  function toggleRecipient(uid: string) {
    setSelectedMatchIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  }

  async function publishAvailability() {
    const p = PRESETS.find((x) => x.id === preset) || PRESETS[1];
    const start = new Date(Date.now() + p.offsetHrs * 3600_000);
    const end = new Date(start.getTime() + p.durationHrs * 3600_000);
    try {
      const res = await platformApi.createAvailability(viewerId, {
        start_iso: start.toISOString(),
        end_iso: end.toISOString(),
        timezone: tz,
        call_mode: callMode,
        duration_minutes: 20,
        visibility,
        allowed_user_ids: visibility === "selected" ? selectedMatchIds : [],
        excluded_user_ids: visibility === "all_except" ? selectedMatchIds : [],
      });
      onToast(`Availability shared (${res.local_display}) — privacy: ${visibility}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not publish availability");
    }
  }

  async function checkOverlap(partnerId: string) {
    try {
      const res = await platformApi.findOverlaps(viewerId, partnerId, tz);
      setOverlaps((prev) => ({ ...prev, [partnerId]: res.overlaps }));
      if (res.overlaps.length === 0) {
        onToast("No overlapping shared window yet — you can still propose a time.");
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Overlap check unavailable");
    }
  }

  async function quickBook(partnerId: string, partnerName: string, mode: "voice" | "video") {
    const start = new Date(Date.now() + 3 * 3600_000);
    try {
      await platformApi.bookCall(viewerId, {
        partner_id: partnerId,
        start_iso: start.toISOString(),
        duration_minutes: 20,
        timezone: tz,
        call_mode: mode,
        notes: "20-min vibe check call",
      });
      onToast(`Requested 20-min ${mode} call with ${partnerName}`);
      loadSchedule();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not book call");
    }
  }

  async function handleStartInstantChemistry() {
    try {
      const res = await platformApi.setChemistryPresence(viewerId, chemMode, chemMinutes);
      setChemActiveUntil(res.expires_at);
      onToast(`Instant Chemistry ON (${chemMode}) for ${chemMinutes} minutes`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not update Instant Chemistry");
    }
  }

  async function launchLiveCall(
    partnerId: string,
    partnerName: string,
    mode: "voice" | "video",
    isChemistry: boolean
  ) {
    try {
      const res = await platformApi.startCall(viewerId, partnerId, mode, isChemistry);
      setActiveCall({
        callId: res.call_id,
        partnerName,
        mode,
        secondsLeft: res.duration_limit_sec,
        muted: false,
        camOff: mode === "voice",
        hideSelfView: false,
        blurBg: true,
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not start live call");
    }
  }

  async function finishLiveCall(emergency = false) {
    if (!activeCall) return;
    const cid = activeCall.callId;
    try {
      await platformApi.endCall(viewerId, cid, emergency);
    } catch {
      /* ignore */
    }
    setActiveCall(null);
    if (!emergency) {
      setPostCallDecisionFor(cid);
    } else {
      onToast("Emergency exit complete — camera and microphone released.");
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* 1. INSTANT CHEMISTRY MODE */}
      <section className="luxury-card rounded-[2rem] border border-coral/25 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-coral-pale">
              <Zap className="h-3.5 w-3.5 text-coral-soft" />
              Instant Chemistry · 3-Minute Live Vibe Checks
            </div>
            <h1 className="mt-1 font-display text-2xl font-semibold text-ivory">
              Calls &amp; Smart Scheduler
            </h1>
            <p className="mt-1 text-xs text-taupe">
              Skip endless back-and-forth. Share free windows privately or jump into a 3-minute voice/video chemistry call.
            </p>
          </div>
          {chemActiveUntil && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sage/40 bg-sage/15 px-3 py-1.5 text-xs font-bold text-sage-soft">
              <span className="h-2 w-2 rounded-full bg-sage animate-pulse" />
              Available Now
            </span>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {(["voice", "video", "either"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setChemMode(m)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold capitalize transition ${
                chemMode === m
                  ? "bg-coral text-ivory"
                  : "border border-ivory/10 bg-ivory/[0.04] text-taupe-soft hover:text-ivory"
              }`}
            >
              {m === "either" ? "Voice or Video" : `${m} Call`}
            </button>
          ))}
          {[15, 30, 60].map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => setChemMinutes(mins)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                chemMinutes === mins
                  ? "bg-ivory text-espresso"
                  : "border border-ivory/10 bg-ivory/[0.04] text-taupe-soft"
              }`}
            >
              Next {mins}m
            </button>
          ))}
          <button
            type="button"
            onClick={handleStartInstantChemistry}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-coral to-coral-deep px-4 py-2 text-xs font-bold text-ivory shadow-coral"
          >
            <Zap className="h-3.5 w-3.5" />
            Go Available Now
          </button>
        </div>
      </section>

      {/* 2. 3-TAP SMART AVAILABILITY PUBLISHER */}
      <section className="luxury-card rounded-[2rem] border border-ivory/10 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-ivory">
              <CalendarClock className="h-4 w-4 text-champagne" />
              Share Free Time (3 Taps · Private by Default)
            </h2>
            <p className="text-xs text-taupe">
              Timezone: {tz} · Calendar event names and personal schedules are never exposed.
            </p>
          </div>
        </div>

        {/* Step 1: Preset Window */}
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                preset === p.id
                  ? "bg-ivory text-espresso"
                  : "border border-ivory/10 bg-ivory/[0.04] text-taupe-soft hover:text-ivory"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Step 2: Call Mode & Privacy Scope */}
        <div className="flex flex-wrap items-center gap-2">
          {(["video", "voice", "either"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setCallMode(m)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize ${
                callMode === m
                  ? "border border-coral/50 bg-coral/20 text-ivory"
                  : "border border-ivory/10 text-taupe"
              }`}
            >
              {m}
            </button>
          ))}
          <span className="mx-1 text-ivory/20">|</span>
          {(
            [
              { id: "nobody", label: "Nobody (Private)" },
              { id: "selected", label: "Selected Matches" },
              { id: "all_matches", label: "All Matches" },
              { id: "all_except", label: "All Except..." },
            ] as const
          ).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setVisibility(v.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                visibility === v.id
                  ? "border border-champagne/50 bg-champagne/20 text-ivory"
                  : "border border-ivory/10 text-taupe"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        {/* Step 3: Horizontal Quick Recipient Avatars */}
        {(visibility === "selected" || visibility === "all_except") && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-taupe">
              <span className="flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {visibility === "selected"
                  ? "Tap matches to share with:"
                  : "Tap matches to exclude:"}
              </span>
              <button
                type="button"
                onClick={() =>
                  setSelectedMatchIds(
                    selectedMatchIds.length === matches.length
                      ? []
                      : matches.map((m) => m.partner.user_id)
                  )
                }
                className="text-coral-pale hover:underline"
              >
                {selectedMatchIds.length === matches.length ? "Clear all" : "Select all"}
              </button>
            </div>
            <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
              {matches.map((m) => {
                const picked = selectedMatchIds.includes(m.partner.user_id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleRecipient(m.partner.user_id)}
                    className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      picked
                        ? "border-coral bg-coral/20 text-ivory"
                        : "border-ivory/10 bg-ivory/[0.03] text-taupe-soft"
                    }`}
                  >
                    <Avatar src={m.partner.avatar_url} name={m.partner.display_name} size="xs" />
                    <span>{m.partner.display_name.split(" ")[0]}</span>
                    {picked && <Check className="h-3 w-3 text-coral-soft" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={publishAvailability}
          className="inline-flex items-center gap-2 rounded-full bg-coral px-5 py-2.5 text-xs font-bold text-ivory shadow-coral hover:bg-coral-soft"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Publish Availability Window
        </button>
      </section>

      {/* 3. MATCHES QUICK CALL & OVERLAP CARDS */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-taupe">
          Your Matches · One-Tap Calls &amp; Mutual Overlaps
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {matches.slice(0, 8).map((m) => (
            <div
              key={m.id}
              className="luxury-card flex flex-col justify-between gap-3 rounded-3xl border border-ivory/10 p-4"
            >
              <div className="flex items-center gap-3">
                <Avatar
                  src={m.partner.avatar_url}
                  name={m.partner.display_name}
                  online={m.partner.online}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-ivory">
                    {m.partner.display_name}, {m.partner.age}
                  </div>
                  <div className="truncate text-xs text-taupe">
                    {m.partner.neighborhood} · {m.vibe_score}% Alignment
                  </div>
                </div>
              </div>

              {overlaps[m.partner.user_id]?.length ? (
                <div className="rounded-2xl border border-sage/30 bg-sage/10 p-2.5 text-xs text-sage-soft">
                  {overlaps[m.partner.user_id][0].summary}
                </div>
              ) : null}

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    launchLiveCall(m.partner.user_id, m.partner.display_name, "video", true)
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-coral px-3 py-1.5 text-[11px] font-bold text-ivory"
                >
                  <Video className="h-3 w-3" />
                  3m Video
                </button>
                <button
                  type="button"
                  onClick={() =>
                    launchLiveCall(m.partner.user_id, m.partner.display_name, "voice", false)
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-ivory/15 bg-ivory/[0.05] px-3 py-1.5 text-[11px] font-semibold text-ivory"
                >
                  <Phone className="h-3 w-3" />
                  Voice
                </button>
                <button
                  type="button"
                  onClick={() => quickBook(m.partner.user_id, m.partner.display_name, "video")}
                  className="inline-flex items-center gap-1 rounded-full border border-champagne/30 bg-champagne/10 px-3 py-1.5 text-[11px] font-semibold text-champagne-soft"
                >
                  <Clock className="h-3 w-3" />
                  Schedule
                </button>
                <button
                  type="button"
                  onClick={() => checkOverlap(m.partner.user_id)}
                  className="rounded-full border border-ivory/10 px-2.5 py-1.5 text-[11px] text-taupe hover:text-ivory"
                >
                  Overlaps
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. UPCOMING SCHEDULED CALLS */}
      {scheduledCalls.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-taupe">
            Scheduled Calls ({scheduledCalls.length})
          </h2>
          {scheduledCalls.map((sc) => (
            <div
              key={sc.id}
              className="luxury-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ivory/10 px-4 py-3 text-xs"
            >
              <div>
                <div className="font-bold text-ivory">
                  {sc.call_mode.toUpperCase()} Call · {sc.local_display}
                </div>
                <div className="text-taupe">
                  Status: <span className="text-champagne-soft">{sc.status}</span>
                </div>
              </div>
              <div className="flex gap-2">
                {sc.status === "pending" && (
                  <button
                    type="button"
                    onClick={async () => {
                      await platformApi.respondScheduledCall(viewerId, sc.id, "accept");
                      loadSchedule();
                    }}
                    className="rounded-full bg-sage/25 px-3 py-1 font-bold text-sage-soft"
                  >
                    Accept
                  </button>
                )}
                {sc.status !== "cancelled" && (
                  <button
                    type="button"
                    onClick={async () => {
                      await platformApi.respondScheduledCall(viewerId, sc.id, "cancel");
                      loadSchedule();
                    }}
                    className="rounded-full border border-ivory/15 px-3 py-1 text-taupe hover:text-ivory"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* LIVE CALL MODAL */}
      {activeCall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-espresso/90 p-4 backdrop-blur-xl">
          <div className="w-full max-w-md space-y-5 rounded-[2rem] border border-coral/30 bg-[#151210] p-6 text-center shadow-2xl">
            <div className="flex items-center justify-between text-xs text-taupe">
              <span className="inline-flex items-center gap-1.5 text-sage-soft">
                <span className="h-2 w-2 rounded-full bg-sage animate-pulse" />
                Live {activeCall.mode} · Not Recorded
              </span>
              {activeCall.secondsLeft !== null && (
                <span className="rounded-full bg-coral/20 px-2.5 py-0.5 font-mono font-bold text-coral-pale">
                  {Math.floor(activeCall.secondsLeft / 60)}:
                  {String(activeCall.secondsLeft % 60).padStart(2, "0")}
                </span>
              )}
            </div>

            <div className="py-6">
              <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-coral to-coral-deep text-3xl font-bold text-ivory shadow-coral">
                {activeCall.partnerName[0]}
              </div>
              <h3 className="mt-4 font-display text-2xl font-semibold text-ivory">
                {activeCall.partnerName}
              </h3>
              <p className="mt-1 text-xs text-taupe">
                Prompt: &ldquo;What&apos;s something you could talk about for hours?&rdquo;
              </p>
              {activeCall.hideSelfView && (
                <p className="mt-2 text-[11px] text-champagne-soft">Self-view hidden</p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  setActiveCall((p) => (p ? { ...p, muted: !p.muted } : null))
                }
                className="rounded-full border border-ivory/15 bg-ivory/10 p-3 text-ivory"
                aria-label="Toggle microphone"
              >
                {activeCall.muted ? <MicOff className="h-5 w-5 text-coral" /> : <Mic className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveCall((p) => (p ? { ...p, camOff: !p.camOff } : null))
                }
                className="rounded-full border border-ivory/15 bg-ivory/10 p-3 text-ivory"
                aria-label="Toggle camera"
              >
                {activeCall.camOff ? <VideoOff className="h-5 w-5 text-coral" /> : <Video className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveCall((p) => (p ? { ...p, hideSelfView: !p.hideSelfView } : null))
                }
                className="rounded-full border border-ivory/15 bg-ivory/10 p-3 text-ivory"
                aria-label="Toggle self-view"
              >
                <EyeOff className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => finishLiveCall(false)}
                className="rounded-full bg-coral p-3.5 text-ivory shadow-coral"
                aria-label="End call"
              >
                <PhoneOff className="h-5 w-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => finishLiveCall(true)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-coral/40 bg-coral/15 py-2 text-xs font-bold text-coral-pale"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              One-Tap Emergency Exit
            </button>
          </div>
        </div>
      )}

      {/* PRIVATE POST-CALL DECISION MODAL */}
      {postCallDecisionFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-espresso/80 p-4 backdrop-blur-md">
          <div className="w-full max-w-sm space-y-3 rounded-[2rem] border border-ivory/15 bg-[#151210] p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-ivory">
                Private Check-In
              </h3>
              <button
                type="button"
                onClick={() => setPostCallDecisionFor(null)}
                className="text-taupe hover:text-ivory"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-taupe">
              Only mutually positive selections are ever revealed.
            </p>
            {(
              [
                ["keep_talking", "Keep talking"],
                ["schedule_another_call", "Schedule another call"],
                ["interested_in_meeting", "Interested in meeting"],
                ["no_connection", "No romantic connection"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={async () => {
                  await platformApi.submitChemistryDecision(viewerId, postCallDecisionFor, val);
                  setPostCallDecisionFor(null);
                  onToast("Private decision saved.");
                }}
                className="w-full rounded-2xl border border-ivory/10 bg-ivory/[0.04] px-4 py-2.5 text-left text-xs font-semibold text-ivory hover:border-coral/40 hover:bg-coral/10"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
