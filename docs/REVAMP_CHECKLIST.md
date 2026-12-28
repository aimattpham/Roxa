# Roxa Video-First Platform — Implementation Checklist

Checkpoint branch: `checkpoint-pre-revamp-2026-12-28` (`99ba736c`)
DB snapshot: `.roxa_logs/roxa_local.db.pre-revamp.bak`

## Phase 1: Core Dating MVP
- [x] Existing repository architecture audit & baseline test verification (40/40 passed)
- [x] Recoverable git checkpoint + local DB snapshot
- [x] Database schema & Alembic migration `0002_roxa_v4_platform.py` (13 normalized tables, round-trip verified)
- [x] Strict video/voice-only messaging enforcement (accessibility override only; transcription failures never destroy media)
- [x] Safety & Trust API: block/unblock, unmatch, report user/message/call, account deletion & data retention
- [x] 5-Tab Mobile-First Navigation (`Discover`, `Social`, `Matches`, `Calls & Schedule`, `My Profile`)
- [x] Full-screen vertical video Discover feed & zero public popularity metrics
- [x] Guided video/voice onboarding prompts + configurable secondary photo limits (0-3)

## Phase 2: Communication
- [x] Live voice & video calling with explicit acceptance, mutual voice-to-video upgrade, hide self-view, emergency exit, and media track release signal
- [x] Instant Chemistry mode (15/30/60m availability, 3-minute timed sessions, private mutual-only post-call reveal, 5/10/unlimited extensions, permanent disable toggle)
- [x] Smart Video Call Scheduler (presets, recurring, voice vs video, DST-aware `ZoneInfo` timezones, 6 visibility scopes, quick recipient groups, mutual overlap finder, server-side atomic double-booking prevention)

## Phase 3: Intelligence & Private AI Dating Sandbox
- [x] Stage 1 Mutual Eligibility engine (`essential` / `important` / `nice_to_have` / `no_preference`)
- [x] Stage 2 Configurable 10-factor Preference Alignment engine (100% starting weights, similarity/complementarity/flexibility, separate `confidence_score` for missing answers)
- [x] 15 Situational Compatibility Questions + "Why You Might Connect" / "Topics Worth Discussing" explanations
- [x] Private AI Dating Sandbox (strict `is_sandbox_account` production isolation, fail-closed prod guard, `AI Dating Sandbox = ON/OFF`, independent Voice/Video sim toggles)
- [x] Matt Pham personal test profile + 20 fictional adult Latina personas (25-35) with varied compatibility, boundaries, persistence, reset/clear history
- [x] Simulated voice & video call engine + honest `AvatarProviderInterface` fallback + Private 0-100 Behavioral Coaching Rubric

## Phase 4: Optional Social Mode
- [x] Independent dating/social visibility controls (`dating_only`, `dating_and_social`, `social_disabled`, `dating_paused`, `private`)
- [x] Private-by-default social video publishing, approval-based follows, nonverbal reactions
- [x] Strict server-side enforcement: social visibility/follows NEVER grant messaging or calling privileges without mutual dating match

## Phase 5: Business, Monetization, Analytics & Verification
- [x] Server-side subscription tiers (`Free`, `Plus` $14.99, `Premium` $24.99, `Elite` $39.99) — safety & matched messaging always free
- [x] Privacy-conscious analytics (sandbox vs production separation) + feature flags + cost tracking
- [x] All 20 Required Automated Tests passing (`backend/tests/test_roxa_revamp_suite.py`)
- [x] Existing 40 backend tests + Alembic round-trip passing (43/43) + Frontend `next build` clean

## Remaining Production External Integrations (Awaiting Credentials)
- [ ] Managed WebRTC SFU / TURN relay (`LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET`) for multi-network live calls
- [ ] Real-time lip-synced video avatar provider (`HEYGEN_API_KEY` or `TAVUS_API_KEY`) for simulated video calls
- [ ] Production Stripe / App Store / Play Billing webhook integration (currently sandbox development billing)
- [ ] Signed S3 / Cloudflare R2 + Mux/Cloudflare Stream video storage & adaptive HLS transcoding
- [ ] Third-party ID / age verification provider (e.g. Stripe Identity / Persona)
