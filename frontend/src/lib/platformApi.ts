/**
 * Typed API client for Roxa v4 Video-First Platform endpoints:
 * Safety, Smart Scheduling, Live Calls & Instant Chemistry, Compatibility,
 * Social Mode, Monetization, Feature Flags, and Private AI Dating Sandbox.
 */
const API_BASE =
  typeof window !== "undefined"
    ? process.env.NEXT_PUBLIC_API_BASE_URL ||
      `${window.location.protocol}//${window.location.hostname}:8000`
    : process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

async function req<T>(
  path: string,
  viewerId: string,
  init: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Roxa-User-Id": viewerId,
    ...(init.headers as Record<string, string> | undefined),
  };
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export interface UserPreferences {
  user_id: string;
  dating_enabled: boolean;
  social_enabled: boolean;
  dating_paused: boolean;
  social_visibility: "private" | "followers" | "public";
  allow_accessibility_text: boolean;
  allow_timed_chemistry: boolean;
  sound_muted_default: boolean;
  hide_self_view: boolean;
  subscription_tier: "free" | "plus" | "premium" | "elite";
  timezone: string;
  dealbreakers_json: Record<string, unknown>;
}

export interface ScheduledCallItem {
  id: string;
  match_id: string;
  requester_id: string;
  recipient_id: string;
  start_utc: string;
  end_utc: string;
  local_display: string;
  call_mode: "voice" | "video";
  status: string;
  notes: string;
}

export interface AvailabilitySlotItem {
  id: string;
  start_utc: string;
  end_utc: string;
  viewer_local_start: string;
  viewer_local_end: string;
  call_mode: "voice" | "video" | "either";
  duration_minutes: number;
  visibility: string;
}

export interface SandboxPersonaItem {
  id: string;
  name: string;
  age: number;
  heritage: string;
  city: string;
  occupation: string;
  voice_id: string;
  bilingual: string;
  compatibility_tier: string;
  accepts_match: boolean;
  initiates_first: boolean;
  pacing: string;
  humor_style: string;
  social_energy: string;
  relationship_intention: string;
  bio: string;
  boundaries: string;
  interests: string[];
  availability_label: string;
  intro_script: string;
  is_synthetic_simulation: boolean;
  preference_alignment: {
    preference_alignment_score: number | null;
    confidence_score: number;
    why_you_might_connect: string[];
    topics_worth_discussing: string[];
  };
}

export const platformApi = {
  // Safety & Preferences
  getPreferences: (uid: string) =>
    req<UserPreferences>("/api/v1/preferences/me", uid),
  updatePreferences: (uid: string, patch: Partial<UserPreferences>) =>
    req<UserPreferences>("/api/v1/preferences/me", uid, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  blockUser: (uid: string, target_user_id: string, reason = "") =>
    req<{ status: string }>("/api/v1/safety/block", uid, {
      method: "POST",
      body: JSON.stringify({ target_user_id, reason }),
    }),
  unmatchUser: (uid: string, matchId: string) =>
    req<{ status: string }>(`/api/v1/safety/unmatch/${matchId}`, uid, {
      method: "POST",
    }),
  reportUser: (
    uid: string,
    payload: {
      target_user_id: string;
      category: string;
      details?: string;
      target_message_id?: string;
      target_call_id?: string;
    }
  ) =>
    req<{ report_id: string }>("/api/v1/safety/report", uid, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteAccount: (uid: string) =>
    req<{ status: string }>("/api/v1/account/me", uid, { method: "DELETE" }),

  // Smart Scheduling
  createAvailability: (
    uid: string,
    payload: {
      start_iso: string;
      end_iso: string;
      timezone: string;
      call_mode: "voice" | "video" | "either";
      duration_minutes: number;
      visibility: string;
      allowed_user_ids?: string[];
      excluded_user_ids?: string[];
    }
  ) =>
    req<{ id: string; local_display: string }>(
      "/api/v1/schedule/availability",
      uid,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  getAvailability: (uid: string, targetId: string, tz: string) =>
    req<AvailabilitySlotItem[]>(
      `/api/v1/schedule/availability/${targetId}?viewer_tz=${encodeURIComponent(tz)}`,
      uid
    ),
  findOverlaps: (uid: string, partnerId: string, tz: string) =>
    req<{
      partner_id: string;
      overlaps: { start_utc: string; end_utc: string; summary: string; call_mode: string }[];
    }>(`/api/v1/schedule/overlaps/${partnerId}?viewer_tz=${encodeURIComponent(tz)}`, uid),
  bookCall: (
    uid: string,
    payload: {
      partner_id: string;
      start_iso: string;
      duration_minutes: number;
      timezone: string;
      call_mode: "voice" | "video";
      notes?: string;
    }
  ) =>
    req<ScheduledCallItem>("/api/v1/schedule/book", uid, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listScheduledCalls: (uid: string) =>
    req<ScheduledCallItem[]>("/api/v1/schedule/calls", uid),
  respondScheduledCall: (
    uid: string,
    callId: string,
    action: "accept" | "decline" | "cancel" | "switch_mode",
    new_call_mode?: "voice" | "video"
  ) =>
    req<{ id: string; status: string; call_mode: string }>(
      `/api/v1/schedule/calls/${callId}`,
      uid,
      { method: "PATCH", body: JSON.stringify({ action, new_call_mode }) }
    ),

  // Live Calls & Instant Chemistry
  startCall: (
    uid: string,
    callee_id: string,
    call_mode: "voice" | "video",
    is_instant_chemistry = false
  ) =>
    req<{
      call_id: string;
      status: string;
      call_mode: string;
      duration_limit_sec: number | null;
    }>("/api/v1/calls/start", uid, {
      method: "POST",
      body: JSON.stringify({ callee_id, call_mode, is_instant_chemistry }),
    }),
  endCall: (uid: string, callId: string, emergency = false) =>
    req<{ status: string }>(
      `/api/v1/calls/${callId}/end?emergency=${emergency ? "true" : "false"}`,
      uid,
      { method: "POST" }
    ),
  setChemistryPresence: (
    uid: string,
    call_mode: "voice" | "video" | "either",
    duration_minutes: number
  ) =>
    req<{ expires_at: string }>("/api/v1/chemistry/presence", uid, {
      method: "POST",
      body: JSON.stringify({ call_mode, duration_minutes }),
    }),
  submitChemistryDecision: (
    uid: string,
    callId: string,
    decision:
      | "keep_talking"
      | "schedule_another_call"
      | "interested_in_meeting"
      | "no_connection"
  ) =>
    req<{ mutual_positive: boolean | null; revealed_outcome?: string }>(
      `/api/v1/chemistry/${callId}/decision`,
      uid,
      { method: "POST", body: JSON.stringify({ decision }) }
    ),

  // Social & Videos
  getSocialFeed: (uid: string) =>
    req<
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
    >("/api/v1/social/feed", uid),
  requestFollow: (uid: string, targetId: string) =>
    req<{ status: string }>(`/api/v1/social/follow/${targetId}`, uid, {
      method: "POST",
    }),
  expressDatingInterest: (uid: string, targetId: string) =>
    req<{ status: string }>(
      `/api/v1/social/express-dating-interest/${targetId}`,
      uid,
      { method: "POST" }
    ),

  // Monetization
  getTiers: (uid: string) =>
    req<{
      current_tier: string;
      tiers: {
        tier: string;
        display_name: string;
        monthly_price_usd: number;
        daily_likes_limit: number;
      }[];
    }>("/api/v1/subscriptions/tiers", uid),
  sandboxUpgrade: (uid: string, tier: "free" | "plus" | "premium" | "elite") =>
    req<{ subscription_tier: string }>("/api/v1/subscriptions/sandbox-upgrade", uid, {
      method: "POST",
      body: JSON.stringify({ tier }),
    }),

  // Private AI Dating Sandbox
  getSandboxStatus: (uid: string) =>
    req<{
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
        looking_for: string;
        vibe_tags: string[];
      };
    }>("/api/v1/sandbox/status", uid),
  toggleSandbox: (
    uid: string,
    payload: {
      ai_dating_sandbox_enabled?: boolean;
      sandbox_sim_voice_enabled?: boolean;
      sandbox_sim_video_enabled?: boolean;
    }
  ) =>
    req<{
      ai_dating_sandbox_enabled: boolean;
      sandbox_sim_voice_enabled: boolean;
      sandbox_sim_video_enabled: boolean;
    }>("/api/v1/sandbox/toggle", uid, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listSandboxPersonas: (uid: string) =>
    req<SandboxPersonaItem[]>("/api/v1/sandbox/personas", uid),
  simulateSandboxTurn: (
    uid: string,
    payload: {
      persona_id: string;
      utterance: string;
      mode: "voice_message" | "video_message" | "live_voice_call" | "live_video_call";
    }
  ) =>
    req<{
      persona_name: string;
      reply_text: string;
      audio_wav_base64: string;
      turn_count: number;
      interest_delta: number;
    }>("/api/v1/sandbox/simulate-turn", uid, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getSandboxCoaching: (uid: string, personaId: string) =>
    req<{
      coaching: {
        disclaimer: string;
        overall_score: number;
        dimensions: { metric: string; score: number; evidence: string }[];
        alternative_phrasings: { instead_of: string; try: string }[];
      };
    }>(`/api/v1/sandbox/coaching/${personaId}`, uid, { method: "POST" }),
  resetSandbox: (uid: string) =>
    req<{ status: string }>("/api/v1/sandbox/reset", uid, { method: "POST" }),
};
