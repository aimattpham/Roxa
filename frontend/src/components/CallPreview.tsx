"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Video, VideoOff, Volume2, VolumeX } from "lucide-react";
import type { Profile } from "@/lib/types";
import { Avatar } from "./Avatar";

export function CallPreview({ partner, viewer, initialVideo, onEnd }: {
  partner: Profile;
  viewer: Profile | null;
  initialVideo: boolean;
  onEnd: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [seconds, setSeconds] = useState(-1);
  const [video, setVideo] = useState(initialVideo);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [photoFailed, setPhotoFailed] = useState(false);
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    const connectAt = Date.now() + 1600;
    const clock = window.setInterval(() => {
      setSeconds(Math.floor((Date.now() - connectAt) / 1000));
    }, 250);
    return () => { clearInterval(clock); panel.close(); };
  }, []);
  const connected = seconds >= 0;
  const duration = [Math.floor(seconds / 60), seconds % 60].map(v => String(v).padStart(2, "0")).join(":");
  const action = "flex flex-col items-center gap-2 rounded-2xl bg-black/45 px-2 py-3 text-xs text-white hover:bg-white/20 aria-pressed:bg-white/25";
  return (
    <dialog ref={dialog} onCancel={onEnd} aria-label="Simulated call"
      className="m-auto w-[94vw] max-w-md overflow-hidden rounded-[2rem] border border-white/15 bg-[#201815] text-ivory shadow-2xl backdrop:bg-black/80">
      <div className="relative isolate flex h-[min(740px,90dvh)] flex-col justify-between overflow-y-auto p-5 text-center">
        {video && connected && partner.avatar_url && !photoFailed &&
          <img alt="" src={partner.avatar_url} onError={()=>setPhotoFailed(true)}
            className="absolute inset-0 -z-20 h-full w-full object-cover" />}
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/85 via-transparent to-black/95" />
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-champagne-soft">Simulated {video ? "video" : "phone"} call</p>
          <h2 className="mt-3 font-display text-3xl">{partner.display_name}</h2>
          <p className="mt-1 text-sm tabular-nums">{connected ? duration : "Ringing…"}</p>
        </div>
        {(!connected || !video || photoFailed || !partner.avatar_url) &&
          <div className="mx-auto rounded-full p-3 ring-2 ring-coral/50">
            <Avatar src={partner.avatar_url} name={partner.display_name} size="xl" />
          </div>}
        <div>
          {video && connected && <div className="mb-4 ml-auto flex w-20 flex-col items-center gap-2 rounded-2xl border border-white/20 bg-black/60 py-3 text-xs">
            <Avatar name={viewer?.display_name || "You"} src={viewer?.avatar_url} />
            You{muted ? " · muted" : ""}
          </div>}
          <p className="mb-4 text-xs text-white/85">Preview only · No call, camera or microphone access</p>
          <div className="grid grid-cols-4 gap-2">
            <button className={action} aria-pressed={muted} onClick={()=>setMuted(!muted)}>
              {muted ? <MicOff/> : <Mic/>}{muted ? "Unmute" : "Mute"}
            </button>
            <button className={action} aria-pressed={speaker} onClick={()=>setSpeaker(!speaker)}>
              {speaker ? <Volume2/> : <VolumeX/>}Speaker
            </button>
            <button className={action} aria-pressed={video} onClick={()=>setVideo(!video)}>
              {video ? <VideoOff/> : <Video/>}{video ? "Audio only" : "Video"}
            </button>
            <button aria-label="End call" className="flex flex-col items-center gap-2 rounded-2xl bg-red-600 py-3 text-xs font-bold text-white" onClick={onEnd}>
              <PhoneOff/>End
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
