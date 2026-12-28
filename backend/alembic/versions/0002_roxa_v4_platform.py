"""Roxa v4 video-first platform tables

Revision ID: 0002
Revises: 0001
"""
from alembic import op
import sqlalchemy as sa


revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "user_preferences",
        sa.Column("user_id", sa.String(length=64), nullable=False),
        sa.Column("is_sandbox_account", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("dating_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("social_enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("dating_paused", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("social_visibility", sa.String(length=24), nullable=False, server_default="private"),
        sa.Column("allow_accessibility_text", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("allow_timed_chemistry", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("sound_muted_default", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("hide_self_view", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("subscription_tier", sa.String(length=24), nullable=False, server_default="free"),
        sa.Column("timezone", sa.String(length=64), nullable=False, server_default="America/Los_Angeles"),
        sa.Column("max_secondary_photos", sa.Integer(), nullable=False, server_default="3"),
        sa.Column("dealbreakers_json", sa.JSON(), nullable=False),
        sa.Column("compatibility_answers_json", sa.JSON(), nullable=False),
        sa.Column("compatibility_weights_json", sa.JSON(), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("data_retention_days", sa.Integer(), nullable=False, server_default="30"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
    )
    op.create_index("ix_user_preferences_is_sandbox_account", "user_preferences", ["is_sandbox_account"])
    op.create_index("ix_user_preferences_subscription_tier", "user_preferences", ["subscription_tier"])
    op.create_index("ix_user_preferences_deleted_at", "user_preferences", ["deleted_at"])

    op.create_table(
        "video_intro_media",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.String(length=64), nullable=False),
        sa.Column("kind", sa.String(length=24), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("prompt_question", sa.String(length=240), nullable=False),
        sa.Column("video_url", sa.String(length=512), nullable=False),
        sa.Column("caption_text", sa.Text(), nullable=False),
        sa.Column("duration_sec", sa.Integer(), nullable=False),
        sa.Column("is_published_to_social", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("is_primary_intro", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("transcription_status", sa.String(length=24), nullable=False, server_default="completed"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_video_intro_media_user_id", "video_intro_media", ["user_id"])
    op.create_index("ix_video_intro_media_kind", "video_intro_media", ["kind"])
    op.create_index("ix_video_intro_media_is_published_to_social", "video_intro_media", ["is_published_to_social"])
    op.create_index("ix_video_intro_media_created_at", "video_intro_media", ["created_at"])

    op.create_table(
        "user_blocks",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("blocker_id", sa.String(length=64), nullable=False),
        sa.Column("blocked_id", sa.String(length=64), nullable=False),
        sa.Column("reason", sa.String(length=240), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["blocker_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["blocked_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("blocker_id", "blocked_id", name="uq_blocker_blocked"),
    )
    op.create_index("ix_user_blocks_blocker_id", "user_blocks", ["blocker_id"])
    op.create_index("ix_user_blocks_blocked_id", "user_blocks", ["blocked_id"])

    op.create_table(
        "safety_reports",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("reporter_id", sa.String(length=64), nullable=False),
        sa.Column("target_user_id", sa.String(length=64), nullable=False),
        sa.Column("target_message_id", sa.String(length=64), nullable=True),
        sa.Column("target_call_id", sa.String(length=64), nullable=True),
        sa.Column("category", sa.String(length=48), nullable=False),
        sa.Column("details", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["reporter_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["target_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_safety_reports_reporter_id", "safety_reports", ["reporter_id"])
    op.create_index("ix_safety_reports_target_user_id", "safety_reports", ["target_user_id"])
    op.create_index("ix_safety_reports_created_at", "safety_reports", ["created_at"])

    op.create_table(
        "saved_profiles",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.String(length=64), nullable=False),
        sa.Column("target_user_id", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["target_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "target_user_id", name="uq_saved_user_target"),
    )
    op.create_index("ix_saved_profiles_user_id", "saved_profiles", ["user_id"])
    op.create_index("ix_saved_profiles_target_user_id", "saved_profiles", ["target_user_id"])

    op.create_table(
        "social_follows",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("follower_id", sa.String(length=64), nullable=False),
        sa.Column("followee_id", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["follower_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["followee_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("follower_id", "followee_id", name="uq_follower_followee"),
    )
    op.create_index("ix_social_follows_follower_id", "social_follows", ["follower_id"])
    op.create_index("ix_social_follows_followee_id", "social_follows", ["followee_id"])
    op.create_index("ix_social_follows_status", "social_follows", ["status"])

    op.create_table(
        "availability_slots",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.String(length=64), nullable=False),
        sa.Column("start_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("call_mode", sa.String(length=16), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False),
        sa.Column("timezone", sa.String(length=64), nullable=False),
        sa.Column("recurring_rule", sa.String(length=64), nullable=True),
        sa.Column("visibility", sa.String(length=24), nullable=False),
        sa.Column("allowed_user_ids", sa.JSON(), nullable=False),
        sa.Column("excluded_user_ids", sa.JSON(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_availability_slots_user_id", "availability_slots", ["user_id"])
    op.create_index("ix_availability_slots_start_utc", "availability_slots", ["start_utc"])
    op.create_index("ix_availability_slots_end_utc", "availability_slots", ["end_utc"])
    op.create_index("ix_availability_slots_visibility", "availability_slots", ["visibility"])
    op.create_index("ix_availability_slots_is_active", "availability_slots", ["is_active"])

    op.create_table(
        "recipient_groups",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("member_user_ids", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_recipient_groups_user_id", "recipient_groups", ["user_id"])

    op.create_table(
        "scheduled_calls",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("requester_id", sa.String(length=64), nullable=False),
        sa.Column("recipient_id", sa.String(length=64), nullable=False),
        sa.Column("slot_id", sa.String(length=64), nullable=True),
        sa.Column("start_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("call_mode", sa.String(length=16), nullable=False),
        sa.Column("timezone", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("notes", sa.String(length=240), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["matches.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["requester_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["recipient_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_scheduled_calls_match_id", "scheduled_calls", ["match_id"])
    op.create_index("ix_scheduled_calls_requester_id", "scheduled_calls", ["requester_id"])
    op.create_index("ix_scheduled_calls_recipient_id", "scheduled_calls", ["recipient_id"])
    op.create_index("ix_scheduled_calls_start_utc", "scheduled_calls", ["start_utc"])
    op.create_index("ix_scheduled_calls_end_utc", "scheduled_calls", ["end_utc"])
    op.create_index("ix_scheduled_calls_status", "scheduled_calls", ["status"])

    op.create_table(
        "call_sessions",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("caller_id", sa.String(length=64), nullable=False),
        sa.Column("callee_id", sa.String(length=64), nullable=False),
        sa.Column("call_mode", sa.String(length=16), nullable=False),
        sa.Column("is_instant_chemistry", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("duration_limit_sec", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("video_upgrade_requested_by", sa.String(length=64), nullable=True),
        sa.Column("video_upgrade_accepted", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("caller_decision", sa.String(length=32), nullable=True),
        sa.Column("callee_decision", sa.String(length=32), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["match_id"], ["matches.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["caller_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["callee_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_call_sessions_match_id", "call_sessions", ["match_id"])
    op.create_index("ix_call_sessions_caller_id", "call_sessions", ["caller_id"])
    op.create_index("ix_call_sessions_callee_id", "call_sessions", ["callee_id"])
    op.create_index("ix_call_sessions_status", "call_sessions", ["status"])

    op.create_table(
        "instant_chemistry_presence",
        sa.Column("user_id", sa.String(length=64), nullable=False),
        sa.Column("call_mode", sa.String(length=16), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("is_sandbox", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
    )
    op.create_index("ix_instant_chemistry_presence_expires_at", "instant_chemistry_presence", ["expires_at"])
    op.create_index("ix_instant_chemistry_presence_is_sandbox", "instant_chemistry_presence", ["is_sandbox"])

    op.create_table(
        "analytics_events",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.String(length=64), nullable=True),
        sa.Column("event_name", sa.String(length=80), nullable=False),
        sa.Column("is_sandbox", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("properties_json", sa.JSON(), nullable=False),
        sa.Column("estimated_cost_usd", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_analytics_events_user_id", "analytics_events", ["user_id"])
    op.create_index("ix_analytics_events_event_name", "analytics_events", ["event_name"])
    op.create_index("ix_analytics_events_is_sandbox", "analytics_events", ["is_sandbox"])
    op.create_index("ix_analytics_events_created_at", "analytics_events", ["created_at"])

    op.create_table(
        "sandbox_conversations",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("dev_user_id", sa.String(length=64), nullable=False),
        sa.Column("persona_id", sa.String(length=64), nullable=False),
        sa.Column("transcript_json", sa.JSON(), nullable=False),
        sa.Column("memory_summary", sa.Text(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("dev_user_id", "persona_id", name="uq_sandbox_dev_persona"),
    )
    op.create_index("ix_sandbox_conversations_dev_user_id", "sandbox_conversations", ["dev_user_id"])
    op.create_index("ix_sandbox_conversations_persona_id", "sandbox_conversations", ["persona_id"])


def downgrade():
    for tbl in (
        "sandbox_conversations",
        "analytics_events",
        "instant_chemistry_presence",
        "call_sessions",
        "scheduled_calls",
        "recipient_groups",
        "availability_slots",
        "social_follows",
        "saved_profiles",
        "safety_reports",
        "user_blocks",
        "video_intro_media",
        "user_preferences",
    ):
        op.drop_table(tbl)
