import type {
  ActiveMode,
  ChatMessage,
  ChatRecap,
  CompatibilityResponse,
  DailySlateResponse,
  DiscoverCandidate,
  MatchItem,
  MessageKind,
  OnboardingCompleteResponse,
  OnboardingSessionOut,
  OnboardingTurnResponse,
  PacingSignal,
  PostKind,
  Profile,
  TagSuggestionResponse,
  VibePost,
  VoiceOpenerPreview,
  VoicePreview,
  WingmanResponse,
} from "./types";

const ENV_API_BASE = process.env.NEXT_PUBLIC_API_BASE || "";
const ENV_WS_BASE = process.env.NEXT_PUBLIC_WS_BASE || "";

export function getApiBase(): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname || "localhost";
    // If opened on iPhone/Android via Mac LAN IP, always talk to that same host:8000
    if (
      host !== "localhost" &&
      host !== "127.0.0.1" &&
      (!ENV_API_BASE || ENV_API_BASE.includes("localhost"))
    ) {
      const proto = window.location.protocol === "https:" ? "https:" : "http:";
      return `${proto}//${host}:8000`;
    }
  }
  return ENV_API_BASE || "http://localhost:8000";
}

export function getWsBase(): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname || "localhost";
    if (
      host !== "localhost" &&
      host !== "127.0.0.1" &&
      (!ENV_WS_BASE || ENV_WS_BASE.includes("localhost"))
    ) {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      return `${proto}//${host}:8000`;
    }
  }
  return ENV_WS_BASE || "ws://localhost:8000";
}

export const API_BASE = ENV_API_BASE || "http://localhost:8000";
export const WS_BASE = ENV_WS_BASE || "ws://localhost:8000";

async function apiRequest<T>(
  path: string,
  viewerId: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("X-Demo-User-Id", viewerId);

  const res = await fetch(`${getApiBase()}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      detail = data.detail || detail;
    } catch {
      // keep status text
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export const roxaApi = {
  // Profiles & Personas
  getPersonas: (viewerId: string) =>
    apiRequest<Profile[]>("/api/v1/profiles/personas", viewerId),

  getMe: (viewerId: string) =>
    apiRequest<Profile>("/api/v1/profiles/me", viewerId),

  getProfileVoiceIntro: (viewerId: string, userId: string) =>
    apiRequest<VoicePreview>(
      `/api/v1/profiles/${encodeURIComponent(userId)}/voice-intro`,
      viewerId
    ),

  // Voice-First Zero-Typing Onboarding
  startOnboarding: (viewerId: string, mode: ActiveMode) =>
    apiRequest<OnboardingSessionOut>("/api/v1/onboarding/start", viewerId, {
      method: "POST",
      body: JSON.stringify({ mode }),
    }),

  submitOnboardingTurn: (
    viewerId: string,
    payload: {
      session_id: string;
      audio_wav_base64?: string;
      transcript?: string;
      store_audio_consent?: boolean;
      store_excerpts_consent?: boolean;
    }
  ) =>
    apiRequest<OnboardingTurnResponse>("/api/v1/onboarding/turn", viewerId, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  completeOnboarding: (
    viewerId: string,
    payload: {
      session_id: string;
      store_audio_consent?: boolean;
      store_excerpts_consent?: boolean;
    }
  ) =>
    apiRequest<OnboardingCompleteResponse>(
      "/api/v1/onboarding/complete",
      viewerId,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  // Feed & Hangouts
  getFeed: (viewerId: string, mode: ActiveMode, kind?: PostKind) => {
    const qs = new URLSearchParams({ mode });
    if (kind) qs.set("kind", kind);
    return apiRequest<VibePost[]>(`/api/v1/feed?${qs.toString()}`, viewerId);
  },

  createPost: (
    viewerId: string,
    payload: {
      mode: "social" | "dating" | "both";
      kind: PostKind;
      content: string;
      vibe_tags: string[];
      voice_transcript?: string | null;
      hangout_title?: string | null;
      location_name?: string | null;
      hangout_time?: string | null;
      max_spots?: number | null;
    }
  ) =>
    apiRequest<VibePost>("/api/v1/posts", viewerId, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  toggleReaction: (viewerId: string, postId: string, emoji: string) =>
    apiRequest<VibePost>(`/api/v1/posts/${postId}/react`, viewerId, {
      method: "POST",
      body: JSON.stringify({ emoji }),
    }),

  toggleJoinHangout: (viewerId: string, postId: string) =>
    apiRequest<VibePost>(`/api/v1/posts/${postId}/join`, viewerId, {
      method: "POST",
    }),

  getVoicePreview: (viewerId: string, postId: string) =>
    apiRequest<VoicePreview>(
      `/api/v1/posts/${postId}/voice-preview`,
      viewerId
    ),

  // Discovery, Curated Daily Slate & Matches
  discover: (viewerId: string, mode: ActiveMode) =>
    apiRequest<DiscoverCandidate[]>(
      `/api/v1/discover?mode=${mode}&limit=24`,
      viewerId
    ),

  getDailySlate: (viewerId: string, mode: ActiveMode, slateSize = 24) =>
    apiRequest<DailySlateResponse>(
      `/api/v1/discover/slate?mode=${mode}&slate_size=${slateSize}`,
      viewerId
    ),

  sparkUser: (
    viewerId: string,
    targetUserId: string,
    mode: ActiveMode,
    action: "spark" | "pass" = "spark"
  ) =>
    apiRequest<MatchItem>("/api/v1/matches/spark", viewerId, {
      method: "POST",
      body: JSON.stringify({
        target_user_id: targetUserId,
        mode,
        action,
      }),
    }),

  getMatches: (viewerId: string) =>
    apiRequest<MatchItem[]>("/api/v1/matches", viewerId),

  // Chat, Voice Notes, Mutual Pacing & Check-Ins
  getMessages: (viewerId: string, matchId: string) =>
    apiRequest<ChatMessage[]>(`/api/v1/chat/${matchId}/messages`, viewerId),

  sendMessage: (
    viewerId: string,
    matchId: string,
    content: string,
    isAiIcebreaker = false,
    messageKind: MessageKind = "video_note",
    audioWavBase64?: string
  ) =>
    apiRequest<ChatMessage>(`/api/v1/chat/${matchId}/messages`, viewerId, {
      method: "POST",
      body: JSON.stringify({
        content,
        is_ai_icebreaker: isAiIcebreaker,
        message_kind: messageKind,
        audio_wav_base64: audioWavBase64,
      }),
    }),

  getMessageVoicePreview: (
    viewerId: string,
    matchId: string,
    messageId: string
  ) =>
    apiRequest<VoicePreview>(
      `/api/v1/chat/${matchId}/messages/${messageId}/voice-preview`,
      viewerId
    ),

  getPacingSignals: (viewerId: string, matchId: string) =>
    apiRequest<PacingSignal>(`/api/v1/chat/${matchId}/pacing`, viewerId),

  sendVoiceCheckin: (
    viewerId: string,
    matchId: string,
    payload: {
      action?: "propose" | "accept";
      duration_minutes?: number;
      topic_hook?: string;
    } = {}
  ) =>
    apiRequest<ChatMessage>(`/api/v1/chat/${matchId}/checkin`, viewerId, {
      method: "POST",
      body: JSON.stringify({
        action: payload.action ?? "propose",
        duration_minutes: payload.duration_minutes ?? 5,
        topic_hook: payload.topic_hook ?? "",
      }),
    }),

  recapChat: (viewerId: string, matchId: string) =>
    apiRequest<ChatRecap>(`/api/v1/chat/${matchId}/recap`, viewerId, {
      method: "POST",
    }),

  // Multi-Agent AI
  analyzeCompatibility: (
    viewerId: string,
    targetUserId: string,
    forceRefresh = false
  ) =>
    apiRequest<CompatibilityResponse>("/api/v1/ai/compatibility", viewerId, {
      method: "POST",
      body: JSON.stringify({
        target_user_id: targetUserId,
        force_refresh: forceRefresh,
      }),
    }),

  getWingmanIcebreakers: (
    viewerId: string,
    targetUserId: string,
    toneHint = ""
  ) =>
    apiRequest<WingmanResponse>("/api/v1/ai/wingman/icebreakers", viewerId, {
      method: "POST",
      body: JSON.stringify({
        target_user_id: targetUserId,
        tone_hint: toneHint,
      }),
    }),

  previewVoiceOpener: (viewerId: string, text: string) =>
    apiRequest<VoiceOpenerPreview>(
      "/api/v1/ai/wingman/voice-opener",
      viewerId,
      {
        method: "POST",
        body: JSON.stringify({ text }),
      }
    ),

  suggestTags: (viewerId: string, text: string) =>
    apiRequest<TagSuggestionResponse>("/api/v1/ai/tags/suggest", viewerId, {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
};
