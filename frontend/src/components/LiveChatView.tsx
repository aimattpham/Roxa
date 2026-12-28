"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Captions,
  ChevronDown,
  ChevronUp,
  FileText,
  Mic,
  Pause,
  PhoneCall,
  Play,
  ShieldAlert,
  Sparkles,
  Video,
  Volume2,
  Wand2,
} from "lucide-react";
import { getWsBase, roxaApi } from "@/lib/api";
import type {
  ActiveMode,
  ChatMessage,
  ChatRecap,
  MatchItem,
  PacingSignal,
  Profile,
  WingmanResponse,
} from "@/lib/types";
import { Avatar } from "./Avatar";
import { CallPreview } from "./CallPreview";
import { MediaCaptureBar, type CapturedMediaPayload } from "./MediaCaptureBar";

interface LiveChatViewProps {
  viewer: Profile | null;
  matches: MatchItem[];
  activeMatchId: string | null;
  onSelectMatch: (matchId: string) => void;
  viewerId: string;
  activeMode: ActiveMode;
  onOpenCompatibility: (targetUserId: string) => void;
}

export function LiveChatView({
  matches,
  viewer,
  activeMatchId,
  onSelectMatch,
  viewerId,
  activeMode,
  onOpenCompatibility,
}: LiveChatViewProps) {
  const [call, setCall] = useState<"phone" | "video" | null>(null);
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [localVideoByMsgId, setLocalVideoByMsgId] = useState<Record<string, string>>({});
  const [inboxFilter, setInboxFilter] = useState<"all" | "online">("all");
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(activeMatchId));
  const [wsConnected, setWsConnected] = useState(false);
  const [partnerRecording, setPartnerRecording] = useState(false);
  const [wingmanOpen, setWingmanOpen] = useState(false);
  const [wingman, setWingman] = useState<WingmanResponse | null>(null);
  const [loadingWingman, setLoadingWingman] = useState(false);
  const [recap, setRecap] = useState<ChatRecap | null>(null);
  const [loadingRecap, setLoadingRecap] = useState(false);
  const [pacing, setPacing] = useState<PacingSignal | null>(null);
  const [sendingCheckin, setSendingCheckin] = useState(false);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [safetyError, setSafetyError] = useState<string | null>(null);
  const [seenMatchIds, setSeenMatchIds] = useState<Set<string>>(new Set());

  const endRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const activeMatch =
    matches.find((m) => m.id === activeMatchId) || matches[0] || null;
  const isDating = activeMode === "dating";

  const filteredMatches = useMemo(() => {
    if (inboxFilter === "online") return matches.filter((m) => m.partner.online);
    return matches;
  }, [matches, inboxFilter]);

  const onlineMatches = useMemo(
    () => matches.filter((m) => m.partner.online),
    [matches]
  );

  useEffect(() => {
    if (activeMatchId) {
      setMobileShowThread(true);
    }
  }, [activeMatchId]);

  useEffect(() => {
    if (!activeMatch) return;
    let cancelled = false;
    setWingman(null);
    setRecap(null);
    setSafetyError(null);
    setPartnerRecording(false);

    Promise.all([
      roxaApi.getMessages(viewerId, activeMatch.id),
      roxaApi.getPacingSignals(viewerId, activeMatch.id).catch(() => null),
    ])
      .then(([msgs, pacingData]) => {
        if (!cancelled) {
          setMessages((prev) => [
            ...msgs,
            ...prev.filter((m) => !msgs.some((x) => x.id === m.id)),
          ]);
          setPacing(pacingData);
        }
      })
      .catch(() => {
        if (!cancelled)
          setSafetyError("Could not load this conversation. Reconnecting…");
      });

    return () => {
      cancelled = true;
    };
  }, [activeMatch?.id, viewerId]);

  useEffect(() => {
    if (!activeMatch) return;
    const url = `${getWsBase()}/ws/chat/${activeMatch.id}?user_id=${encodeURIComponent(
      viewerId
    )}`;
    const ws = new WebSocket(url);

    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => {
      setWsConnected(false);
      setPartnerRecording(false);
    };
    ws.onerror = () => setWsConnected(false);

    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        if (data.type === "message" && data.message) {
          const incoming: ChatMessage = data.message;
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );
          if (incoming.sender_id !== viewerId) {
            setPartnerRecording(false);
          }
          roxaApi
            .getPacingSignals(viewerId, activeMatch.id)
            .then(setPacing)
            .catch(() => {});
        } else if (data.type === "typing" && data.user_id !== viewerId) {
          setPartnerRecording(Boolean(data.is_typing));
        } else if (data.type === "moderation_blocked") {
          setSafetyError(data.reason || "Blocked by Roxa Safety Guard.");
        }
      } catch {
        // ignore non-json frames
      }
    };

    return () => {
      ws.onmessage = ws.onclose = ws.onerror = ws.onopen = null;
      ws.close();
      audioRef.current?.pause();
    };
  }, [activeMatch?.id, viewerId]);

  useEffect(() => {
    const stream = endRef.current?.parentElement;
    if (stream) stream.scrollTop = stream.scrollHeight;
  }, [messages, partnerRecording]);

  useEffect(() => {
    if (
      !activeMatch ||
      (wsConnected && !safetyError?.startsWith("Could not load"))
    )
      return;
    let cancelled = false;
    let running = false;
    const timer = window.setInterval(async () => {
      if (running || document.hidden) return;
      running = true;
      try {
        const fresh = await roxaApi.getMessages(viewerId, activeMatch.id);
        if (!cancelled) {
          setMessages((prev) => (fresh.length > prev.length ? fresh : prev));
          setSafetyError((prev) =>
            prev?.startsWith("Could not load") ? null : prev
          );
        }
      } catch {
        // retry on next tick
      } finally {
        running = false;
      }
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [wsConnected, activeMatch?.id, viewerId, safetyError]);

  async function handleSendMedia(
    payload: CapturedMediaPayload,
    isAiIcebreaker = false
  ) {
    if (!activeMatch || !payload.transcript.trim() || sending) return;
    setSafetyError(null);
    setSending(true);
    try {
      const sent = await roxaApi.sendMessage(
        viewerId,
        activeMatch.id,
        payload.transcript.trim(),
        isAiIcebreaker,
        payload.kind
      );
      if (payload.localVideoUrl) {
        setLocalVideoByMsgId((prev) => ({
          ...prev,
          [sent.id]: payload.localVideoUrl as string,
        }));
      }
      setMessages((prev) =>
        prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]
      );
      setWingmanOpen(false);
    } catch (err) {
      setSafetyError(
        err instanceof Error ? err.message : "Could not send video/voice clip"
      );
    } finally {
      setSending(false);
    }
  }

  async function handleVoiceCheckin(action: "propose" | "accept" = "propose") {
    if (!activeMatch || sendingCheckin) return;
    setSafetyError(null);
    try {
      setSendingCheckin(true);
      const sent = await roxaApi.sendVoiceCheckin(viewerId, activeMatch.id, {
        action,
        duration_minutes: 5,
        topic_hook:
          pacing?.suggested_checkin_topic ||
          `5-min live video/voice check & ${activeMatch.partner.neighborhood} spot`,
      });
      setMessages((prev) =>
        prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]
      );
    } catch (err) {
      setSafetyError(
        err instanceof Error ? err.message : "Could not send check-in"
      );
    } finally {
      setSendingCheckin(false);
    }
  }

  async function handlePlayMessageVoice(msg: ChatMessage) {
    if (!activeMatch) return;
    if (playingMsgId === msg.id && audioRef.current) {
      audioRef.current.pause();
      setPlayingMsgId(null);
      return;
    }
    try {
      const preview = await roxaApi.getMessageVoicePreview(
        viewerId,
        activeMatch.id,
        msg.id
      );
      const audio = new Audio(
        `data:audio/wav;base64,${preview.audio_wav_base64}`
      );
      audioRef.current = audio;
      setPlayingMsgId(msg.id);
      audio.onended = () => setPlayingMsgId(null);
      await audio.play();
    } catch {
      setPlayingMsgId(null);
    }
  }

  async function handleLoadWingman() {
    if (!activeMatch) return;
    setWingmanOpen(true);
    try {
      setLoadingWingman(true);
      const res = await roxaApi.getWingmanIcebreakers(
        viewerId,
        activeMatch.partner.user_id
      );
      setWingman(res);
    } catch (err) {
      setSafetyError(
        err instanceof Error ? err.message : "AI Wingman unavailable"
      );
    } finally {
      setLoadingWingman(false);
    }
  }

  async function handleRecap() {
    if (!activeMatch) return;
    try {
      setLoadingRecap(true);
      const res = await roxaApi.recapChat(viewerId, activeMatch.id);
      setRecap(res);
    } catch {
      // ignore
    } finally {
      setLoadingRecap(false);
    }
  }

  if (matches.length === 0) {
    return (
      <div className="luxury-card flex flex-col items-center justify-center rounded-[2rem] p-12 text-center">
        <Video className="h-8 w-8 text-coral-soft" />
        <h3 className="mt-3 text-lg font-bold text-ivory">No matches yet</h3>
        <p className="mt-1 max-w-sm text-xs text-taupe">
          Reply by voice or video on Discover to spark a match. Post-match threads
          are video-first with voice-only as secondary—zero typing.
        </p>
      </div>
    );
  }

  return (
    <div className="luxury-card grid grid-rows-[minmax(0,1fr)] grid-cols-1 h-[calc(100dvh-11rem)] min-h-[330px] overflow-hidden rounded-[2rem] lg:h-[calc(100dvh-5rem)] md:grid-cols-[minmax(220px,29%)_minmax(0,1fr)]">
      {/* Left Pane: Matches Inbox (Zero Typing — Pill Filter Only) */}
      <div
        className={`min-h-0 min-w-0 flex-col border-r border-ivory/[0.08] bg-espresso/25 ${
          mobileShowThread ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="border-b border-ivory/[0.07] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-ivory">
              Video Matches
            </h2>
            <span className="rounded-full border border-coral/30 bg-coral/15 px-2.5 py-0.5 text-[11px] font-bold text-coral-pale">
              {matches.length} Live
            </span>
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setInboxFilter("all")}
              className={`flex-1 rounded-full border py-1.5 text-xs font-bold transition ${
                inboxFilter === "all"
                  ? "border-coral bg-coral/20 text-ivory"
                  : "border-ivory/10 bg-ivory/[0.03] text-taupe hover:text-ivory"
              }`}
            >
              All ({matches.length})
            </button>
            <button
              type="button"
              onClick={() => setInboxFilter("online")}
              className={`flex-1 rounded-full border py-1.5 text-xs font-bold transition ${
                inboxFilter === "online"
                  ? "border-sage/45 bg-sage-deep/20 text-sage-soft"
                  : "border-ivory/10 bg-ivory/[0.03] text-taupe hover:text-ivory"
              }`}
            >
              Online ({onlineMatches.length})
            </button>
          </div>

          {/* Horizontal Online Story Ring Strip */}
          {onlineMatches.length > 0 && (
            <div className="no-scrollbar flex gap-3 overflow-x-auto pt-1 pb-0.5">
              {onlineMatches.slice(0, 10).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onSelectMatch(m.id);
                    setMobileShowThread(true);
                  }}
                  className="flex shrink-0 flex-col items-center gap-1 group"
                >
                  <div className="rounded-full bg-gradient-to-tr from-coral via-coral-deep to-champagne-soft p-[2px] transition group-hover:scale-105">
                    <div className="rounded-full bg-[#120F0D] p-[2px]">
                      <Avatar
                        src={m.partner.avatar_url}
                        name={m.partner.display_name}
                        online={m.partner.online}
                        size="sm"
                      />
                    </div>
                  </div>
                  <span className="max-w-[52px] truncate text-[10px] font-medium text-taupe-soft">
                    {m.partner.display_name.split(" ")[0]}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scrollable Conversation List */}
        <div className="flex-1 overflow-y-auto divide-y divide-ivory/[0.04]">
          {filteredMatches.map((m) => {
            const selected = activeMatch?.id === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onSelectMatch(m.id);
                  setSeenMatchIds((prev) => new Set(prev).add(m.id));
                  setMobileShowThread(true);
                }}
                aria-label={`Open video conversation with ${m.partner.display_name}`}
                className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition active:bg-ivory/[0.06] ${
                  selected
                    ? "bg-gradient-to-r from-coral/15 to-transparent border-l-2 border-coral"
                    : "hover:bg-ivory/[0.04]"
                }`}
              >
                <Avatar
                  src={m.partner.avatar_url}
                  name={m.partner.display_name}
                  online={m.partner.online}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-ivory">
                      {m.partner.display_name}
                    </span>
                    <span className="shrink-0 rounded-full bg-ivory/[0.07] px-2 py-0.5 text-[10px] font-bold text-coral-pale">
                      {m.vibe_score}%
                    </span>
                  </div>
                  <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-taupe">
                    {m.last_message_preview &&
                      !selected &&
                      !seenMatchIds.has(m.id) && (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-coral"
                          aria-label="New video clip"
                        />
                      )}
                    <span className="truncate">
                      {m.last_message_preview
                        ? `CC: ${m.last_message_preview}`
                        : `${m.partner.neighborhood} • Drop a video reply`}
                    </span>
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Pane: Video-First Post-Match Thread */}
      {activeMatch && (
        <div
          className={`min-w-0 min-h-0 flex-col bg-[#120F0D]/70 ${
            mobileShowThread ? "flex" : "hidden md:flex"
          }`}
        >
          {/* Thread Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ivory/[0.08] bg-espresso/30 px-4 py-3 backdrop-blur-xl">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileShowThread(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ivory/10 bg-ivory/[0.05] text-ivory-dim md:hidden"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <Avatar
                src={activeMatch.partner.avatar_url}
                name={activeMatch.partner.display_name}
                online={activeMatch.partner.online}
                size="md"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-bold text-ivory">
                    {activeMatch.partner.display_name}, {activeMatch.partner.age}
                  </span>
                  {activeMatch.partner.is_verified && (
                    <BadgeCheck className="h-4 w-4 shrink-0 text-champagne" />
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-taupe">
                  <span className="inline-flex items-center gap-1">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        activeMatch.partner.online || wsConnected
                          ? "bg-sage"
                          : "bg-taupe-dim"
                      }`}
                    />
                    {partnerRecording
                      ? "recording video..."
                      : activeMatch.partner.online
                      ? "Online now"
                      : activeMatch.partner.neighborhood}
                  </span>
                  {activeMatch.partner.occupation && (
                    <span className="hidden sm:inline-flex items-center gap-1 truncate">
                      • <Briefcase className="h-2.5 w-2.5" />
                      {activeMatch.partner.occupation}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {call && (
                <CallPreview
                  viewer={viewer}
                  partner={activeMatch.partner}
                  initialVideo={call === "video"}
                  onEnd={() => setCall(null)}
                />
              )}
              <button
                type="button"
                aria-label="Start live video call"
                onClick={() => setCall("video")}
                className="flex items-center gap-1.5 rounded-full bg-coral px-3.5 py-2 text-xs font-bold text-ivory shadow-coral transition hover:bg-coral-soft"
              >
                <Video size={15} /> Video Call
              </button>
              <button
                type="button"
                aria-label="Start voice-only call"
                onClick={() => setCall("phone")}
                className="flex items-center gap-1.5 rounded-full border border-champagne/35 bg-champagne/10 px-3 py-2 text-xs font-bold text-champagne-soft transition hover:bg-champagne/20"
              >
                <PhoneCall size={14} /> Voice
              </button>
              <button
                type="button"
                onClick={() => handleVoiceCheckin("propose")}
                disabled={sendingCheckin}
                title="Drop a 5-min Live Check-In Invite"
                className="inline-flex items-center gap-1.5 rounded-xl border border-sage/35 bg-sage-deep/15 px-3 py-1.5 text-xs font-semibold text-sage-soft transition hover:bg-sage-deep/25"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>5m Check-In</span>
              </button>
              <button
                type="button"
                onClick={handleRecap}
                disabled={loadingRecap || messages.length === 0}
                title="Summarize video thread"
                className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-ivory/10 bg-ivory/[0.04] px-2.5 py-1.5 text-xs font-medium text-taupe-soft hover:bg-ivory/10 disabled:opacity-40"
              >
                <FileText className="h-3.5 w-3.5" />
                Recap
              </button>
              <button
                type="button"
                onClick={() => onOpenCompatibility(activeMatch.partner.user_id)}
                aria-label={`Inspect compatibility, ${activeMatch.vibe_score} percent`}
                className="inline-flex items-center gap-1 rounded-full border border-champagne/35 bg-champagne/[0.08] px-3 py-1.5 text-xs font-bold text-champagne-soft transition hover:bg-champagne/[0.16] active:scale-95"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {activeMatch.vibe_score}%
              </button>
            </div>
          </div>

          {recap && (
            <div className="border-b border-champagne-deep/20 bg-champagne-deep/10 px-4 py-2.5 text-xs text-champagne-soft">
              <span className="font-bold">Thread Recap: </span>
              {recap.summary}
            </div>
          )}

          {/* Video & Voice Message Stream (Text ONLY as Spelled-Out Captions) */}
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto [overflow-wrap:anywhere] px-4 py-4">
            <div className="mx-auto max-w-md rounded-2xl border border-ivory/[0.06] bg-ivory/[0.025] px-4 py-2.5 text-center text-[11px] text-taupe">
              Matched with{" "}
              <span className="font-semibold text-ivory-dim">
                {activeMatch.partner.display_name}
              </span>{" "}
              • Video default • Voice-only secondary • Zero typing
            </div>

            {messages.map((m) => {
              const mine = m.sender_id === viewerId;
              const isCheckin = m.message_kind === "voice_checkin";
              const isVoiceOnly = m.message_kind === "voice_note";
              const isVideoNote = !isCheckin && !isVoiceOnly;
              const localVideoUrl = localVideoByMsgId[m.id];
              const bars = m.waveform || [
                0.35, 0.72, 0.55, 0.88, 0.62, 0.44, 0.9, 0.68, 0.5, 0.82, 0.6,
                0.42, 0.78, 0.92, 0.58, 0.48,
              ];
              const speakerAvatar = mine
                ? viewer?.avatar_url || activeMatch.partner.avatar_url
                : activeMatch.partner.avatar_url;

              return (
                <div
                  key={m.id}
                  className={`flex items-end gap-2 ${
                    mine ? "justify-end" : "justify-start"
                  }`}
                >
                  {!mine && (
                    <Avatar
                      src={activeMatch.partner.avatar_url}
                      name={activeMatch.partner.display_name}
                      size="xs"
                      className="mb-1 shrink-0"
                    />
                  )}
                  <div
                    className={`max-w-[85%] sm:max-w-[74%] rounded-[1.35rem] p-3 text-[13px] leading-relaxed shadow-md ${
                      isCheckin
                        ? "border border-sage/40 bg-gradient-to-br from-sage-deep/20 via-sage-deep/10 to-espresso/50 text-sage-soft"
                        : mine
                        ? isDating
                          ? "rounded-br-md bg-gradient-to-br from-coral/90 to-coral-deep text-ivory"
                          : "rounded-br-md bg-gradient-to-br from-champagne-deep to-coral-deep text-ivory"
                        : "rounded-bl-md border border-ivory/10 bg-ivory/[0.07] text-ivory"
                    }`}
                  >
                    {m.is_ai_icebreaker && (
                      <div className="mb-1.5 inline-flex items-center gap-1 rounded-full bg-espresso/30 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ivory/90">
                        <Wand2 className="h-2.5 w-2.5" />
                        Spoken Wingman Clip
                      </div>
                    )}

                    {isCheckin ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sage-soft">
                          <Video className="h-3.5 w-3.5" />
                          5-Min Live Check-In
                        </div>
                        <p className="text-xs leading-relaxed">{m.content}</p>
                        {!mine && !m.content.includes("accepted") && (
                          <button
                            type="button"
                            onClick={() => handleVoiceCheckin("accept")}
                            className="rounded-xl bg-sage px-3 py-1.5 text-[11px] font-bold text-espresso hover:bg-sage-soft"
                          >
                            Accept 5-Min Check-In
                          </button>
                        )}
                      </div>
                    ) : isVideoNote ? (
                      <div className="space-y-2">
                        <div className="relative overflow-hidden rounded-xl border border-ivory/15 bg-espresso/60">
                          {localVideoUrl ? (
                            <video
                              src={localVideoUrl}
                              controls
                              playsInline
                              className="max-h-56 w-full object-cover"
                            />
                          ) : (
                            <div className="relative flex h-36 w-56 sm:w-64 items-center justify-center overflow-hidden">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={speakerAvatar}
                                alt="Video clip frame"
                                className={`h-full w-full object-cover transition duration-500 ${
                                  playingMsgId === m.id
                                    ? "scale-105 brightness-95"
                                    : "brightness-75"
                                }`}
                              />
                              <div className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-espresso/75 px-2 py-0.5 text-[10px] font-bold text-ivory backdrop-blur">
                                <Video className="h-3 w-3 text-coral-soft" />
                                Video Clip
                              </div>
                              <button
                                type="button"
                                onClick={() => handlePlayMessageVoice(m)}
                                aria-label={
                                  playingMsgId === m.id
                                    ? "Pause video clip"
                                    : "Play video clip"
                                }
                                className="absolute flex h-11 w-11 items-center justify-center rounded-full bg-ivory/95 text-espresso shadow-lg transition hover:scale-105"
                              >
                                {playingMsgId === m.id ? (
                                  <Pause className="h-4 w-4 fill-current" />
                                ) : (
                                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="space-y-0.5 border-t border-ivory/15 pt-1.5">
                          <div className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider opacity-75">
                            <Captions className="h-3 w-3" />
                            Video Captions
                          </div>
                          <p className="text-xs italic opacity-95">
                            &ldquo;{m.content}&rdquo;
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider opacity-80">
                          <Mic className="h-3 w-3" />
                          Voice Only
                        </div>
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => handlePlayMessageVoice(m)}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ivory text-espresso shadow transition hover:scale-105"
                          >
                            {playingMsgId === m.id ? (
                              <Pause className="h-3.5 w-3.5 fill-current" />
                            ) : (
                              <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                            )}
                          </button>
                          <div className="flex h-6 min-w-[130px] flex-1 items-center gap-0.5">
                            {bars.slice(0, 18).map((amp, i) => (
                              <div
                                key={i}
                                style={{ height: `${Math.max(22, amp * 100)}%` }}
                                className={`flex-1 rounded-full ${
                                  playingMsgId === m.id
                                    ? "bg-champagne-soft animate-eq"
                                    : "bg-ivory/75"
                                }`}
                              />
                            ))}
                          </div>
                          <Volume2 className="h-3.5 w-3.5 shrink-0 opacity-80" />
                        </div>
                        <p className="border-t border-ivory/15 pt-1.5 text-xs italic opacity-95">
                          &ldquo;{m.content}&rdquo;
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {partnerRecording && (
              <div className="flex items-end gap-2">
                <Avatar
                  src={activeMatch.partner.avatar_url}
                  name={activeMatch.partner.display_name}
                  size="xs"
                  className="mb-1 shrink-0"
                />
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md border border-ivory/10 bg-ivory/[0.07] px-3.5 py-2.5 text-xs text-taupe-soft">
                  <Video className="h-3.5 w-3.5 text-coral-soft animate-pulse" />
                  Recording video reply…
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Collapsible Spoken Wingman Prompt Tray (Sends as Video Note) */}
          <div className="border-t border-ivory/[0.07] bg-espresso/35 px-4 py-2">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  wingman ? setWingmanOpen((o) => !o) : handleLoadWingman()
                }
                disabled={loadingWingman}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-champagne-soft"
              >
                <Wand2 className="h-3.5 w-3.5" />
                {loadingWingman
                  ? "Crafting spoken video prompts..."
                  : "Spoken Video Prompt Ideas"}
                {wingman &&
                  (wingmanOpen ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ))}
              </button>

              {wingman && wingmanOpen && (
                <button
                  type="button"
                  onClick={handleLoadWingman}
                  className="text-[11px] text-taupe hover:text-ivory"
                >
                  Refresh
                </button>
              )}
            </div>

            {wingman && wingmanOpen && (
              <div className="mt-2.5 grid gap-2 pb-1 sm:grid-cols-3">
                {wingman.icebreakers.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      handleSendMedia(
                        {
                          kind: "video_note",
                          transcript: opt.message,
                          durationSec: 4,
                        },
                        true
                      )
                    }
                    className="rounded-xl border border-ivory/10 bg-ivory/[0.04] p-2.5 text-left transition hover:border-coral-soft/40 hover:bg-coral/10"
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider text-coral-pale">
                      Video Clip • {opt.style.replace("_", " ")}
                    </div>
                    <p className="mt-1 line-clamp-3 text-[11px] leading-snug text-ivory-dim">
                      &ldquo;{opt.message}&rdquo;
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {safetyError && (
            <div className="flex items-center gap-2 border-t border-coral/30 bg-coral/15 px-4 py-2 text-xs text-coral-pale">
              <ShieldAlert className="h-4 w-4 shrink-0 text-coral-soft" />
              <span>{safetyError}</span>
            </div>
          )}

          {/* Post-Match Composer: VIDEO DEFAULT, VOICE-ONLY SECONDARY, ZERO TYPING */}
          <div className="border-t border-ivory/[0.08] bg-espresso/45 p-3">
            <MediaCaptureBar
              defaultMode="video"
              sending={sending}
              contextLabel={`Reply to ${activeMatch.partner.display_name.split(" ")[0]} • Video default, Voice secondary`}
              fallbackPromptText={`Hey ${activeMatch.partner.display_name.split(" ")[0]}, loved your energy — down to grab drinks or coffee in ${activeMatch.partner.neighborhood} this week?`}
              onSend={(payload) => handleSendMedia(payload, false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
