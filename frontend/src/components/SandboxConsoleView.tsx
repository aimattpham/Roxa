"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  Mic,
  Phone,
  RotateCcw,
  Shield,
  Sparkles,
  Video,
  Volume2,
} from "lucide-react";
import { platformApi, type SandboxPersonaItem } from "@/lib/platformApi";

interface SandboxConsoleViewProps {
  viewerId: string;
  onToast: (msg: string) => void;
}

const SAMPLE_PROMPTS = [
  "Hey! What's been the most interesting part of your week so far?",
  "I produce electronic music and build AI apps — what's your favorite creative outlet?",
  "Want to do a quick 15-minute video call this week instead of guessing?",
  "What does a great ordinary Sunday look like for you?",
];

export function SandboxConsoleView({ viewerId, onToast }: SandboxConsoleViewProps) {
  const [status, setStatus] = useState<{
    ai_dating_sandbox_enabled: boolean;
    sandbox_sim_voice_enabled: boolean;
    sandbox_sim_video_enabled: boolean;
    persona_count: number;
    avatar_status: {
      provider: string;
      realtime_video_available: boolean;
      disclosure: string;
      missing_dependencies: string[];
    };
    developer_profile: {
      display_name: string;
      age: number;
      height: string;
      background: string;
      city: string;
      bio: string;
    };
  } | null>(null);
  const [personas, setPersonas] = useState<SandboxPersonaItem[]>([]);
  const [activePersona, setActivePersona] = useState<SandboxPersonaItem | null>(null);
  const [simMode, setSimMode] = useState<"live_voice_call" | "live_video_call">("live_voice_call");
  const [transcript, setTranscript] = useState<{ speaker: string; text: string }[]>([]);
  const [coaching, setCoaching] = useState<{
    disclaimer: string;
    overall_score: number;
    dimensions: { metric: string; score: number; evidence: string }[];
    alternative_phrasings: { instead_of: string; try: string }[];
  } | null>(null);
  const [listening, setListening] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadSandbox = useCallback(async () => {
    try {
      const st = await platformApi.getSandboxStatus(viewerId);
      setStatus(st);
      if (st.ai_dating_sandbox_enabled) {
        const list = await platformApi.listSandboxPersonas(viewerId);
        setPersonas(list);
        setActivePersona((prev) => prev || list[0] || null);
      } else {
        setPersonas([]);
      }
    } catch {
      /* Sandbox disabled in production (fail closed) */
    }
  }, [viewerId]);

  useEffect(() => {
    loadSandbox();
  }, [loadSandbox]);

  async function toggleFlag(patch: {
    ai_dating_sandbox_enabled?: boolean;
    sandbox_sim_voice_enabled?: boolean;
    sandbox_sim_video_enabled?: boolean;
  }) {
    try {
      await platformApi.toggleSandbox(viewerId, patch);
      await loadSandbox();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not toggle sandbox");
    }
  }

  async function sendSimulatedUtterance(utterance: string) {
    if (!activePersona) return;
    try {
      setTranscript((prev) => [...prev, { speaker: "Matt", text: utterance }]);
      const res = await platformApi.simulateSandboxTurn(viewerId, {
        persona_id: activePersona.id,
        utterance,
        mode: simMode,
      });
      setTranscript((prev) => [
        ...prev,
        { speaker: res.persona_name, text: res.reply_text },
      ]);
      if (res.audio_wav_base64 && typeof Audio !== "undefined") {
        const audio = new Audio(`data:audio/wav;base64,${res.audio_wav_base64}`);
        audioRef.current = audio;
        audio.play().catch(() => {});
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Simulated turn failed");
    }
  }

  function speakViaMicrophone() {
    if (typeof window === "undefined") return;
    type SpeechRecInstance = {
      lang: string;
      interimResults: boolean;
      onresult: ((e: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      onToast("Browser SpeechRecognition unavailable — tap a spoken opener below.");
      return;
    }
    const rec = new SR();
    rec.lang = "en-US";
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (e) => {
      setListening(false);
      const text = e.results?.[0]?.[0]?.transcript;
      if (text) sendSimulatedUtterance(text);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  if (!status) return null;

  return (
    <section className="luxury-card rounded-[2rem] border border-champagne/30 p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-champagne-soft">
            <Shield className="h-3.5 w-3.5" />
            Developer-Only Private AI Dating Sandbox · Strictly Isolated from Production
          </div>
          <h2 className="mt-1 font-display text-xl font-semibold text-ivory">
            AI Dating Sandbox ({status.persona_count} Synthetic Latina Personas)
          </h2>
          <p className="mt-0.5 text-xs text-taupe">
            Test Profile: {status.developer_profile.display_name}, {status.developer_profile.age} ·{" "}
            {status.developer_profile.height} · {status.developer_profile.background} ·{" "}
            {status.developer_profile.city}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              toggleFlag({
                ai_dating_sandbox_enabled: !status.ai_dating_sandbox_enabled,
              })
            }
            className={`rounded-full px-4 py-2 text-xs font-bold ${
              status.ai_dating_sandbox_enabled
                ? "bg-sage/25 text-sage-soft border border-sage/40"
                : "bg-ivory/10 text-taupe-soft border border-ivory/15"
            }`}
          >
            AI Dating Sandbox = {status.ai_dating_sandbox_enabled ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            onClick={() =>
              toggleFlag({
                sandbox_sim_voice_enabled: !status.sandbox_sim_voice_enabled,
              })
            }
            className="rounded-full border border-ivory/15 px-3 py-1.5 text-[11px] font-semibold text-ivory"
          >
            Sim Voice: {status.sandbox_sim_voice_enabled ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            onClick={() =>
              toggleFlag({
                sandbox_sim_video_enabled: !status.sandbox_sim_video_enabled,
              })
            }
            className="rounded-full border border-ivory/15 px-3 py-1.5 text-[11px] font-semibold text-ivory"
          >
            Sim Video: {status.sandbox_sim_video_enabled ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            onClick={async () => {
              await platformApi.resetSandbox(viewerId);
              setTranscript([]);
              setCoaching(null);
              onToast("Sandbox simulation history cleared & 20 personas reset.");
            }}
            className="inline-flex items-center gap-1 rounded-full border border-coral/35 bg-coral/10 px-3 py-1.5 text-[11px] font-semibold text-coral-pale"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Sandbox
          </button>
        </div>
      </div>

      {/* Honest Avatar Fallback Disclosure */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-champagne/25 bg-champagne/[0.06] p-3 text-xs text-champagne-soft">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <span className="font-bold">Avatar Engine ({status.avatar_status.provider}):</span>{" "}
          {status.avatar_status.disclosure}
        </div>
      </div>

      {status.ai_dating_sandbox_enabled && personas.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* 20 Persona Selector */}
          <div className="max-h-96 space-y-2 overflow-y-auto pr-1 lg:col-span-5">
            {personas.map((p) => {
              const selected = activePersona?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setActivePersona(p);
                    setTranscript([]);
                    setCoaching(null);
                  }}
                  className={`w-full rounded-2xl border p-3 text-left transition ${
                    selected
                      ? "border-coral bg-coral/15"
                      : "border-ivory/10 bg-ivory/[0.03] hover:border-ivory/25"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-ivory">
                      {p.name}, {p.age} · {p.heritage}
                    </span>
                    <span className="rounded-full bg-ivory/10 px-2 py-0.5 text-[10px] font-bold text-champagne-soft">
                      {p.preference_alignment.preference_alignment_score ?? "—"}% Align
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-taupe">
                    {p.occupation} · {p.city} ·{" "}
                    <span className={p.accepts_match ? "text-sage-soft" : "text-coral-pale"}>
                      {p.accepts_match ? p.compatibility_tier : "declines match"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Live Simulated Voice / Video Call + Private Coaching */}
          {activePersona && (
            <div className="space-y-3 rounded-3xl border border-ivory/10 bg-espresso/50 p-4 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-ivory">
                    {activePersona.name}, {activePersona.age}{" "}
                    <span className="ml-1 rounded-full bg-champagne/20 px-2 py-0.5 text-[10px] text-champagne-soft">
                      SYNTHETIC SANDBOX
                    </span>
                  </div>
                  <div className="text-[11px] text-taupe">
                    {activePersona.bilingual} · {activePersona.availability_label}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSimMode("live_voice_call")}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold ${
                      simMode === "live_voice_call"
                        ? "bg-coral text-ivory"
                        : "border border-ivory/15 text-taupe"
                    }`}
                  >
                    <Phone className="h-3 w-3" />
                    Voice
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimMode("live_video_call")}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold ${
                      simMode === "live_video_call"
                        ? "bg-coral text-ivory"
                        : "border border-ivory/15 text-taupe"
                    }`}
                  >
                    <Video className="h-3 w-3" />
                    Video Sim
                  </button>
                </div>
              </div>

              <p className="rounded-xl bg-ivory/[0.04] p-2.5 text-xs italic text-ivory-dim">
                &ldquo;{activePersona.intro_script}&rdquo;
              </p>

              {/* Transcript */}
              <div className="max-h-44 space-y-2 overflow-y-auto rounded-2xl border border-ivory/[0.08] bg-espresso/60 p-3 text-xs">
                {transcript.length === 0 ? (
                  <p className="text-taupe">
                    Tap the mic to speak to {activePersona.name} or pick a spoken starter below.
                  </p>
                ) : (
                  transcript.map((t, i) => (
                    <div
                      key={i}
                      className={t.speaker === "Matt" ? "text-coral-pale" : "text-ivory"}
                    >
                      <span className="font-bold">{t.speaker}:</span> {t.text}
                    </div>
                  ))
                )}
              </div>

              {/* Voice Microphone + Quick Spoken Starters (Zero Typing!) */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={speakViaMicrophone}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-ivory ${
                    listening ? "bg-sage animate-pulse" : "bg-coral shadow-coral"
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" />
                  {listening ? "Listening..." : "Speak via Mic"}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await platformApi.getSandboxCoaching(viewerId, activePersona.id);
                    setCoaching(res.coaching);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-champagne/40 bg-champagne/10 px-3.5 py-2 text-xs font-bold text-champagne-soft"
                >
                  <Award className="h-3.5 w-3.5" />
                  Private Coaching Rubric (0-100)
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_PROMPTS.map((sp, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => sendSimulatedUtterance(sp)}
                    className="inline-flex items-center gap-1 rounded-full border border-ivory/10 bg-ivory/[0.04] px-2.5 py-1 text-[11px] text-taupe-soft hover:border-coral/40 hover:text-ivory"
                  >
                    <Volume2 className="h-3 w-3 text-coral-soft" />
                    {sp.slice(0, 42)}…
                  </button>
                ))}
              </div>

              {/* Private Behavioral Coaching Output */}
              {coaching && (
                <div className="space-y-2 rounded-2xl border border-champagne/30 bg-champagne/[0.06] p-3 text-xs">
                  <div className="flex items-center justify-between font-bold text-ivory">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="h-3.5 w-3.5 text-champagne" />
                      Private Coaching Score: {coaching.overall_score}/100
                    </span>
                  </div>
                  <p className="text-[11px] text-taupe">{coaching.disclaimer}</p>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {coaching.dimensions.map((d) => (
                      <div key={d.metric} className="rounded-xl bg-espresso/50 p-2">
                        <div className="flex justify-between font-semibold text-ivory">
                          <span>{d.metric}</span>
                          <span className="text-champagne-soft">{d.score}</span>
                        </div>
                        <div className="text-[10px] text-taupe">{d.evidence}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
