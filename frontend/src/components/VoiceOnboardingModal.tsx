"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Lock,
  Mic,
  Play,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { getWsBase, roxaApi } from "@/lib/api";
import type {
  ActiveMode,
  ExtractedVibeDNA,
  OnboardingCompleteResponse,
  Profile,
} from "@/lib/types";

interface VoiceOnboardingModalProps {
  open: boolean;
  onClose: () => void;
  viewerId: string;
  activeMode: ActiveMode;
  onCompleted: (updatedProfile: Profile, dna: ExtractedVibeDNA) => void;
}

interface TurnBubble {
  role: "assistant" | "user";
  text: string;
  audioWavBase64?: string;
  waveform?: number[];
  ttftMs?: number;
  provider?: string;
}

const DEMO_SPOKEN_CLIPS: Record<ActiveMode, string[]> = {
  dating: [
    "My ideal Tuesday night is hitting a dim Mission vinyl listening bar, splitting spicy galbi or rice cakes after, and debating weird sci-fi or A24 movie endings.",
    "Humor is dry deadpan mixed with warm teasing. I way prefer trading a 15-second voice note and grabbing an espresso tonic within two days over endless texting marathons.",
    "I click hard with curious builders, artists, or food nerds who are kind to bartenders and actually follow through. Hard dealbreakers are flakiness and stiff job-interview dinners.",
  ],
  social: [
    "Lately I love pulling a small crew together for Saturday rooftop open decks with vinyl house records, or an evening bouldering session followed by birria tacos.",
    "Keep communication super direct and low-ego — drop a quick voice note with a real time and neighborhood spot, zero flaky 'we should hang sometime' loops.",
    "Looking for music heads, climbers, and creative friends who welcome newcomers and bring good energy without pretentious networking vibes.",
  ],
};

function encodePcm16WavBase64(samples: Float32Array, sampleRate = 16000): string {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  let binary = "";
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function makeSynthetic16kWavBase64(): string {
  const sr = 16000;
  const samples = new Float32Array(Math.floor(sr * 0.35));
  for (let i = 0; i < samples.length; i++) {
    samples[i] = 0.22 * Math.sin((2 * Math.PI * 293.66 * i) / sr);
  }
  return encodePcm16WavBase64(samples, sr);
}

export function VoiceOnboardingModal({
  open,
  onClose,
  viewerId,
  activeMode,
  onCompleted,
}: VoiceOnboardingModalProps) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [turns, setTurns] = useState<TurnBubble[]>([]);
  const [streamingDraft, setStreamingDraft] = useState<string>("");
  const [turnIndex, setTurnIndex] = useState<number>(0);
  const [readyToComplete, setReadyToComplete] = useState<boolean>(false);

  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [liveCaption, setLiveCaption] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  const [extracting, setExtracting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Local-first privacy toggles
  const [storeExcerptsConsent, setStoreExcerptsConsent] = useState<boolean>(true);
  const [storeAudioConsent, setStoreAudioConsent] = useState<boolean>(false);

  const [completedResult, setCompletedResult] =
    useState<OnboardingCompleteResponse | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const speechRecRef = useRef<any>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setTurns([]);
    setStreamingDraft("");
    setTurnIndex(0);
    setReadyToComplete(false);
    setCompletedResult(null);
    setError(null);
    setLiveCaption("");

    const wsUrl = `${getWsBase()}/ws/onboarding/interview?user_id=${encodeURIComponent(
      viewerId
    )}&mode=${encodeURIComponent(activeMode)}`;

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (evt) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === "token") {
            setStreamingDraft((prev) => prev + String(msg.delta || ""));
          } else if (msg.type === "interviewer_turn") {
            setSessionId(msg.session_id);
            setStreamingDraft("");
            setTurnIndex(Number(msg.turn_index || 0));
            setReadyToComplete(Boolean(msg.ready_to_complete));
            setTurns((prev) => [
              ...prev,
              {
                role: "assistant",
                text: msg.interviewer_text,
                audioWavBase64: msg.audio_wav_base64,
                waveform: msg.waveform,
                ttftMs: msg.ttft_ms,
                provider: msg.provider,
              },
            ]);
            setBusy(false);
          } else if (msg.type === "moderation_blocked") {
            setError(`Roxa Safety Guard blocked turn: ${msg.reason}`);
            setBusy(false);
          } else if (msg.type === "onboarding_complete" && msg.result) {
            const res = msg.result as OnboardingCompleteResponse;
            setCompletedResult(res);
            setExtracting(false);
            onCompleted(res.profile, res.vibe_dna);
          } else if (msg.type === "error") {
            setError(String(msg.detail || "Voice interview error"));
            setBusy(false);
            setExtracting(false);
          }
        } catch {
          // ignore parse error
        }
      };

      ws.onerror = () => {
        // Fallback to REST session start if WS unavailable
        if (!cancelled && turns.length === 0) {
          roxaApi
            .startOnboarding(viewerId, activeMode)
            .then((s) => {
              if (cancelled) return;
              setSessionId(s.session_id);
              setTurns([
                {
                  role: "assistant",
                  text: s.interviewer_text,
                  audioWavBase64: s.audio_wav_base64,
                  waveform: s.waveform,
                },
              ]);
            })
            .catch((e) => {
              if (!cancelled)
                setError(
                  e instanceof Error ? e.message : "Could not start interview"
                );
            });
        }
      };
    } catch {
      // REST fallback handled if WS constructor throws
    }

    return () => {
      cancelled = true;
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, viewerId, activeMode]);

  function playWavBase64(b64?: string) {
    if (!b64) return;
    try {
      const audio = new Audio(`data:audio/wav;base64,${b64}`);
      void audio.play();
    } catch {
      // ignore autoplay block
    }
  }

  async function startMicCapture() {
    setError(null);
    setLiveCaption("");
    pcmChunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext({ sampleRate: 16000 });
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = (e) => {
        const input = e.inputBuffer.getChannelData(0);
        pcmChunksRef.current.push(new Float32Array(input));
      };
      source.connect(proc);
      proc.connect(ctx.destination);

      // Optional browser Web Speech live captioning alongside 16 kHz PCM capture
      const w = window as unknown as Record<string, unknown>;
      const SpeechRec = (w.SpeechRecognition || w.webkitSpeechRecognition) as
        | (new () => {
            continuous: boolean;
            interimResults: boolean;
            lang: string;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            onresult: ((ev: any) => void) | null;
            start: () => void;
            stop: () => void;
          })
        | undefined;
      if (SpeechRec) {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "en-US";
        rec.onresult = (ev) => {
          let txt = "";
          for (let i = 0; i < ev.results.length; i++) {
            txt += ev.results[i][0].transcript + " ";
          }
          setLiveCaption(txt.trim());
        };
        rec.start();
        speechRecRef.current = rec;
      }
      setIsRecording(true);
    } catch {
      setError(
        "Microphone permission unavailable — use a 1-Tap Simulated Voice Clip below to test the 16 kHz WAV pipeline!"
      );
    }
  }

  async function stopMicAndSend() {
    setIsRecording(false);
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        await audioCtxRef.current.close();
      } catch {
        // ignore
      }
      audioCtxRef.current = null;
    }

    const totalLen = pcmChunksRef.current.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(Math.max(1600, totalLen));
    let offset = 0;
    for (const chunk of pcmChunksRef.current) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    const wavB64 = encodePcm16WavBase64(merged, 16000);
    const fallbackClip =
      DEMO_SPOKEN_CLIPS[activeMode][
        Math.min(turnIndex, DEMO_SPOKEN_CLIPS[activeMode].length - 1)
      ];
    await sendSpokenTurn(liveCaption.trim() || fallbackClip, wavB64);
    setLiveCaption("");
  }

  async function sendSpokenTurn(transcriptText: string, wavBase64?: string) {
    if (!transcriptText.trim() || busy) return;
    setError(null);
    setBusy(true);
    const wavPayload = wavBase64 || makeSynthetic16kWavBase64();

    setTurns((prev) => [...prev, { role: "user", text: transcriptText.trim() }]);

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "voice_turn",
          audio_wav_base64: wavPayload,
          transcript: transcriptText.trim(),
          store_audio_consent: storeAudioConsent,
          store_excerpts_consent: storeExcerptsConsent,
        })
      );
      return;
    }

    // REST fallback
    if (!sessionId) {
      setBusy(false);
      return;
    }
    try {
      const res = await roxaApi.submitOnboardingTurn(viewerId, {
        session_id: sessionId,
        audio_wav_base64: wavPayload,
        transcript: transcriptText.trim(),
        store_audio_consent: storeAudioConsent,
        store_excerpts_consent: storeExcerptsConsent,
      });
      setTurnIndex(res.turn_index);
      setReadyToComplete(res.ready_to_complete);
      setTurns((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.interviewer_text,
          audioWavBase64: res.audio_wav_base64,
          waveform: res.waveform,
          ttftMs: res.ttft_ms,
          provider: res.provider,
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Voice turn failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleExtractVibeDna() {
    setError(null);
    setExtracting(true);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "finalize",
          store_audio_consent: storeAudioConsent,
          store_excerpts_consent: storeExcerptsConsent,
        })
      );
      return;
    }
    if (!sessionId) {
      setExtracting(false);
      return;
    }
    try {
      const res = await roxaApi.completeOnboarding(viewerId, {
        session_id: sessionId,
        store_audio_consent: storeAudioConsent,
        store_excerpts_consent: storeExcerptsConsent,
      });
      setCompletedResult(res);
      onCompleted(res.profile, res.vibe_dna);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to extract Vibe DNA");
    } finally {
      setExtracting(false);
    }
  }

  if (!open) return null;

  const isDating = activeMode === "dating";
  const nextSampleClip =
    DEMO_SPOKEN_CLIPS[activeMode][
      Math.min(turnIndex, DEMO_SPOKEN_CLIPS[activeMode].length - 1)
    ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-espresso/75 p-4 backdrop-blur-md">
      <div role="dialog" aria-modal="true" aria-label="Voice vibe interview" className="animate-modal-in flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[2rem] border border-champagne/20 bg-smoked shadow-warm-lg">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-ivory/10 px-6 py-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-coral-soft">
              <Mic className="h-3.5 w-3.5" />
              Zero-Typing Spoken Vibe Interview • 16 kHz WAV → Qwen4 MLX
            </div>
            <h2 className="mt-0.5 font-display text-2xl font-semibold text-ivory">
              {completedResult
                ? "Your Dual-Vector Vibe DNA Is Live"
                : "Talk Like a Friend — Zero Bio Forms"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice interview"
            className="flex shrink-0 items-center gap-1 rounded-full border border-ivory/10 px-3 py-1.5 text-xs font-semibold text-taupe transition hover:bg-ivory/10 hover:text-ivory active:scale-95"
          >
            Close
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {/* Local-First Privacy Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sage/20 bg-sage-deep/10 px-3.5 py-2.5 text-xs text-sage-soft">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Lock className="h-3.5 w-3.5 text-sage" />
              Local-First Privacy: raw 16 kHz audio discarded by default
            </span>
            <div className="flex items-center gap-3 text-[11px]">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={storeExcerptsConsent}
                  onChange={(e) => setStoreExcerptsConsent(e.target.checked)}
                  className="accent-sage"
                />
                Save quotable excerpts
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-taupe-soft">
                <input
                  type="checkbox"
                  checked={storeAudioConsent}
                  onChange={(e) => setStoreAudioConsent(e.target.checked)}
                  className="accent-coral-soft"
                />
                Retain raw audio
              </label>
            </div>
          </div>

          {error && (
            <div className="rounded-2xl border border-coral/35 bg-coral/15 px-4 py-2.5 text-xs text-coral-pale">
              {error}
            </div>
          )}

          {!completedResult ? (
            <>
              {/* Spoken Conversation Stream */}
              <div className="space-y-3">
                {turns.map((t, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${
                      t.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        t.role === "user"
                          ? isDating
                            ? "bg-gradient-to-r from-coral to-coral-deep text-ivory"
                            : "bg-gradient-to-r from-champagne-deep to-coral-deep text-ivory"
                          : "border border-ivory/10 bg-ivory/[0.05] text-ivory"
                      }`}
                    >
                      <p>{t.text}</p>
                      {t.role === "assistant" && t.audioWavBase64 && (
                        <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-ivory/10 pt-2 text-[11px] text-taupe">
                          <button
                            type="button"
                            onClick={() => playWavBase64(t.audioWavBase64)}
                            className="inline-flex items-center gap-1.5 font-semibold text-ivory hover:text-coral-pale"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            Play 16 kHz Host Voice
                          </button>
                          <span className="inline-flex items-center gap-1">
                            <Volume2 className="h-3 w-3 text-champagne" />
                            {t.provider ? `${t.provider}` : "local-tts"}
                            {t.ttftMs ? ` • TTFT ${t.ttftMs}ms` : ""}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {streamingDraft && (
                  <div className="max-w-[85%] rounded-2xl border border-champagne/30 bg-champagne-deep/10 px-4 py-3 text-sm text-ivory">
                    {streamingDraft}
                    <span className="ml-1 inline-block h-3 w-1.5 animate-pulse bg-champagne" />
                  </div>
                )}
              </div>

              {/* Controls: Live 16 kHz Mic OR 1-Tap Spoken Turn */}
              <div className="rounded-[1.75rem] border border-ivory/10 bg-espresso/40 p-5 space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-ivory">
                      Step {Math.min(turnIndex + 1, 3)} of 3 — just talk
                    </span>
                    <span className={isRecording ? "text-coral-soft" : "text-taupe"}>
                      {isRecording ? "● Recording… tap Stop when done" : "Zero typing required"}
                    </span>
                  </div>
                  <div className="mt-2.5 flex gap-1.5" role="progressbar" aria-valuenow={Math.min(turnIndex + 1, 3)} aria-valuemin={1} aria-valuemax={3} aria-label="Interview progress">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className={`h-1.5 flex-1 rounded-full transition-all duration-500 ${
                          i < turnIndex ? "bg-champagne" : i === turnIndex ? "bg-coral" : "bg-ivory/[0.12]"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {liveCaption && (
                  <p className="rounded-xl bg-ivory/[0.04] px-3 py-2 text-xs italic text-ivory-dim">
                    &ldquo;{liveCaption}&rdquo;
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  {!isRecording ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={startMicCapture}
                      aria-label="Tap to speak your answer"
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-coral py-3.5 text-sm font-bold text-ivory shadow-coral transition hover:bg-coral-soft active:scale-[0.98] disabled:opacity-40"
                    >
                      <Mic className="h-4 w-4" />
                      Tap to Speak
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopMicAndSend}
                      aria-label="Stop recording and send"
                      className="animate-audio-ring inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-champagne py-3.5 text-sm font-bold text-espresso shadow-warm transition hover:bg-champagne-soft active:scale-[0.98]"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      Stop &amp; Send
                    </button>
                  )}

                  {turnIndex < 3 && (
                    <button
                      type="button"
                      disabled={busy || isRecording}
                      onClick={() => sendSpokenTurn(nextSampleClip)}
                      className="rounded-full border border-ivory/15 bg-ivory/[0.05] px-4 py-3 text-xs font-semibold text-ivory-dim transition hover:border-champagne/40 hover:bg-ivory/10 active:scale-95 disabled:opacity-40"
                    >
                      No mic? Use sample clip #{turnIndex + 1}
                    </button>
                  )}
                </div>

                {(readyToComplete || turnIndex >= 1) && (
                  <button
                    type="button"
                    disabled={extracting || busy}
                    onClick={handleExtractVibeDna}
                    className="flex w-full items-center justify-center gap-2 rounded-full border border-champagne/45 bg-champagne/[0.1] py-3.5 text-sm font-bold text-champagne-soft transition hover:bg-champagne/[0.18] active:scale-[0.98] disabled:opacity-40"
                  >
                    <Sparkles className="h-4 w-4" />
                    {extracting
                      ? "Building your Vibe DNA…"
                      : readyToComplete
                      ? "Finish — save my Vibe DNA"
                      : "Finish early — save my Vibe DNA"}
                  </button>
                )}
              </div>
            </>
          ) : (
            /* Extracted Dual-Vector Vibe DNA Showcase Card */
            <div className="space-y-4">
              <div className="rounded-2xl border border-sage/30 bg-sage-deep/10 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sage-soft">
                    <CheckCircle2 className="h-4 w-4" />
                    Dual Vectors Embedded in Qdrant (`roxa_vibes`, 384-dim Cosine)
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-taupe">
                    <Cpu className="h-3.5 w-3.5 text-champagne" />
                    {completedResult.provider}/{completedResult.model} (
                    {completedResult.latency_ms}ms)
                  </span>
                </div>
                <h3 className="mt-2 text-base font-bold text-ivory">
                  {completedResult.vibe_dna.persona_headline}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-ivory-dim">
                  {completedResult.vibe_dna.synthesized_bio}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-coral/25 bg-coral/10 p-3.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-coral-pale">
                    Vector 1 • Who I Am
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-ivory-dim">
                    {completedResult.vibe_dna.who_i_am_summary}
                  </p>
                </div>
                <div className="rounded-2xl border border-champagne/25 bg-champagne-deep/10 p-3.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-champagne-soft">
                    Vector 2 • Who I Vibe With
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-ivory-dim">
                    {completedResult.vibe_dna.who_i_vibe_with_summary}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-2xl border border-ivory/10 bg-ivory/[0.03] p-3.5">
                  <div className="font-semibold text-taupe-soft">
                    Values &amp; Humor Style
                  </div>
                  <p className="mt-1 text-taupe">
                    Values: {completedResult.vibe_dna.core_values.join(", ")}
                  </p>
                  <p className="mt-1 text-taupe">
                    Humor: {completedResult.vibe_dna.humor_style}
                  </p>
                </div>
                <div className="rounded-2xl border border-ivory/10 bg-ivory/[0.03] p-3.5">
                  <div className="font-semibold text-taupe-soft">
                    Cadence &amp; Dealbreakers
                  </div>
                  <p className="mt-1 text-taupe">
                    Cadence: {completedResult.vibe_dna.communication_cadence}
                  </p>
                  <p className="mt-1 text-coral-pale">
                    Dealbreakers:{" "}
                    {completedResult.vibe_dna.dealbreakers.join(" • ")}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-2xl bg-ivory py-3 text-xs font-bold text-espresso transition hover:bg-ivory-dim"
              >
                View My Updated Dual-Vector Daily Slate →
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
