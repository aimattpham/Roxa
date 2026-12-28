"""Roxa v4 Video-First Platform SQLAlchemy 2.0 relational models.

Cleanly extends the existing User/Profile/VibePost/Match/Message schema with:
- Privacy, Social/Dating mode controls, Accessibility & Dealbreakers (UserPreference)
- Safety & Trust (UserBlock, SafetyReport, SavedProfile)
- Social Follows with approval controls (SocialFollow)
- Video Introductions & Social Videos (VideoIntroMedia)
- Smart Video Call Scheduler (AvailabilitySlot, RecipientGroup, ScheduledCall)
- Live Calling & Instant Chemistry (CallSession, InstantChemistryPresence)
- Privacy-conscious Analytics (AnalyticsEvent — separates sandbox vs production)
- Private AI Dating Sandbox Memory (SandboxConversation)
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:16]}"


DEFAULT_COMPATIBILITY_WEIGHTS: dict[str, float] = {
    "core_values_goals": 0.20,
    "emotional_communication_conflict": 0.15,
    "lifestyle_routine": 0.15,
    "family_future": 0.10,
    "affection_intimacy": 0.10,
    "personality_social_energy": 0.10,
    "financial_roles": 0.08,
    "communication_frequency": 0.05,
    "intellectual_curiosity": 0.04,
    "shared_hobbies": 0.03,
}


class UserPreference(Base):
    __tablename__ = "user_preferences"

    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    is_sandbox_account: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    dating_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    social_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    dating_paused: Mapped[bool] = mapped_column(Boolean, default=False)
    social_visibility: Mapped[str] = mapped_column(
        String(24), default="private"
    )  # private | followers | public
    allow_accessibility_text: Mapped[bool] = mapped_column(Boolean, default=False)
    allow_timed_chemistry: Mapped[bool] = mapped_column(Boolean, default=True)
    sound_muted_default: Mapped[bool] = mapped_column(Boolean, default=True)
    hide_self_view: Mapped[bool] = mapped_column(Boolean, default=False)
    subscription_tier: Mapped[str] = mapped_column(
        String(24), default="free", index=True
    )  # free | plus | premium | elite
    timezone: Mapped[str] = mapped_column(String(64), default="America/Los_Angeles")
    max_secondary_photos: Mapped[int] = mapped_column(Integer, default=3)
    dealbreakers_json: Mapped[dict] = mapped_column(JSON, default=dict)
    compatibility_answers_json: Mapped[dict] = mapped_column(JSON, default=dict)
    compatibility_weights_json: Mapped[dict] = mapped_column(
        JSON, default=lambda: dict(DEFAULT_COMPATIBILITY_WEIGHTS)
    )
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    data_retention_days: Mapped[int] = mapped_column(Integer, default=30)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, onupdate=_utc_now
    )


class VideoIntroMedia(Base):
    __tablename__ = "video_intro_media"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: _new_id("vid")
    )
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(
        String(24), default="intro", index=True
    )  # intro | humor | lifestyle | hobby | prompt | everyday | social
    title: Mapped[str] = mapped_column(String(160), default="")
    prompt_question: Mapped[str] = mapped_column(String(240), default="")
    video_url: Mapped[str] = mapped_column(String(512), default="")
    caption_text: Mapped[str] = mapped_column(Text, default="")
    duration_sec: Mapped[int] = mapped_column(Integer, default=15)
    is_published_to_social: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    is_primary_intro: Mapped[bool] = mapped_column(Boolean, default=False)
    transcription_status: Mapped[str] = mapped_column(
        String(24), default="completed"
    )  # completed | pending | failed_retryable
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, index=True
    )


class UserBlock(Base):
    __tablename__ = "user_blocks"
    __table_args__ = (
        UniqueConstraint("blocker_id", "blocked_id", name="uq_blocker_blocked"),
    )

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: _new_id("blk")
    )
    blocker_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    blocked_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    reason: Mapped[str] = mapped_column(String(240), default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now
    )


class SafetyReport(Base):
    __tablename__ = "safety_reports"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: _new_id("rpt")
    )
    reporter_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    target_user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    target_message_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    target_call_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    category: Mapped[str] = mapped_column(
        String(48), default="harassment"
    )  # harassment | explicit | impersonation | spam | safety | underage
    details: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(24), default="open")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, index=True
    )


class SavedProfile(Base):
    __tablename__ = "saved_profiles"
    __table_args__ = (
        UniqueConstraint("user_id", "target_user_id", name="uq_saved_user_target"),
    )

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: _new_id("sav")
    )
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    target_user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now
    )


class SocialFollow(Base):
    __tablename__ = "social_follows"
    __table_args__ = (
        UniqueConstraint("follower_id", "followee_id", name="uq_follower_followee"),
    )

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: _new_id("flw")
    )
    follower_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    followee_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    status: Mapped[str] = mapped_column(
        String(24), default="pending", index=True
    )  # pending | approved | declined
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now
    )


class AvailabilitySlot(Base):
    __tablename__ = "availability_slots"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: _new_id("avl")
    )
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    start_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    end_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    call_mode: Mapped[str] = mapped_column(
        String(16), default="video"
    )  # voice | video | either
    duration_minutes: Mapped[int] = mapped_column(Integer, default=20)
    timezone: Mapped[str] = mapped_column(String(64), default="America/Los_Angeles")
    recurring_rule: Mapped[str | None] = mapped_column(String(64), nullable=True)
    visibility: Mapped[str] = mapped_column(
        String(24), default="nobody", index=True
    )  # nobody | all_matches | selected | favorites | all_except | custom_group
    allowed_user_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    excluded_user_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now
    )


class RecipientGroup(Base):
    __tablename__ = "recipient_groups"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: _new_id("grp")
    )
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(80))
    member_user_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now
    )


class ScheduledCall(Base):
    __tablename__ = "scheduled_calls"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: _new_id("scl")
    )
    match_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("matches.id", ondelete="CASCADE"), index=True
    )
    requester_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    recipient_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    slot_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    start_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    end_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    call_mode: Mapped[str] = mapped_column(String(16), default="video")
    timezone: Mapped[str] = mapped_column(String(64), default="America/Los_Angeles")
    status: Mapped[str] = mapped_column(
        String(24), default="pending", index=True
    )  # pending | accepted | declined | rescheduled | cancelled | completed
    notes: Mapped[str] = mapped_column(String(240), default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, onupdate=_utc_now
    )


class CallSession(Base):
    __tablename__ = "call_sessions"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: _new_id("call")
    )
    match_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("matches.id", ondelete="CASCADE"), index=True
    )
    caller_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    callee_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    call_mode: Mapped[str] = mapped_column(String(16), default="voice")
    is_instant_chemistry: Mapped[bool] = mapped_column(Boolean, default=False)
    duration_limit_sec: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), default="ringing", index=True
    )  # ringing | active | ended | declined | emergency_exit
    video_upgrade_requested_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    video_upgrade_accepted: Mapped[bool] = mapped_column(Boolean, default=False)
    caller_decision: Mapped[str | None] = mapped_column(String(32), nullable=True)
    callee_decision: Mapped[str | None] = mapped_column(String(32), nullable=True)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now
    )
    ended_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class InstantChemistryPresence(Base):
    __tablename__ = "instant_chemistry_presence"

    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    call_mode: Mapped[str] = mapped_column(String(16), default="either")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    is_sandbox: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, onupdate=_utc_now
    )


class AnalyticsEvent(Base):
    __tablename__ = "analytics_events"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: _new_id("evt")
    )
    user_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    event_name: Mapped[str] = mapped_column(String(80), index=True)
    is_sandbox: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    properties_json: Mapped[dict] = mapped_column(JSON, default=dict)
    estimated_cost_usd: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, index=True
    )


class SandboxConversation(Base):
    __tablename__ = "sandbox_conversations"
    __table_args__ = (
        UniqueConstraint("dev_user_id", "persona_id", name="uq_sandbox_dev_persona"),
    )

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: _new_id("sbxc")
    )
    dev_user_id: Mapped[str] = mapped_column(String(64), index=True)
    persona_id: Mapped[str] = mapped_column(String(64), index=True)
    transcript_json: Mapped[list[dict]] = mapped_column(JSON, default=list)
    memory_summary: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, onupdate=_utc_now
    )
