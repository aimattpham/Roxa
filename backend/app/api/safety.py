"""Safety, Trust, Blocking, Unmatching, Reporting, Privacy Preferences & Account Deletion."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import and_, delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.core.security import require_current_user_id
from app.models.entities import Match, Message, Profile, User, VibePost
from app.models.platform import (
    AvailabilitySlot,
    CallSession,
    RecipientGroup,
    SafetyReport,
    SavedProfile,
    ScheduledCall,
    SocialFollow,
    UserBlock,
    UserPreference,
    VideoIntroMedia,
)

router = APIRouter(tags=["safety & privacy"])


async def ensure_user_pref(session: AsyncSession, user_id: str) -> UserPreference:
    pref = await session.get(UserPreference, user_id)
    if pref is None:
        pref = UserPreference(
            user_id=user_id,
            is_sandbox_account=user_id.startswith("sbx_"),
        )
        session.add(pref)
        await session.flush()
    return pref


async def is_blocked_between(session: AsyncSession, uid_a: str, uid_b: str) -> bool:
    row = (
        await session.execute(
            select(UserBlock.id).where(
                or_(
                    and_(UserBlock.blocker_id == uid_a, UserBlock.blocked_id == uid_b),
                    and_(UserBlock.blocker_id == uid_b, UserBlock.blocked_id == uid_a),
                )
            )
        )
    ).first()
    return row is not None


async def has_mutual_dating_match(session: AsyncSession, uid_a: str, uid_b: str) -> Match | None:
    return (
        await session.execute(
            select(Match).where(
                Match.status == "matched",
                or_(
                    and_(Match.user_a_id == uid_a, Match.user_b_id == uid_b),
                    and_(Match.user_a_id == uid_b, Match.user_b_id == uid_a),
                ),
            )
        )
    ).scalar_one_or_none()


async def is_sandbox_account(session: AsyncSession, user_id: str) -> bool:
    if user_id.startswith("sbx_"):
        return True
    pref = await session.get(UserPreference, user_id)
    return bool(pref and pref.is_sandbox_account)


async def revoke_pair_access(session: AsyncSession, uid_a: str, uid_b: str) -> None:
    """Immediately revoke schedules, active calls, follows, and saves between two users."""
    now = datetime.now(timezone.utc)
    calls = (
        await session.execute(
            select(ScheduledCall).where(
                or_(
                    and_(ScheduledCall.requester_id == uid_a, ScheduledCall.recipient_id == uid_b),
                    and_(ScheduledCall.requester_id == uid_b, ScheduledCall.recipient_id == uid_a),
                ),
                ScheduledCall.status.in_(["pending", "accepted", "rescheduled"]),
            )
        )
    ).scalars().all()
    for c in calls:
        c.status = "cancelled"
        c.updated_at = now

    live_calls = (
        await session.execute(
            select(CallSession).where(
                or_(
                    and_(CallSession.caller_id == uid_a, CallSession.callee_id == uid_b),
                    and_(CallSession.caller_id == uid_b, CallSession.callee_id == uid_a),
                ),
                CallSession.status.in_(["ringing", "active"]),
            )
        )
    ).scalars().all()
    for lc in live_calls:
        lc.status = "ended"
        lc.ended_at = now

    await session.execute(
        delete(SocialFollow).where(
            or_(
                and_(SocialFollow.follower_id == uid_a, SocialFollow.followee_id == uid_b),
                and_(SocialFollow.follower_id == uid_b, SocialFollow.followee_id == uid_a),
            )
        )
    )
    await session.execute(
        delete(SavedProfile).where(
            or_(
                and_(SavedProfile.user_id == uid_a, SavedProfile.target_user_id == uid_b),
                and_(SavedProfile.user_id == uid_b, SavedProfile.target_user_id == uid_a),
            )
        )
    )


class BlockRequest(BaseModel):
    target_user_id: str
    reason: str = Field(default="", max_length=240)


class ReportRequest(BaseModel):
    target_user_id: str
    target_message_id: str | None = None
    target_call_id: str | None = None
    category: Literal["harassment", "explicit", "impersonation", "spam", "safety", "underage"] = "harassment"
    details: str = Field(default="", max_length=1500)


class PreferencesPatch(BaseModel):
    dating_enabled: bool | None = None
    social_enabled: bool | None = None
    dating_paused: bool | None = None
    social_visibility: Literal["private", "followers", "public"] | None = None
    allow_accessibility_text: bool | None = None
    allow_timed_chemistry: bool | None = None
    sound_muted_default: bool | None = None
    hide_self_view: bool | None = None
    timezone: str | None = Field(default=None, max_length=64)
    dealbreakers_json: dict | None = None


@router.post("/api/v1/safety/block", status_code=status.HTTP_201_CREATED)
async def block_user(
    body: BlockRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    if body.target_user_id == current_user_id:
        raise HTTPException(status_code=400, detail="Cannot block yourself.")

    existing = (
        await session.execute(
            select(UserBlock).where(
                UserBlock.blocker_id == current_user_id,
                UserBlock.blocked_id == body.target_user_id,
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        session.add(
            UserBlock(
                blocker_id=current_user_id,
                blocked_id=body.target_user_id,
                reason=body.reason.strip(),
            )
        )

    # Unmatch any existing match and immediately revoke schedules/calls/follows
    matches = (
        await session.execute(
            select(Match).where(
                or_(
                    and_(Match.user_a_id == current_user_id, Match.user_b_id == body.target_user_id),
                    and_(Match.user_a_id == body.target_user_id, Match.user_b_id == current_user_id),
                )
            )
        )
    ).scalars().all()
    for m in matches:
        m.status = "unmatched"

    await revoke_pair_access(session, current_user_id, body.target_user_id)
    await session.commit()
    return {"status": "blocked", "target_user_id": body.target_user_id, "revoked_access": True}


@router.delete("/api/v1/safety/block/{target_user_id}")
async def unblock_user(
    target_user_id: str,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    await session.execute(
        delete(UserBlock).where(
            UserBlock.blocker_id == current_user_id,
            UserBlock.blocked_id == target_user_id,
        )
    )
    await session.commit()
    return {"status": "unblocked", "target_user_id": target_user_id}


@router.get("/api/v1/safety/blocks")
async def list_blocks(
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> list[dict]:
    rows = (
        await session.execute(
            select(UserBlock).where(UserBlock.blocker_id == current_user_id)
        )
    ).scalars().all()
    return [
        {"blocked_id": r.blocked_id, "reason": r.reason, "created_at": r.created_at.isoformat()}
        for r in rows
    ]


@router.post("/api/v1/safety/unmatch/{match_id}")
async def unmatch_user(
    match_id: str,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    match = await session.get(Match, match_id)
    if match is None or current_user_id not in (match.user_a_id, match.user_b_id):
        raise HTTPException(status_code=404, detail="Match not found.")
    partner_id = match.user_b_id if match.user_a_id == current_user_id else match.user_a_id
    match.status = "unmatched"
    await revoke_pair_access(session, current_user_id, partner_id)
    await session.commit()
    return {"status": "unmatched", "match_id": match_id, "revoked_schedules_and_calls": True}


@router.post("/api/v1/safety/report", status_code=status.HTTP_201_CREATED)
async def report_user(
    body: ReportRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    rpt = SafetyReport(
        reporter_id=current_user_id,
        target_user_id=body.target_user_id,
        target_message_id=body.target_message_id,
        target_call_id=body.target_call_id,
        category=body.category,
        details=body.details.strip(),
    )
    session.add(rpt)
    await session.commit()
    return {"report_id": rpt.id, "status": rpt.status, "category": rpt.category}


@router.get("/api/v1/preferences/me")
async def get_my_preferences(
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    pref = await ensure_user_pref(session, current_user_id)
    await session.commit()
    return {
        "user_id": pref.user_id,
        "dating_enabled": pref.dating_enabled,
        "social_enabled": pref.social_enabled,
        "dating_paused": pref.dating_paused,
        "social_visibility": pref.social_visibility,
        "allow_accessibility_text": pref.allow_accessibility_text,
        "allow_timed_chemistry": pref.allow_timed_chemistry,
        "sound_muted_default": pref.sound_muted_default,
        "hide_self_view": pref.hide_self_view,
        "subscription_tier": pref.subscription_tier,
        "timezone": pref.timezone,
        "dealbreakers_json": pref.dealbreakers_json or {},
    }


@router.patch("/api/v1/preferences/me")
async def update_my_preferences(
    body: PreferencesPatch,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    pref = await ensure_user_pref(session, current_user_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(pref, k, v)
    await session.commit()
    return await get_my_preferences(current_user_id=current_user_id, session=session)


@router.delete("/api/v1/account/me")
async def delete_my_account(
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    """Always free: immediately deletes private media, availability, schedules, and scrubs profile."""
    now = datetime.now(timezone.utc)
    pref = await ensure_user_pref(session, current_user_id)
    pref.deleted_at = now
    pref.dating_enabled = False
    pref.social_enabled = False
    pref.dating_paused = True

    await session.execute(delete(VideoIntroMedia).where(VideoIntroMedia.user_id == current_user_id))
    await session.execute(delete(AvailabilitySlot).where(AvailabilitySlot.user_id == current_user_id))
    await session.execute(delete(RecipientGroup).where(RecipientGroup.user_id == current_user_id))
    await session.execute(delete(SavedProfile).where(SavedProfile.user_id == current_user_id))
    await session.execute(
        delete(ScheduledCall).where(
            or_(ScheduledCall.requester_id == current_user_id, ScheduledCall.recipient_id == current_user_id)
        )
    )
    await session.execute(delete(VibePost).where(VibePost.author_id == current_user_id))
    await session.execute(delete(Message).where(Message.sender_id == current_user_id))

    prof = await session.get(Profile, current_user_id)
    if prof is not None:
        prof.display_name = "Deleted Account"
        prof.bio = ""
        prof.avatar_url = ""
        prof.vibe_tags = []
        prof.vibe_prompts = []

    await session.commit()
    return {
        "status": "deleted_and_scheduled_for_purge",
        "user_id": current_user_id,
        "deleted_at": now.isoformat(),
        "private_media_removed": True,
        "availability_removed": True,
    }
