"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Heart,
  Lock,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  Video,
} from "lucide-react";
import { platformApi, type UserPreferences } from "@/lib/platformApi";
import type { VibePost } from "@/lib/types";
import { VibeFeedCard } from "./VibeFeedCard";

interface SocialDiscoveryViewProps {
  viewerId: string;
  posts: VibePost[];
  onPostUpdated: (post: VibePost) => void;
  onOpenCompatibility: (uid: string) => void;
  onOpenComposer: () => void;
  onToast: (msg: string) => void;
}

export function SocialDiscoveryView({
  viewerId,
  posts,
  onPostUpdated,
  onOpenCompatibility,
  onOpenComposer,
  onToast,
}: SocialDiscoveryViewProps) {
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [socialVideos, setSocialVideos] = useState<
    {
      video_id: string;
      author_id: string;
      author_name: string;
      author_city: string;
      kind: string;
      title: string;
      caption_text: string;
      duration_sec: number;
      can_message_directly: boolean;
      can_express_dating_interest: boolean;
    }[]
  >([]);

  const loadSocial = useCallback(async () => {
    try {
      const [p, feed] = await Promise.all([
        platformApi.getPreferences(viewerId),
        platformApi.getSocialFeed(viewerId),
      ]);
      setPrefs(p);
      setSocialVideos(feed);
    } catch {
      /* ignore */
    }
  }, [viewerId]);

  useEffect(() => {
    loadSocial();
  }, [loadSocial]);

  async function updateMode(patch: Partial<UserPreferences>, msg: string) {
    try {
      const updated = await platformApi.updatePreferences(viewerId, patch);
      setPrefs(updated);
      onToast(msg);
      loadSocial();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not update social settings");
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Independent Social & Dating Controls */}
      <section className="luxury-card rounded-[2rem] border border-champagne/25 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-champagne-soft">
              <Users className="h-3.5 w-3.5" />
              Optional Social Discovery · Zero Public Popularity Metrics
            </div>
            <h1 className="mt-1 font-display text-2xl font-semibold text-ivory">
              Social Videos &amp; Everyday Life
            </h1>
            <p className="mt-1 text-xs text-taupe">
              Social visibility never grants messaging or calling privileges. A mutual dating match is always required.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenComposer}
            className="inline-flex items-center gap-1.5 rounded-full bg-coral px-4 py-2 text-xs font-bold text-ivory shadow-coral"
          >
            <Video className="h-3.5 w-3.5" />
            Record Social Clip
          </button>
        </div>

        {/* Independent Visibility Controls */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              updateMode(
                { dating_enabled: true, social_enabled: false, dating_paused: false },
                "Mode: Dating Only (Social disabled)"
              )
            }
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              prefs && prefs.dating_enabled && !prefs.social_enabled
                ? "bg-ivory text-espresso"
                : "border border-ivory/10 text-taupe-soft"
            }`}
          >
            Dating Only
          </button>
          <button
            type="button"
            onClick={() =>
              updateMode(
                { dating_enabled: true, social_enabled: true, dating_paused: false, social_visibility: "public" },
                "Mode: Dating + Social enabled"
              )
            }
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              prefs && prefs.dating_enabled && prefs.social_enabled && !prefs.dating_paused
                ? "bg-ivory text-espresso"
                : "border border-ivory/10 text-taupe-soft"
            }`}
          >
            Dating &amp; Social
          </button>
          <button
            type="button"
            onClick={() =>
              updateMode(
                { dating_paused: !prefs?.dating_paused },
                prefs?.dating_paused ? "Dating resumed" : "Dating temporarily paused"
              )
            }
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              prefs?.dating_paused
                ? "border border-coral/50 bg-coral/20 text-coral-pale"
                : "border border-ivory/10 text-taupe-soft"
            }`}
          >
            {prefs?.dating_paused ? "Dating Paused" : "Pause Dating"}
          </button>
          <button
            type="button"
            onClick={() =>
              updateMode(
                { social_visibility: prefs?.social_visibility === "private" ? "followers" : "private" },
                `Social visibility set to ${prefs?.social_visibility === "private" ? "Approved Followers" : "Private"}`
              )
            }
            className="inline-flex items-center gap-1 rounded-full border border-ivory/10 px-3 py-1.5 text-xs font-semibold text-taupe-soft hover:text-ivory"
          >
            <Lock className="h-3 w-3" />
            Visibility: {prefs?.social_visibility || "private"}
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-sage/25 bg-sage/10 px-3.5 py-2 text-[11px] text-sage-soft">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            Videos default to private until explicitly published. No public follower counts, no comment spam, no unsolicited DMs.
          </span>
        </div>
      </section>

      {/* Published Social Videos */}
      {socialVideos.length > 0 && (
        <div className="space-y-4">
          {socialVideos.map((v) => (
            <div
              key={v.video_id}
              className="luxury-card rounded-[2rem] border border-ivory/10 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-ivory">
                    {v.author_name} · <span className="text-taupe">{v.author_city}</span>
                  </div>
                  <div className="text-[11px] uppercase tracking-wider text-champagne-soft">
                    {v.kind} · {v.duration_sec}s
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await platformApi.requestFollow(viewerId, v.author_id);
                      onToast("Follow request sent (requires approval; does not unlock messaging).");
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-ivory/15 px-3 py-1 text-xs font-semibold text-ivory"
                  >
                    <UserPlus className="h-3 w-3" />
                    Follow
                  </button>
                  {v.can_express_dating_interest && (
                    <button
                      type="button"
                      onClick={async () => {
                        await platformApi.expressDatingInterest(viewerId, v.author_id);
                        onToast("Private dating interest recorded.");
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-coral px-3 py-1 text-xs font-bold text-ivory"
                    >
                      <Heart className="h-3 w-3" />
                      Private Interest
                    </button>
                  )}
                </div>
              </div>
              <p className="rounded-2xl border border-ivory/[0.08] bg-espresso/40 p-3.5 text-sm text-ivory-dim">
                &ldquo;{v.caption_text}&rdquo;
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Existing Community Vibe Drops (Strict Boundary: no unsolicited DMs without mutual match) */}
      <div className="space-y-4">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-taupe">
          <Sparkles className="h-3.5 w-3.5 text-champagne" />
          Everyday Lifestyle &amp; Voice Drops
        </div>
        {posts.map((post) => (
          <VibeFeedCard
            key={post.id}
            post={post}
            viewerId={viewerId}
            activeMode="social"
            onPostUpdated={onPostUpdated}
            onOpenCompatibility={onOpenCompatibility}
            onStartChatWithUser={async (uid) => {
              try {
                await platformApi.expressDatingInterest(viewerId, uid);
                onToast("Private dating interest sent — mutual match required before messaging.");
              } catch (err) {
                onToast(err instanceof Error ? err.message : "Mutual match required to message.");
              }
            }}
          />
        ))}
      </div>
    </div>
  );
}
