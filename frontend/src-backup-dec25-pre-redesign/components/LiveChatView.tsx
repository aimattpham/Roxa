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
  PhoneCall,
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
  MatchItem,
  PacingSignal,
  WingmanResponse,
} from "@/lib/types";
import { Avatar } from "./Avatar";

interface LiveChatViewProps {
  matches: MatchItem[];
  activeMatchId: string | null;
  onSelectMatch: (matchId: string) => void;
  viewerId: string;
  activeMode: ActiveMode;
  onOpenCompatibility: (targetUserId: string) => void;
}

export function LiveChatView({
  matches,
  activeMatchId,
  onSelectMatch,
  viewerId,
  activeMode,
  onOpenCompatibility,
}: LiveChatViewProps) {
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

  const wsRef = useRef<WebSocket | null>(null);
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
          setMessages(msgs);
          setPacing(pacingData);
        }
      })
      .catch(() => {});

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
    wsRef.current = ws;

    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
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
      ws.close();
      wsRef.current = null;
    };
  }, [activeMatch?.id, viewerId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, partnerTyping]);

  // Safety-net sync if WS drops right after sending so her live reply always renders
  function scheduleFallbackSync(matchId: string) {
    setTimeout(() => {
      roxaApi
        .getMessages(viewerId, matchId)
        .then((fresh) => {
          setMessages((prev) => (fresh.length >= prev.length ? fresh : prev));
          setPartnerTyping(false);
        })
        .catch(() => {});
    }, 2800);
  }

  async function handleSend(text: string, isAiIcebreaker = false) {
    if (!activeMatch || !text.trim()) return;
    setSafetyError(null);
    const clean = text.trim();

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "message",
          content: clean,
          is_ai_icebreaker: isAiIcebreaker,
        })
      );
      setDraft("");
      setWingmanOpen(false);
      scheduleFallbackSync(activeMatch.id);
      return;
    }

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
      setDraft("");
      setWingmanOpen(false);
      setPartnerTyping(true);
      scheduleFallbackSync(activeMatch.id);
    } catch (err) {
      setSafetyError(
        err instanceof Error ? err.message : "Could not send message"
      );
    }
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
      setPartnerTyping(true);
      scheduleFallbackSync(activeMatch.id);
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
      setPartnerTyping(true);
      scheduleFallbackSync(activeMatch.id);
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
        <Sparkles className="h-8 w-8 text-rose-400" />
        <h3 className="mt-3 text-lg font-bold text-white">No matches yet</h3>
        <p className="mt-1 max-w-sm text-xs text-zinc-400">
          Head over to Discover and tap Spark &amp; Chat on anyone whose vibe
          clicks.
        </p>
      </div>
    );
  }

  return (
    <div className="luxury-card grid h-[calc(100dvh-10.5rem)] min-h-[560px] overflow-hidden rounded-[2rem] md:h-[calc(100vh-8.5rem)] md:grid-cols-[310px_1fr]">
      {/* Left Pane: Online Story Strip + Matches Inbox */}
      <div
        className={`flex flex-col border-r border-white/[0.08] bg-black/25 ${
          mobileShowThread ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="border-b border-white/[0.07] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold tracking-tight text-white">
              Matches &amp; Messages
            </h2>
            <span className="rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-200">
              {matches.length} Live
            </span>
          </div>

          {/* Search Matches */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search matches..."
              className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2 pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:border-rose-400/50 focus:outline-none"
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
                  <div className="rounded-full bg-gradient-to-tr from-rose-500 via-fuchsia-500 to-amber-300 p-[2px] transition group-hover:scale-105">
                    <div className="rounded-full bg-[#0A0A10] p-[2px]">
                      <Avatar
                        src={m.partner.avatar_url}
                        name={m.partner.display_name}
                        online={m.partner.online}
                        size="sm"
                      />
                    </div>
                  </div>
                  <span className="max-w-[52px] truncate text-[10px] font-medium text-zinc-300">
                    {m.partner.display_name.split(" ")[0]}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scrollable Conversation List */}
        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04]">
          {filteredMatches.map((m) => {
            const selected = activeMatch?.id === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onSelectMatch(m.id);
                  setMobileShowThread(true);
                }}
                className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition ${
                  selected
                    ? "bg-gradient-to-r from-rose-500/15 to-transparent border-l-2 border-rose-500"
                    : "hover:bg-white/[0.04]"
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
                    <span className="truncate text-sm font-semibold text-white">
                      {m.partner.display_name}
                    </span>
                    <span className="shrink-0 rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] font-bold text-rose-300">
                      {m.vibe_score}%
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-zinc-400">
                    {m.last_message_preview ||
                      `${m.partner.neighborhood} • Say hi!`}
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
          className={`flex min-h-0 flex-col bg-[#0A0A11]/70 ${
            mobileShowThread ? "flex" : "hidden md:flex"
          }`}
        >
          {/* Thread Header */}
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-black/30 px-4 py-3 backdrop-blur-xl">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileShowThread(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-zinc-200 md:hidden"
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
                  <span className="truncate text-sm font-bold text-white">
                    {activeMatch.partner.display_name}, {activeMatch.partner.age}
                  </span>
                  {activeMatch.partner.is_verified && (
                    <BadgeCheck className="h-4 w-4 shrink-0 text-cyan-400" />
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                  <span className="inline-flex items-center gap-1">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        activeMatch.partner.online || wsConnected
                          ? "bg-emerald-400"
                          : "bg-zinc-500"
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

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleVoiceCheckin("propose")}
                disabled={sendingCheckin}
                title="Drop a 5-min Voice Vibe Check-In"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">5m Voice</span>
              </button>
              <button
                type="button"
                onClick={handleRecap}
                disabled={loadingRecap || messages.length === 0}
                title="Summarize conversation"
                className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/10 disabled:opacity-40"
              >
                <FileText className="h-3.5 w-3.5" />
                Recap
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenCompatibility(activeMatch.partner.user_id)
                }
                className="inline-flex items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {activeMatch.vibe_score}%
              </button>
            </div>
          </div>

          {/* Optional Recap Banner */}
          {recap && (
            <div className="border-b border-violet-500/20 bg-violet-500/10 px-4 py-2.5 text-xs text-violet-100">
              <span className="font-bold text-violet-300">Thread Recap: </span>
              {recap.summary}
            </div>
          )}

          {/* Message Stream */}
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {/* Subtle Match Icebreaker Header */}
            <div className="mx-auto max-w-md rounded-2xl border border-white/[0.06] bg-white/[0.025] px-4 py-2.5 text-center text-[11px] text-zinc-400">
              Matched with{" "}
              <span className="font-semibold text-zinc-200">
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
                        ? "border border-emerald-400/40 bg-gradient-to-br from-emerald-500/20 via-teal-500/10 to-black/50 text-emerald-50"
                        : mine
                        ? isDating
                          ? "rounded-br-md bg-gradient-to-r from-rose-500 to-fuchsia-600 text-white"
                          : "rounded-br-md bg-gradient-to-r from-cyan-500 to-violet-600 text-white"
                        : "rounded-bl-md border border-white/10 bg-white/[0.07] text-zinc-100"
                    }`}
                  >
                    {m.is_ai_icebreaker && (
                      <div className="mb-1 inline-flex items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/90">
                        <Wand2 className="h-2.5 w-2.5" />
                        Wingman Opener
                      </div>
                    )}

                    {isCheckin ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          <PhoneCall className="h-3.5 w-3.5" />
                          Voice Vibe Check-In
                        </div>
                        <p className="text-xs leading-relaxed">{m.content}</p>
                        {!mine && !m.content.includes("accepted") && (
                          <button
                            type="button"
                            onClick={() => handleVoiceCheckin("accept")}
                            className="rounded-xl bg-emerald-400 px-3 py-1.5 text-[11px] font-bold text-black hover:bg-emerald-300"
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
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-black shadow transition hover:scale-105"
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
                                    ? "bg-amber-200 animate-eq"
                                    : "bg-white/75"
                                }`}
                              />
                            ))}
                          </div>
                          <Volume2 className="h-3.5 w-3.5 shrink-0 opacity-80" />
                        </div>
                        <p className="border-t border-white/15 pt-1.5 text-xs italic opacity-95">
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
                <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-white/10 bg-white/[0.07] px-4 py-3">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-bounce" />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-fuchsia-400 animate-bounce"
                    style={{ animationDelay: "0.15s" }}
                  />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-bounce"
                    style={{ animationDelay: "0.3s" }}
                  />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Collapsible AI Wingman Tray */}
          <div className="border-t border-white/[0.07] bg-black/35 px-4 py-2">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  wingman ? setWingmanOpen((o) => !o) : handleLoadWingman()
                }
                disabled={loadingWingman}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-fuchsia-300 hover:text-fuchsia-200"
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
                  className="text-[11px] text-zinc-400 hover:text-white"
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
                    className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-left transition hover:border-rose-400/40 hover:bg-rose-500/10"
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                      {opt.style.replace("_", " ")}
                    </div>
                    <p className="mt-1 line-clamp-3 text-[11px] leading-snug text-zinc-200">
                      {opt.message}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {safetyError && (
            <div className="flex items-center gap-2 border-t border-rose-500/30 bg-rose-500/15 px-4 py-2 text-xs text-rose-200">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{safetyError}</span>
            </div>
          )}

          {/* Composer Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend(draft, false);
            }}
            className="flex items-center gap-2 border-t border-white/[0.08] bg-black/45 p-3"
          >
            <button
              type="button"
              onClick={handleSendVoiceNote}
              disabled={sendingVoice}
              title="Send Voice Note"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/35 bg-fuchsia-500/15 text-fuchsia-200 transition hover:bg-fuchsia-500/25 disabled:opacity-40"
            >
              <Mic className="h-4 w-4" />
            </button>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Message ${activeMatch.partner.display_name.split(" ")[0]}...`}
              className="flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-rose-400/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              className={`flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white shadow-lg transition disabled:opacity-35 ${
                isDating
                  ? "bg-gradient-to-r from-rose-500 to-fuchsia-600"
                  : "bg-gradient-to-r from-cyan-500 to-violet-600"
              }`}
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
