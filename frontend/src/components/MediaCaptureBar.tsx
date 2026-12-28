"use client";

import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Video, Captions } from "lucide-react";

export type CaptureMode = "video" | "voice";

export interface CapturedMediaPayload {
  kind: "video_note" | "voice_note";
  transcript: string;
  localVideoUrl?: string;
  durationSec: number;
}

interface MediaCaptureBarProps {
  defaultMode: CaptureMode;
  fallbackPromptText: string;
  sending?: boolean;
  compact?: boolean;
  contextLabel?: string;
  onSend: (payload: CapturedMediaPayload) => Promise<void> | void;
}

export function MediaCaptureBar({
  defaultMode,
  fallbackPromptText,
  sending = false,
  compact = false,
  contextLabel,
  onSend,
}: MediaCaptureBarProps) {
  const [mode, setMode] = useState<CaptureMode>(defaultMode);
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveCaption, setLiveCaption] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const captionRef = useRef<string>("");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const speechRecRef = useRef<any>(null);

  useEffect(() => {
    setMode(defaultMode);
  }, [defaultMode]);

  useEffect(() => {
    return () => {
      cleanupStreams();
    };
  }, []);

  function cleanupStreams() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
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
    if (videoPreviewRef.current) {
      videoPreviewRef.current.srcObject = null;
    }
  }

  function startSpeechRecognition() {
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
    if (!SpeechRec) return;
    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.onresult = (ev) => {
        let txt = "";
        for (let i = 0; i < ev.results.length; i++) {
          txt += ev.results[i][0].transcript + " ";
        }
        const cleaned = txt.trim();
        captionRef.current = cleaned;
        setLiveCaption(cleaned);
      };
      rec.start();
      speechRecRef.current = rec;
    } catch {
      // ignore if speech recognition unavailable
    }
  }

  async function handleStartRecording() {
    if (recording || sending) return;
    setCameraError(null);
    setLiveCaption("");
    captionRef.current = "";
    chunksRef.current = [];
    setElapsedSec(0);

    try {
      const constraints: MediaStreamConstraints =
        mode === "video"
          ? { video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 960 } }, audio: true }
          : { audio: true };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (mode === "video" && videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = stream;
        void videoPreviewRef.current.play().catch(() => {});
      }

      if (typeof MediaRecorder !== "undefined") {
        const mime =
          mode === "video"
            ? MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
              ? "video/webm;codecs=vp9,opus"
              : "video/webm"
            : MediaRecorder.isTypeSupported("audio/webm")
            ? "audio/webm"
            : "";
        const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        rec.start(250);
        recorderRef.current = rec;
      }

      startSpeechRecognition();
      startTimeRef.current = Date.now();
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000)));
      }, 400);
    } catch {
      // Camera or mic unavailable (e.g. headless browser / denied permission): offer 1-tap instant clip without any typing
      setCameraError(
        mode === "video"
          ? "Camera/mic blocked — tap Quick Clip to send a demo video with captions."
          : "Mic blocked — tap Quick Clip to send a demo voice reply with captions."
      );
    }
  }

  async function handleStopAndSend() {
    if (!recording) return;
    const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
    const finalTranscript = captionRef.current.trim() || fallbackPromptText;

    let localVideoUrl: string | undefined;
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      await new Promise<void>((resolve) => {
        rec.onstop = () => resolve();
        try {
          rec.stop();
        } catch {
          resolve();
        }
      });
      if (mode === "video" && chunksRef.current.length > 0) {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "video/webm" });
        localVideoUrl = URL.createObjectURL(blob);
      }
    }

    recorderRef.current = null;
    cleanupStreams();
    setRecording(false);
    setLiveCaption("");
    captionRef.current = "";

    await onSend({
      kind: mode === "video" ? "video_note" : "voice_note",
      transcript: finalTranscript,
      localVideoUrl,
      durationSec,
    });
  }

  async function handleQuickDemoClip() {
    if (sending) return;
    setCameraError(null);
    await onSend({
      kind: mode === "video" ? "video_note" : "voice_note",
      transcript: fallbackPromptText,
      durationSec: 4,
    });
  }

  const orderedModes: { id: CaptureMode; label: string; isDefault: boolean }[] =
    defaultMode === "video"
      ? [
          { id: "video", label: "Video", isDefault: true },
          { id: "voice", label: "Voice Only", isDefault: false },
        ]
      : [
          { id: "voice", label: "Voice Only", isDefault: true },
          { id: "video", label: "Video", isDefault: false },
        ];

  return (
    <div className={`space-y-2.5 ${compact ? "" : "w-full"}`}>
      {contextLabel && (
        <div className="flex items-center justify-between text-[11px] text-taupe-soft">
          <span className="truncate font-medium">{contextLabel}</span>
          <span className="shrink-0 text-[10px] uppercase tracking-wider text-champagne-soft">
            Zero Typing • Auto-Captions
          </span>
        </div>
      )}

      {/* Live Video Preview + Live Spelled-Out Captions while recording */}
      {recording && mode === "video" && (
        <div className="relative overflow-hidden rounded-2xl border border-coral/40 bg-espresso">
          <video
            ref={videoPreviewRef}
            autoPlay
            muted
            playsInline
            className="max-h-56 w-full object-cover"
          />
          <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-coral/90 px-2.5 py-1 text-[11px] font-bold text-ivory shadow">
            <span className="h-2 w-2 rounded-full bg-ivory animate-pulse" />
            REC 0:{String(elapsedSec).padStart(2, "0")}
          </div>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-espresso/95 via-espresso/75 to-transparent p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-champagne-soft">
              <Captions className="h-3 w-3" />
              Live Video Captions
            </div>
            <p className="mt-0.5 text-xs italic text-ivory">
              {liveCaption || "Listening — your spoken words will spell out here..."}
            </p>
          </div>
        </div>
      )}

      {/* Live Voice-Only Waveform + Auto-Captions while recording */}
      {recording && mode === "voice" && (
        <div className="rounded-2xl border border-champagne/40 bg-champagne/[0.08] p-3">
          <div className="flex items-center justify-between text-xs font-bold text-champagne-soft">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-coral animate-ping" />
              Recording Voice Only • 0:{String(elapsedSec).padStart(2, "0")}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-taupe">
              Live Captions
            </span>
          </div>
          <p className="mt-1.5 text-xs italic text-ivory-dim">
            {liveCaption || "Listening — your spoken words will spell out here..."}
          </p>
        </div>
      )}

      {cameraError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-champagne/30 bg-champagne/[0.08] px-3 py-2 text-[11px] text-champagne-soft">
          <span>{cameraError}</span>
          <button
            type="button"
            onClick={handleQuickDemoClip}
            disabled={sending}
            className="rounded-full bg-coral px-3 py-1 text-[11px] font-bold text-ivory hover:bg-coral-soft"
          >
            Send Quick {mode === "video" ? "Video" : "Voice"} Clip
          </button>
        </div>
      )}

      {/* Mode Switcher (Default First) + Record / Stop Button — ZERO text input */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex shrink-0 rounded-full border border-ivory/[0.12] bg-espresso/60 p-1">
          {orderedModes.map((opt) => {
            const active = mode === opt.id;
            const Icon = opt.id === "video" ? Video : Mic;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={recording || sending}
                onClick={() => {
                  setMode(opt.id);
                  setCameraError(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? opt.id === "video"
                      ? "bg-coral text-ivory shadow-coral"
                      : "bg-champagne text-espresso"
                    : "text-taupe hover:text-ivory"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {opt.label}
                {opt.isDefault && (
                  <span className="hidden sm:inline text-[9px] uppercase opacity-75">
                    Default
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {!recording ? (
          <button
            type="button"
            disabled={sending}
            onClick={handleStartRecording}
            className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full px-5 text-xs font-bold transition active:scale-[0.98] disabled:opacity-45 ${
              mode === "video"
                ? "bg-coral text-ivory shadow-coral hover:bg-coral-soft"
                : "border border-champagne/45 bg-champagne/20 text-champagne-soft hover:bg-champagne/30"
            }`}
          >
            {mode === "video" ? <Video className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {sending
              ? "Sending…"
              : mode === "video"
              ? "Tap to Record Video"
              : "Tap to Record Voice Only"}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStopAndSend}
            className="animate-audio-ring flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-champagne px-5 text-xs font-bold text-espresso shadow-warm transition hover:bg-champagne-soft active:scale-[0.98]"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            Stop &amp; Send {mode === "video" ? "Video" : "Voice"} (0:{String(elapsedSec).padStart(2, "0")})
          </button>
        )}
      </div>
    </div>
  );
}
