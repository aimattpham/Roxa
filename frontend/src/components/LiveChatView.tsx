"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  ChevronDown,
  ChevronUp,
  FileText,
  Mic,
  Pause,
  PhoneCall, Video,
  Play,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Volume2,
  Wand2,
} from "lucide-react";
import { getWsBase, roxaApi } from "@/lib/api";
import type {
  ActiveMode,
  ChatMessage,
  ChatRecap,
  MatchItem, Profile,
  PacingSignal,
  WingmanResponse,
} from "@/lib/types";
import { CallPreview } from "./CallPreview";
import { Avatar } from "./Avatar";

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
  matches, viewer,
  activeMatchId,
  onSelectMatch,
  viewerId,
  activeMode,
  onOpenCompatibility,
}: LiveChatViewProps) {
  const [call,setCall] = useState<"phone"|"video"|null>(null);
  const [sending,setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(activeMatchId));
  const [wsConnected, setWsConnected] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [wingmanOpen, setWingmanOpen] = useState(false);
  const [wingman, setWingman] = useState<WingmanResponse | null>(null);
  const [loadingWingman, setLoadingWingman] = useState(false);
  const [recap, setRecap] = useState<ChatRecap | null>(null);
  const [loadingRecap, setLoadingRecap] = useState(false);
  const [pacing, setPacing] = useState<PacingSignal | null>(null);
  const [sendingVoice, setSendingVoice] = useState(false);
  const [sendingCheckin, setSendingCheckin] = useState(false);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [safetyError, setSafetyError] = useState<string | null>(null);
  // Session-only "new" dot: API has no unread field, so track opened threads locally.
  const [seenMatchIds, setSeenMatchIds] = useState<Set<string>>(new Set());

  const endRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const activeMatch =
    matches.find((m) => m.id === activeMatchId) || matches[0] || null;
  const isDating = activeMode === "dating";

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return matches;
    return matches.filter(
      (m) =>
        m.partner.display_name.toLowerCase().includes(q) ||
        m.partner.neighborhood.toLowerCase().includes(q) ||
        (m.partner.occupation || "").toLowerCase().includes(q)
    );
  }, [matches, searchQuery]);

  const onlineMatches = useMemo(
    () => matches.filter((m) => m.partner.online),
    [matches]
  );

  // Sync mobile view when parent selects a match (e.g. from Spark & Chat)
  useEffect(() => {
    if (activeMatchId) {
      setMobileShowThread(true);
    }
  }, [activeMatchId]);

  // Fetch messages & pacing when active match changes
  useEffect(() => {
    if (!activeMatch) return;
    let cancelled = false;
    setWingman(null);
    setRecap(null);
    setSafetyError(null);
    setPartnerTyping(false);

    Promise.all([
      roxaApi.getMessages(viewerId, activeMatch.id),
      roxaApi.getPacingSignals(viewerId, activeMatch.id).catch(() => null),
    ])
      .then(([msgs, pacingData]) => {
        if (!cancelled) {
          setMessages(prev => [...msgs, ...prev.filter(m=>!msgs.some(x=>x.id===m.id))]);
          setPacing(pacingData);
        }
      })
      .catch(() => { if (!cancelled) setSafetyError("Could not load this conversation. Reconnecting…"); });

    return () => {
      cancelled = true;
    };
  }, [activeMatch?.id, viewerId]);

  // Open real-time WebSocket connection (dynamic LAN/localhost host)
  useEffect(() => {
    if (!activeMatch) return;
    const url = `${getWsBase()}/ws/chat/${activeMatch.id}?user_id=${encodeURIComponent(
      viewerId
    )}`;
    const ws = new WebSocket(url);

    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => { setWsConnected(false); setPartnerTyping(false); };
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
            setPartnerTyping(false);
          }
          roxaApi
            .getPacingSignals(viewerId, activeMatch.id)
            .then(setPacing)
            .catch(() => {});
        } else if (data.type === "typing" && data.user_id !== viewerId) {
          setPartnerTyping(Boolean(data.is_typing));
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
  }, [messages, partnerTyping]);

  // Keep receiving replies when the socket drops. The parent keys each thread by viewer and match.
  useEffect(() => {
    if (!activeMatch || (wsConnected && !safetyError?.startsWith("Could not load"))) return;
    let cancelled = false;
    let running = false;
    const timer = window.setInterval(async () => {
      if (running || document.hidden) return;
      running = true;
      try {
        const fresh = await roxaApi.getMessages(viewerId, activeMatch.id);
        if (!cancelled) {
          setMessages(prev => fresh.length > prev.length ? fresh : prev);
          setSafetyError(prev => prev?.startsWith("Could not load") ? null : prev);
        }
      } catch { /* Retry on the next tick. */ }
      finally { running = false; }
    }, 3000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [wsConnected, activeMatch?.id, viewerId, safetyError]);

  async function handleSend(text: string, isAiIcebreaker = false) {
    if (!activeMatch || !text.trim() || sending) return;
    setSafetyError(null);
    setSending(true);
    const clean = text.trim();
    // HTTP confirms persistence or moderation. Socket echoes are deduplicated by message ID.
    try {
      const sent = await roxaApi.sendMessage(
        viewerId,
        activeMatch.id,
        clean,
        isAiIcebreaker
      );
      setMessages((prev) =>
        prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]
      );
      setDraft(prev => prev.trim() === clean ? "" : prev);
      setWingmanOpen(false);

    } catch (err) {
      setSafetyError(
        err instanceof Error ? err.message : "Could not send message"
      );
    } finally { setSending(false); }
  }

  async function handleSendVoiceNote() {
    if (!activeMatch || sendingVoice) return;
    setSafetyError(null);
    const spokenText =
      draft.trim() ||
      `Hey ${activeMatch.partner.display_name.split(" ")[0]}! Dropping a quick voice note — your energy stood out immediately, down to grab a drink or coffee in ${activeMatch.partner.neighborhood} this week?`;
    try {
      setSendingVoice(true);
      const sent = await roxaApi.sendMessage(
        viewerId,
        activeMatch.id,
        spokenText,
        false,
        "voice_note"
      );
      setMessages((prev) =>
        prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]
      );
      setDraft("");

    } catch (err) {
      setSafetyError(
        err instanceof Error ? err.message : "Could not send voice note"
      );
    } finally {
      setSendingVoice(false);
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
          `5-min voice check & ${activeMatch.partner.neighborhood} spot`,
      });
      setMessages((prev) =>
        prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]
      );

    } catch (err) {
      setSafetyError(
        err instanceof Error ? err.message : "Could not send voice check-in"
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
        <Sparkles className="h-8 w-8 text-coral-soft" />
        <h3 className="mt-3 text-lg font-bold text-ivory">No matches yet</h3>
        <p className="mt-1 max-w-sm text-xs text-taupe">
          Head over to Discover and tap Match &amp; Chat on anyone whose vibe
          clicks. Your conversations will live here.
        </p>
      </div>
    );
  }

  return (
    <div className="luxury-card grid grid-rows-[minmax(0,1fr)] grid-cols-1 h-[calc(100dvh-11rem)] min-h-[330px] overflow-hidden rounded-[2rem] lg:h-[calc(100dvh-5rem)] md:grid-cols-[minmax(220px,29%)_minmax(0,1fr)]">
      {/* Left Pane: Online Story Strip + Matches Inbox */}
      <div
        className={`min-h-0 min-w-0 flex-col border-r border-ivory/[0.08] bg-espresso/25 ${
          mobileShowThread ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="border-b border-ivory/[0.07] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-ivory">Live Chat</h2>
            <span className="rounded-full border border-coral/30 bg-coral/15 px-2.5 py-0.5 text-[11px] font-bold text-coral-pale">
              {matches.length} Live
            </span>
          </div>

          {/* Search Matches */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-taupe-dim" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search matches..."
              className="w-full rounded-xl border border-ivory/10 bg-ivory/[0.04] py-2 pl-8 pr-3 text-xs text-ivory placeholder-taupe-dim focus:border-coral-soft/50 focus:outline-none"
            />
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
          {filteredMatches.length === 0 && (
            <div className="p-6 text-center">
              <p className="text-sm font-semibold text-ivory">No conversations match “{searchQuery}”</p>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mt-3 rounded-full border border-champagne/40 px-4 py-2 text-xs font-bold text-champagne-soft transition hover:bg-champagne/10 active:scale-95"
              >
                Clear search
              </button>
            </div>
          )}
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
                aria-label={`Open conversation with ${m.partner.display_name}`}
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
                    {m.last_message_preview && !selected && !seenMatchIds.has(m.id) && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-coral" aria-label="New message" />
                    )}
                    <span className="truncate">
                      {m.last_message_preview
                        ? m.last_message_preview
                        : `${m.partner.neighborhood} • Say hi with a voice note`}
                    </span>
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Pane: Active Luxury Thread */}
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
                    {partnerTyping
                      ? "typing..."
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
              {call && <CallPreview viewer={viewer} partner={activeMatch.partner} initialVideo={call==="video"} onEnd={()=>setCall(null)} />}
              <button type="button" aria-label="Preview phone call" onClick={()=>setCall("phone")} className="flex items-center gap-2 rounded-full bg-coral/20 px-3 py-2 text-xs font-bold text-coral-pale">
                <PhoneCall size={16}/> Phone
              </button>
              <button type="button" aria-label="Preview video call" onClick={()=>setCall("video")} className="flex items-center gap-2 rounded-full bg-coral/20 px-3 py-2 text-xs font-bold text-coral-pale">
                <Video size={16}/> Video
              </button>
              <button
                type="button"
                onClick={() => handleVoiceCheckin("propose")}
                disabled={sendingCheckin}
                title="Drop a 5-min Voice Vibe Check-In"
                className="inline-flex items-center gap-1.5 rounded-xl border border-sage/35 bg-sage-deep/15 px-3 py-1.5 text-xs font-semibold text-sage-soft transition hover:bg-sage-deep/25"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span className="inline">Invite</span>
              </button>
              <button
                type="button"
                onClick={handleRecap}
                disabled={loadingRecap || messages.length === 0}
                title="Summarize conversation"
                className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-ivory/10 bg-ivory/[0.04] px-2.5 py-1.5 text-xs font-medium text-taupe-soft hover:bg-ivory/10 disabled:opacity-40"
              >
                <FileText className="h-3.5 w-3.5" />
                Recap
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenCompatibility(activeMatch.partner.user_id)
                }
                aria-label={`Inspect compatibility, ${activeMatch.vibe_score} percent`}
                className="inline-flex items-center gap-1 rounded-full border border-champagne/35 bg-champagne/[0.08] px-3 py-1.5 text-xs font-bold text-champagne-soft transition hover:bg-champagne/[0.16] active:scale-95"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {activeMatch.vibe_score}% Match
              </button>
            </div>
          </div>

          {/* Optional Recap Banner */}
          {recap && (
            <div className="border-b border-champagne-deep/20 bg-champagne-deep/10 px-4 py-2.5 text-xs text-champagne-soft">
              <span className="font-bold text-champagne-soft">Thread Recap: </span>
              {recap.summary}
            </div>
          )}

          {/* Message Stream */}
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto [overflow-wrap:anywhere] px-4 py-4">
            {/* Subtle Match Icebreaker Header */}
            <div className="mx-auto max-w-md rounded-2xl border border-ivory/[0.06] bg-ivory/[0.025] px-4 py-2.5 text-center text-[11px] text-taupe">
              Matched with{" "}
              <span className="font-semibold text-ivory-dim">
                {activeMatch.partner.display_name}
              </span>{" "}
              • {activeMatch.partner.intent || "Real chemistry"} •{" "}
              {activeMatch.partner.neighborhood}
            </div>

            {messages.map((m) => {
              const mine = m.sender_id === viewerId;
              const isVoice = m.message_kind === "voice_note";
              const isCheckin = m.message_kind === "voice_checkin";
              const bars = m.waveform || [
                0.35, 0.72, 0.55, 0.88, 0.62, 0.44, 0.9, 0.68, 0.5, 0.82, 0.6,
                0.42, 0.78, 0.92, 0.58, 0.48,
              ];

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
                    className={`max-w-[82%] sm:max-w-[74%] rounded-[1.35rem] px-4 py-2.5 text-[13.5px] leading-relaxed shadow-md ${
                      isCheckin
                        ? "border border-sage/40 bg-gradient-to-br from-sage-deep/20 via-sage-deep/10 to-espresso/50 text-sage-soft"
                        : mine
                        ? isDating
                          ? "rounded-br-md bg-gradient-to-r from-coral to-coral-deep text-ivory"
                          : "rounded-br-md bg-gradient-to-r from-champagne-deep to-coral-deep text-ivory"
                        : "rounded-bl-md border border-ivory/10 bg-ivory/[0.07] text-ivory"
                    }`}
                  >
                    {m.is_ai_icebreaker && (
                      <div className="mb-1 inline-flex items-center gap-1 rounded-full bg-espresso/25 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ivory/90">
                        <Wand2 className="h-2.5 w-2.5" />
                        Wingman Opener
                      </div>
                    )}

                    {isCheckin ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sage-soft">
                          <PhoneCall className="h-3.5 w-3.5" />
                          Voice Vibe Check-In
                        </div>
                        <p className="text-xs leading-relaxed">{m.content}</p>
                        {!mine && !m.content.includes("accepted") && (
                          <button
                            type="button"
                            onClick={() => handleVoiceCheckin("accept")}
                            className="rounded-xl bg-sage px-3 py-1.5 text-[11px] font-bold text-espresso hover:bg-sage-soft"
                          >
                            Accept 5-Min Voice Check-In
                          </button>
                        )}
                      </div>
                    ) : isVoice ? (
                      <div className="space-y-2">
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
                    ) : (
                      <p>{m.content}</p>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Live Animated Typing Bubble */}
            {partnerTyping && (
              <div className="flex items-end gap-2">
                <Avatar
                  src={activeMatch.partner.avatar_url}
                  name={activeMatch.partner.display_name}
                  size="xs"
                  className="mb-1 shrink-0"
                />
                <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-ivory/10 bg-ivory/[0.07] px-4 py-3">
                  <span className="h-1.5 w-1.5 rounded-full bg-coral-soft animate-bounce" />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-champagne animate-bounce"
                    style={{ animationDelay: "0.15s" }}
                  />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-champagne animate-bounce"
                    style={{ animationDelay: "0.3s" }}
                  />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Collapsible AI Wingman Tray */}
          <div className="border-t border-ivory/[0.07] bg-espresso/35 px-4 py-2">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  wingman ? setWingmanOpen((o) => !o) : handleLoadWingman()
                }
                disabled={loadingWingman}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-champagne-soft hover:text-champagne-soft"
              >
                <Wand2 className="h-3.5 w-3.5" />
                {loadingWingman
                  ? "Crafting personalized openers..."
                  : "AI Wingman Openers"}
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
                    onClick={() => handleSend(opt.message, true)}
                    className="rounded-xl border border-ivory/10 bg-ivory/[0.04] p-2.5 text-left transition hover:border-coral-soft/40 hover:bg-coral/10"
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider text-coral-pale">
                      {opt.style.replace("_", " ")}
                    </div>
                    <p className="mt-1 line-clamp-3 text-[11px] leading-snug text-ivory-dim">
                      {opt.message}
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

          {/* Composer Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend(draft, false);
            }}
            className="flex items-center gap-2 border-t border-ivory/[0.08] bg-espresso/45 p-3"
          >
            <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-ivory/[0.12] bg-smoked-2/80 p-1.5 shadow-warm transition focus-within:border-coral/50">
            <button
              type="button"
              onClick={handleSendVoiceNote}
              disabled={sendingVoice}
              aria-label="Record and send a voice note"
              className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-champagne/35 bg-champagne/[0.08] px-3 text-xs font-bold text-champagne-soft transition hover:bg-champagne/[0.16] active:scale-95 disabled:opacity-40"
            >
              <Mic className="h-4 w-4" />
              <span className="hidden md:inline">{sendingVoice ? "Sending…" : "Voice Note"}</span>
            </button>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Message ${activeMatch.partner.display_name.split(" ")[0]}...`}
              aria-label={`Message ${activeMatch.partner.display_name}`}
              className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-sm text-ivory placeholder-taupe-dim focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label="Send message"
              className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-coral px-5 text-xs font-bold text-ivory shadow-coral transition hover:bg-coral-soft active:scale-95 disabled:opacity-35 disabled:shadow-none"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
