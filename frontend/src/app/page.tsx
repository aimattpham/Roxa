"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BadgeCheck,
  Briefcase,
  CalendarHeart,
  Flame,
  Heart,
  MapPin,
  Mic,
  Plus,
  RefreshCw,
  Ruler,
  Sparkles,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { CompatibilityDrawer } from "@/components/CompatibilityDrawer";
import { DiscoveryView } from "@/components/DiscoveryView";
import { LiveChatView } from "@/components/LiveChatView";
import { NavigationShell, type NavTab } from "@/components/NavigationShell";
import { PostComposerModal } from "@/components/PostComposerModal";
import { VibeFeedCard } from "@/components/VibeFeedCard";
import { VoiceOnboardingModal } from "@/components/VoiceOnboardingModal";
import { roxaApi } from "@/lib/api";
import type {
  ActiveMode,
  DiscoverCandidate,
  MatchItem,
  PostKind,
  Profile,
  VibePost,
} from "@/lib/types";

export default function HomePage() {
  const [viewerId, setViewerId] = useState<string>("usr_alex");
  const [personas, setPersonas] = useState<Profile[]>([]);
  const [viewer, setViewer] = useState<Profile | null>(null);
  const [activeMode, setActiveMode] = useState<ActiveMode>("dating");
  const [activeTab, setActiveTab] = useState<NavTab>("discover");
  const [kindFilter, setKindFilter] = useState<PostKind | "all">("all");

  const [posts, setPosts] = useState<VibePost[]>([]);
  const [candidates, setCandidates] = useState<DiscoverCandidate[]>([]);
  const [slatePolicy, setSlatePolicy] = useState<string | null>(null);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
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
    async (uid: string, mode: ActiveMode, kind: PostKind | "all") => {
      const request = ++workspaceRequest.current;
      try {
        setLoading(true);
        setError(null);
        const [personaList, me, feedPosts, slateRes, matchList] =
          await Promise.all([
            roxaApi.getPersonas(uid),
            roxaApi.getMe(uid),
            roxaApi.getFeed(uid, mode, kind === "all" ? undefined : kind),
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
      } catch (err) {
        if (request !== workspaceRequest.current) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not connect to Roxa backend. Make sure FastAPI is running on port 8000."
        );
      } finally {
        if (request === workspaceRequest.current) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadWorkspace(viewerId, activeMode, kindFilter);
  }, [viewerId, activeMode, kindFilter, loadWorkspace]);

  const onlineCount = useMemo(
    () =>
      personas.filter((p) => p.user_id !== viewerId && p.online).length || 12,
    [personas, viewerId]
  );

  async function handleSparkAndChat(targetUserId: string, introText?: string) {
    const request = ++matchRequest.current;
    try {
      const existing = matches.find(m => m.partner.user_id === targetUserId && m.status === "matched" && m.mode === activeMode);
      const match = existing || await roxaApi.sparkUser(viewerId, targetUserId, activeMode);
      if (request !== matchRequest.current) return;
      window.scrollTo(0, 0);
      setMatches((prev) => [match, ...prev.filter((m) => m.id !== match.id)]);
      setActiveMatchId(match.id);
      setActiveTab("chat");
      setCompatTargetId(null);

      if (introText) {
        await roxaApi.sendMessage(viewerId, match.id, introText, true);
        showToast(
          `Sparked & sent your hangout plan to ${match.partner.display_name}!`
        );
      } else {
        showToast(
          `Matched with ${match.partner.display_name} (${match.vibe_score}% Vibe)!`
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not open chat with user"
      );
    }
  }

  const isDating = activeMode === "dating";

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

      {/* Main Content Container */}
      <main
        className={`mx-auto px-4 pt-5 sm:px-6 lg:pt-7 ${
          activeTab === "chat" ? "max-w-6xl" : "max-w-5xl"
        }`}
      >
        {/* Global Toast */}
        {toast && (
          <div className="fixed right-5 top-5 z-50 flex items-center gap-2 rounded-2xl border border-coral-soft/35 bg-[#1E1915]/95 px-4 py-3 text-xs font-semibold text-ivory shadow-2xl backdrop-blur-xl">
            <Sparkles className="h-4 w-4 text-coral-soft" />
            {toast}
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-coral/40 bg-coral/10 p-4 text-xs text-coral-pale">
            <div>
              <p className="font-semibold">Backend Connection Issue</p>
              <p className="mt-0.5 text-coral-pale/80">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => loadWorkspace(viewerId, activeMode, kindFilter)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-coral/25 px-3 py-1.5 font-semibold text-ivory hover:bg-coral/35"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* 1. DISCOVER TAB (Default Hero Experience — All 24 Women) */}
        {activeTab === "discover" && (
          <DiscoveryView
            candidates={candidates}
            viewerId={viewerId}
            activeMode={activeMode}
            antiScrollPolicy={slatePolicy}
            onSparkAndChat={(uid) => handleSparkAndChat(uid)}
            onOpenCompatibility={(uid) => setCompatTargetId(uid)}
            onOpenVoiceOnboarding={() => setOnboardingOpen(true)}
          />
        )}

        {/* 2. LIVE MATCHES & CHAT TAB */}
        {activeTab === "chat" && (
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

        {/* 3. VIBE FEED TAB */}
        {activeTab === "feed" && (
          <div className="mx-auto max-w-3xl space-y-5">
            {/* Hero Header */}
            <div
              className={`relative overflow-hidden rounded-[2rem] border p-5 sm:p-6 ${
                isDating
                  ? "border-coral/25 bg-gradient-to-br from-coral/15 via-coral-deep/10 to-[#151210]"
                  : "border-champagne/25 bg-gradient-to-br from-champagne-deep/15 via-coral-deep/10 to-[#151210]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-taupe-soft">
                    {isDating ? (
                      <>
                        <Heart className="h-3.5 w-3.5 text-coral-soft" />
                        Dating Mode • Live Local Chemistry
                      </>
                    ) : (
                      <>
                        <Users className="h-3.5 w-3.5 text-champagne" />
                        Social Mode • Spontaneous Hangouts
                      </>
                    )}
                  </div>
                  <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-ivory">
                    {isDating ? "Vibe Feed & Voice Drops" : "Local Crew Plans"}
                  </h1>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOnboardingOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-champagne/35 bg-coral-deep/15 px-3.5 py-2.5 text-xs font-bold text-ivory hover:bg-coral-deep/25"
                  >
                    <Mic className="h-3.5 w-3.5 text-champagne-soft" />
                    Voice DNA
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-coral px-4 py-2.5 text-xs font-bold text-ivory shadow-coral transition hover:bg-coral-soft active:scale-95"
                  >
                    <Plus className="h-4 w-4" />
                    New Vibe / Voice Note
                  </button>
                </div>
              </div>

              {/* Filter Pills */}
              <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto">
                {(
                  [
                    { id: "all", label: "All Vibes", icon: Flame },
                    { id: "hangout", label: "Live Hangouts", icon: CalendarHeart },
                    { id: "voice_vibe", label: "Voice Vibes", icon: Mic },
                    { id: "moment", label: "Moments", icon: Sparkles },
                  ] as const
                ).map((f) => {
                  const Icon = f.icon;
                  const active = kindFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setKindFilter(f.id)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "border-ivory/30 bg-ivory text-espresso"
                          : "border-ivory/10 bg-espresso/30 text-taupe-soft hover:text-ivory"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {loading && posts.length === 0 ? (
              <div className="space-y-4">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="skeleton h-64 rounded-[2rem] border border-ivory/[0.06]" aria-hidden="true"
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-5">
                {posts.length === 0 && (
                  <div className="luxury-card flex flex-col items-center rounded-[2rem] p-12 text-center">
                    <h2 className="font-display text-2xl font-semibold text-ivory">No vibes here yet</h2>
                    <p className="mt-2 max-w-sm text-sm leading-relaxed text-taupe">
                      Be the first voice in this feed. Drop a plan, a moment, or a voice note and let people match your energy.
                    </p>
                    <button
                      type="button"
                      onClick={() => setComposerOpen(true)}
                      className="mt-5 inline-flex items-center gap-2 rounded-full bg-coral px-6 py-3 text-sm font-bold text-ivory shadow-coral transition hover:bg-coral-soft active:scale-95"
                    >
                      <Plus className="h-4 w-4" />
                      New Vibe / Voice Note
                    </button>
                  </div>
                )}
                {posts.map((post) => (
                  <VibeFeedCard
                    key={post.id}
                    post={post}
                    viewerId={viewerId}
                    activeMode={activeMode}
                    onPostUpdated={(updated) =>
                      setPosts((prev) =>
                        prev.map((p) => (p.id === updated.id ? updated : p))
                      )
                    }
                    onOpenCompatibility={(uid) => setCompatTargetId(uid)}
                    onStartChatWithUser={(uid) => handleSparkAndChat(uid)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. MY VIBE PROFILE TAB */}
        {activeTab === "profile" && viewer && (
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="luxury-card relative overflow-hidden rounded-[2rem]">
              <div
                className="h-36 bg-gradient-to-r from-coral-deep/80 via-coral/60 to-champagne/50"
              />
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
                    Re-Record Voice Vibe DNA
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

                {viewer.vibe_dna && (
                  <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-coral/25 bg-coral/[0.07] p-4">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-coral-pale">
                        Who I Am (Vector 1)
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-ivory-dim">
                        {viewer.vibe_dna.who_i_am_summary}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-champagne/25 bg-champagne-deep/[0.07] p-4">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-champagne-soft">
                        Who I Vibe With (Vector 2)
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-ivory-dim">
                        {viewer.vibe_dna.who_i_vibe_with_summary}
                      </p>
                    </div>
                  </div>
                )}

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {viewer.vibe_prompts.map((prompt, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-ivory/[0.08] bg-ivory/[0.03] p-4"
                    >
                      <div className="text-[11px] font-bold uppercase tracking-wider text-coral-pale">
                        {prompt.question}
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-ivory">
                        {prompt.answer}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Modals & Drawers */}
      <PostComposerModal
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        viewerId={viewerId}
        defaultMode={activeMode}
        onCreated={(post) => {
          setPosts((prev) => [post, ...prev]);
          setActiveTab("feed");
          showToast("Published to Roxa Vibe Feed!");
        }}
      />

      <VoiceOnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        viewerId={viewerId}
        activeMode={activeMode}
        onCompleted={(updatedProfile) => {
          setViewer(updatedProfile);
          showToast(
            "Dual-Vector Vibe DNA updated! Re-ranking your 24 matches..."
          );
          loadWorkspace(viewerId, activeMode, kindFilter);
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
