"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BadgeCheck,
  Briefcase,
  Crown,
  MapPin,
  Mic,
  RefreshCw,
  Ruler,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { CallsAndScheduleView } from "@/components/CallsAndScheduleView";
import { CompatibilityDrawer } from "@/components/CompatibilityDrawer";
import { DiscoveryView } from "@/components/DiscoveryView";
import { LiveChatView } from "@/components/LiveChatView";
import { NavigationShell, type NavTab } from "@/components/NavigationShell";
import { PostComposerModal } from "@/components/PostComposerModal";
import { SandboxConsoleView } from "@/components/SandboxConsoleView";
import { SocialDiscoveryView } from "@/components/SocialDiscoveryView";
import { VoiceOnboardingModal } from "@/components/VoiceOnboardingModal";
import { roxaApi } from "@/lib/api";
import { platformApi } from "@/lib/platformApi";
import type {
  ActiveMode,
  DiscoverCandidate,
  MatchItem,
  Profile,
  VibePost,
} from "@/lib/types";

export default function HomePage() {
  const [viewerId, setViewerId] = useState<string>("usr_alex");
  const [personas, setPersonas] = useState<Profile[]>([]);
  const [viewer, setViewer] = useState<Profile | null>(null);
  const [activeMode, setActiveMode] = useState<ActiveMode>("dating");
  const [activeTab, setActiveTab] = useState<NavTab>("discover");

  const [posts, setPosts] = useState<VibePost[]>([]);
  const [candidates, setCandidates] = useState<DiscoverCandidate[]>([]);
  const [slatePolicy, setSlatePolicy] = useState<string | null>(null);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [currentTier, setCurrentTier] = useState<string>("free");

  const [error, setError] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState<boolean>(false);
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(false);
  const [compatTargetId, setCompatTargetId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const workspaceRequest = useRef(0);
  const matchRequest = useRef(0);
  const loadWorkspace = useCallback(
    async (uid: string, mode: ActiveMode) => {
      const request = ++workspaceRequest.current;
      try {
        setError(null);
        const [personaList, me, feedPosts, slateRes, matchList] =
          await Promise.all([
            roxaApi.getPersonas(uid),
            roxaApi.getMe(uid),
            roxaApi.getFeed(uid, mode, undefined),
            roxaApi.getDailySlate(uid, mode, 24),
            roxaApi.getMatches(uid),
          ]);
        if (request !== workspaceRequest.current) return;
        setPersonas(personaList);
        setViewer(me);
        setPosts(feedPosts);
        setCandidates(slateRes.candidates);
        setSlatePolicy(slateRes.anti_scroll_policy);
        setMatches(matchList);
        setActiveMatchId((prev) =>
          prev && matchList.some((m) => m.id === prev)
            ? prev
            : matchList[0]?.id || null
        );
        platformApi
          .getTiers(uid)
          .then((t) => setCurrentTier(t.current_tier))
          .catch(() => {});
      } catch (err) {
        if (request !== workspaceRequest.current) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not connect to Roxa backend. Make sure FastAPI is running on port 8000."
        );
      }
    },
    []
  );

  useEffect(() => {
    loadWorkspace(viewerId, activeMode);
  }, [viewerId, activeMode, loadWorkspace]);

  const onlineCount = useMemo(
    () =>
      personas.filter((p) => p.user_id !== viewerId && p.online).length || 12,
    [personas, viewerId]
  );

  async function handleSparkAndChat(
    targetUserId: string,
    introText?: string,
    messageKind: "video_note" | "voice_note" = "voice_note"
  ) {
    const request = ++matchRequest.current;
    try {
      const existing = matches.find(
        (m) =>
          m.partner.user_id === targetUserId &&
          m.status === "matched" &&
          m.mode === activeMode
      );
      const match =
        existing || (await roxaApi.sparkUser(viewerId, targetUserId, activeMode));
      if (request !== matchRequest.current) return;
      window.scrollTo(0, 0);
      setMatches((prev) => [match, ...prev.filter((m) => m.id !== match.id)]);
      setActiveMatchId(match.id);
      setActiveTab("matches");
      setCompatTargetId(null);

      if (introText) {
        await roxaApi.sendMessage(
          viewerId,
          match.id,
          introText,
          false,
          messageKind
        );
        showToast(
          `Sent ${messageKind === "video_note" ? "video" : "voice"} reply to ${match.partner.display_name}!`
        );
      } else {
        showToast(
          `Matched with ${match.partner.display_name} (${match.vibe_score}% Alignment)!`
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not open chat with user"
      );
    }
  }

  return (
    <div className="min-h-screen pb-24 lg:pb-10 lg:pl-64">
      <NavigationShell
        activeTab={activeTab}
        onTabChange={setActiveTab}
        activeMode={activeMode}
        onModeChange={setActiveMode}
        viewer={viewer}
        personas={personas}
        onSwitchPersona={(uid) => {
          ++matchRequest.current;
          setMatches([]);
          setViewerId(uid);
          setActiveMatchId(null);
        }}
        matchCount={matches.length}
        onlineCount={onlineCount}
        onOpenComposer={() => setComposerOpen(true)}
        onOpenVoiceOnboarding={() => setOnboardingOpen(true)}
      />

      <main
        className={`mx-auto px-4 pt-5 sm:px-6 lg:pt-7 ${
          activeTab === "matches" ? "max-w-6xl" : "max-w-5xl"
        }`}
      >
        {toast && (
          <div className="fixed right-5 top-5 z-50 flex items-center gap-2 rounded-2xl border border-coral-soft/35 bg-[#1E1915]/95 px-4 py-3 text-xs font-semibold text-ivory shadow-2xl backdrop-blur-xl">
            <Sparkles className="h-4 w-4 text-coral-soft" />
            {toast}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-coral/40 bg-coral/10 p-4 text-xs text-coral-pale"
          >
            <div>
              <p className="font-semibold">Backend Connection Issue</p>
              <p className="mt-0.5 text-coral-pale/80">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => loadWorkspace(viewerId, activeMode)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-coral/25 px-3 py-1.5 font-semibold text-ivory hover:bg-coral/35"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* TAB 1: DISCOVER */}
        {activeTab === "discover" && (
          <DiscoveryView
            candidates={candidates}
            viewerId={viewerId}
            activeMode={activeMode}
            antiScrollPolicy={slatePolicy}
            onSparkAndChat={(uid, intro, kind) =>
              handleSparkAndChat(uid, intro, kind)
            }
            onOpenCompatibility={(uid) => setCompatTargetId(uid)}
            onOpenVoiceOnboarding={() => setOnboardingOpen(true)}
          />
        )}

        {/* TAB 2: OPTIONAL SOCIAL DISCOVERY */}
        {activeTab === "social" && (
          <SocialDiscoveryView
            viewerId={viewerId}
            posts={posts}
            onPostUpdated={(updated) =>
              setPosts((prev) =>
                prev.map((p) => (p.id === updated.id ? updated : p))
              )
            }
            onOpenCompatibility={(uid) => setCompatTargetId(uid)}
            onOpenComposer={() => setComposerOpen(true)}
            onToast={showToast}
          />
        )}

        {/* TAB 3: MATCHES & VIDEO/VOICE MESSAGING */}
        {activeTab === "matches" && (
          <LiveChatView
            key={viewerId + ":" + activeMatchId}
            viewer={viewer}
            matches={matches}
            activeMatchId={activeMatchId}
            onSelectMatch={setActiveMatchId}
            viewerId={viewerId}
            activeMode={activeMode}
            onOpenCompatibility={(uid) => setCompatTargetId(uid)}
          />
        )}

        {/* TAB 4: CALLS & SMART SCHEDULE */}
        {activeTab === "calls" && (
          <CallsAndScheduleView
            viewerId={viewerId}
            matches={matches}
            onToast={showToast}
          />
        )}

        {/* TAB 5: MY PROFILE + SUBSCRIPTIONS + DEVELOPER AI DATING SANDBOX */}
        {activeTab === "profile" && viewer && (
          <div className="mx-auto max-w-4xl space-y-6">
            <div className="luxury-card relative overflow-hidden rounded-[2rem]">
              <div className="h-32 bg-gradient-to-r from-coral-deep/80 via-coral/60 to-champagne/50" />
              <div className="px-6 pb-6">
                <div className="-mt-12 flex flex-wrap items-end justify-between gap-4">
                  <div className="flex items-end gap-4">
                    <Avatar
                      src={viewer.avatar_url}
                      name={viewer.display_name}
                      online={true}
                      size="xl"
                      className="rounded-full ring-4 ring-[#151210]"
                    />
                    <div className="pb-1">
                      <div className="flex items-center gap-1.5">
                        <h2 className="font-display text-3xl font-semibold text-ivory">
                          {viewer.display_name}, {viewer.age}
                        </h2>
                        {viewer.is_verified && (
                          <BadgeCheck className="h-5 w-5 text-champagne" />
                        )}
                      </div>
                      <p className="flex flex-wrap items-center gap-2 text-xs text-taupe">
                        <span>{viewer.handle}</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-coral-soft" />
                          {viewer.neighborhood}, {viewer.city}
                        </span>
                        {viewer.occupation && (
                          <span className="inline-flex items-center gap-1">
                            <Briefcase className="h-3 w-3" />
                            {viewer.occupation}
                          </span>
                        )}
                        {viewer.height && (
                          <span className="inline-flex items-center gap-1">
                            <Ruler className="h-3 w-3" />
                            {viewer.height}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnboardingOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-coral to-coral-deep px-4 py-2.5 text-xs font-bold text-ivory shadow-lg shadow-coral/25"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Record Intro Video &amp; Voice DNA
                  </button>
                </div>

                <p className="mt-5 text-sm leading-relaxed text-ivory-dim">
                  {viewer.bio}
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  {viewer.vibe_tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-ivory/10 bg-ivory/[0.04] px-3 py-1 text-xs font-medium text-ivory-dim"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Subscription Tiers (Sandbox Billing) */}
            <section className="luxury-card rounded-[2rem] border border-ivory/10 p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-ivory">
                  <Crown className="h-4 w-4 text-champagne" />
                  Roxa Membership (Sandbox Billing · Current: {currentTier.toUpperCase()})
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] text-sage-soft">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Matched messaging, calls &amp; safety are always free
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {(
                  [
                    ["free", "Free", "$0/mo", "Core discovery, voice/video messaging, live calls & safety"],
                    ["plus", "Roxa Plus", "$14.99/mo", "Private saved profiles, advanced filters & scheduling tools"],
                    ["premium", "Roxa Premium", "$24.99/mo", "Incoming likes, travel mode, incognito & deep explanations"],
                  ] as const
                ).map(([tier, label, price, desc]) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={async () => {
                      const res = await platformApi.sandboxUpgrade(viewerId, tier);
                      setCurrentTier(res.subscription_tier);
                      showToast(`Sandbox tier switched to ${label}`);
                    }}
                    className={`rounded-2xl border p-4 text-left transition ${
                      currentTier === tier
                        ? "border-coral bg-coral/15"
                        : "border-ivory/10 bg-ivory/[0.03] hover:border-ivory/25"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-ivory">
                      <span>{label}</span>
                      <span className="text-champagne-soft">{price}</span>
                    </div>
                    <p className="mt-1.5 text-[11px] text-taupe">{desc}</p>
                  </button>
                ))}
              </div>
            </section>

            {/* Developer-Only Private AI Dating Sandbox */}
            <SandboxConsoleView viewerId={viewerId} onToast={showToast} />
          </div>
        )}
      </main>

      <PostComposerModal
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        viewerId={viewerId}
        defaultMode={activeMode}
        onCreated={(post) => {
          setPosts((prev) => [post, ...prev]);
          setActiveTab("social");
          showToast("Published to Roxa Social!");
        }}
      />

      <VoiceOnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        viewerId={viewerId}
        activeMode={activeMode}
        onCompleted={(updatedProfile) => {
          setViewer(updatedProfile);
          showToast("Video & Voice Vibe DNA updated!");
          loadWorkspace(viewerId, activeMode);
        }}
      />

      <CompatibilityDrawer
        targetUserId={compatTargetId}
        targetProfile={
          personas.find((p) => p.user_id === compatTargetId) || null
        }
        viewerId={viewerId}
        activeMode={activeMode}
        onClose={() => setCompatTargetId(null)}
        onSendHangoutInvite={(uid, text) => handleSparkAndChat(uid, text)}
      />
    </div>
  );
}
