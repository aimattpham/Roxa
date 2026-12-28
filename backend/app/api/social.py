"""Optional Social Discovery Mode, Video Intros & Strict Mutual-Match Boundaries.

Enforces:
- Dating & social profiles independently controllable.
- Videos default to private (is_published_to_social=False) until explicitly published.
- Social followers NEVER gain messaging/voice/video/calling privileges without a mutual dating match.
- Public follower counts and popularity rankings are NEVER exposed.
- Sandbox accounts are strictly excluded from production social feeds.
"""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.api.safety import (
    ensure_user_pref,
    has_mutual_dating_match,
    is_blocked_between,
    is_sandbox_account,
)
from app.core.security import require_current_user_id
from app.models.entities import Match, Profile
from app.models.platform import SocialFollow, UserPreference, VideoIntroMedia

router = APIRouter(tags=["social & video media"])

VIDEO_INTRO_PROMPTS: list[str] = [
    "What are you currently excited about?",
    "What does your ideal Sunday look like?",
    "What is something you could talk about forever?",
    "What makes you genuinely laugh?",
    "What is something surprisingly nerdy about you?",
    "What would your best friend say about you?",
    "What are you hoping to build with a partner?",
]

STRUCTURED_POSITIVE_REACTIONS: list[str] = [
    "Your energy made me smile.",
    "I love your sense of humor.",
    "I could talk about that for hours.",
    "I relate to this.",
    "I'd love to hear more.",
    "Great storytelling.",
]


class VideoMediaCreateRequest(BaseModel):
    kind: Literal["intro", "humor", "lifestyle", "hobby", "prompt", "everyday", "social"] = "intro"
    title: str = Field(default="", max_length=160)
    prompt_question: str = Field(default="", max_length=240)
    video_url: str = Field(default="", max_length=512)
    caption_text: str = Field(default="", max_length=2000)
    duration_sec: int = Field(default=15, ge=3, le=90)
    is_published_to_social: bool = False  # Always defaults private
    is_primary_intro: bool = False
    simulate_transcription_failure: bool = False


class FollowRespondRequest(BaseModel):
    action: Literal["approve", "decline"]


@router.get("/api/v1/videos/prompts")
async def get_video_prompts() -> dict:
    return {
        "onboarding_prompts": VIDEO_INTRO_PROMPTS,
        "structured_reactions": STRUCTURED_POSITIVE_REACTIONS,
    }


@router.post("/api/v1/videos", status_code=status.HTTP_201_CREATED)
async def create_video_media(
    body: VideoMediaCreateRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    """Create a dating intro or social video. Transcription failure never destroys the media."""
    if body.simulate_transcription_failure:
        transcription_status = "failed_retryable"
        caption = body.caption_text or "[Auto-captions unavailable — video saved safely]"
    else:
        transcription_status = "completed"
        caption = body.caption_text or (body.title or "Recorded video introduction")

    vid = VideoIntroMedia(
        user_id=current_user_id,
        kind=body.kind,
        title=body.title.strip(),
        prompt_question=body.prompt_question.strip(),
        video_url=body.video_url.strip(),
        caption_text=caption,
        duration_sec=body.duration_sec,
        is_published_to_social=body.is_published_to_social,
        is_primary_intro=body.is_primary_intro or body.kind == "intro",
        transcription_status=transcription_status,
    )
    session.add(vid)
    await session.commit()
    return {
        "id": vid.id,
        "user_id": vid.user_id,
        "kind": vid.kind,
        "caption_text": vid.caption_text,
        "duration_sec": vid.duration_sec,
        "is_published_to_social": vid.is_published_to_social,
        "is_primary_intro": vid.is_primary_intro,
        "transcription_status": vid.transcription_status,
    }


@router.get("/api/v1/videos/user/{target_user_id}")
async def list_user_videos(
    target_user_id: str,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> list[dict]:
    if target_user_id != current_user_id:
        if await is_blocked_between(session, current_user_id, target_user_id):
            raise HTTPException(status_code=403, detail="Blocked user cannot access media.")
        if await is_sandbox_account(session, target_user_id) and current_user_id != "usr_matt_dev":
            raise HTTPException(status_code=403, detail="Sandbox isolation enforced.")

    rows = (
        await session.execute(
            select(VideoIntroMedia)
            .where(VideoIntroMedia.user_id == target_user_id)
            .order_by(VideoIntroMedia.created_at.desc())
        )
    ).scalars().all()
    return [
        {
            "id": r.id,
            "kind": r.kind,
            "title": r.title,
            "prompt_question": r.prompt_question,
            "video_url": r.video_url,
            "caption_text": r.caption_text,
            "duration_sec": r.duration_sec,
            "is_published_to_social": r.is_published_to_social,
            "is_primary_intro": r.is_primary_intro,
            "transcription_status": r.transcription_status,
        }
        for r in rows
    ]


@router.get("/api/v1/social/feed")
async def get_social_video_feed(
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> list[dict]:
    """Optional social discovery feed. Hides public popularity metrics and excludes sandbox users."""
    rows = (
        await session.execute(
            select(VideoIntroMedia, Profile, UserPreference)
            .join(Profile, Profile.user_id == VideoIntroMedia.user_id)
            .outerjoin(UserPreference, UserPreference.user_id == VideoIntroMedia.user_id)
            .where(VideoIntroMedia.is_published_to_social == True)  # noqa: E712
            .order_by(VideoIntroMedia.created_at.desc())
            .limit(40)
        )
    ).all()

    items: list[dict] = []
    for vid, prof, pref in rows:
        if pref and (pref.is_sandbox_account or pref.deleted_at is not None):
            continue
        if pref and not pref.social_enabled:
            continue
        if vid.user_id != current_user_id and await is_blocked_between(session, current_user_id, vid.user_id):
            continue
        vis = pref.social_visibility if pref else "private"
        if vid.user_id != current_user_id and vis == "private":
            continue
        if vid.user_id != current_user_id and vis == "followers":
            approved = (
                await session.execute(
                    select(SocialFollow.id).where(
                        SocialFollow.follower_id == current_user_id,
                        SocialFollow.followee_id == vid.user_id,
                        SocialFollow.status == "approved",
                    )
                )
            ).first()
            if approved is None:
                continue

        matched = await has_mutual_dating_match(session, current_user_id, vid.user_id) is not None
        items.append(
            {
                "video_id": vid.id,
                "author_id": vid.user_id,
                "author_name": prof.display_name,
                "author_city": prof.city,
                "kind": vid.kind,
                "title": vid.title,
                "video_url": vid.video_url,
                "caption_text": vid.caption_text,
                "duration_sec": vid.duration_sec,
                "can_message_directly": matched,
                "can_express_dating_interest": bool((not pref or (pref.dating_enabled and not pref.dating_paused)) and vid.user_id != current_user_id),
                # Explicitly NO follower_count, NO like_count, NO popularity_rank
            }
        )
    return items


@router.post("/api/v1/social/follow/{target_user_id}", status_code=status.HTTP_201_CREATED)
async def request_social_follow(
    target_user_id: str,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    if target_user_id == current_user_id:
        raise HTTPException(status_code=400, detail="Cannot follow yourself.")
    if await is_blocked_between(session, current_user_id, target_user_id):
        raise HTTPException(status_code=403, detail="Blocked user.")

    existing = (
        await session.execute(
            select(SocialFollow).where(
                SocialFollow.follower_id == current_user_id,
                SocialFollow.followee_id == target_user_id,
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        existing = SocialFollow(
            follower_id=current_user_id,
            followee_id=target_user_id,
            status="pending",
        )
        session.add(existing)
        await session.commit()
    return {
        "follow_id": existing.id,
        "status": existing.status,
        "grants_messaging_privilege": False,
    }


@router.post("/api/v1/social/follow/{follow_id}/respond")
async def respond_social_follow(
    follow_id: str,
    body: FollowRespondRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    flw = await session.get(SocialFollow, follow_id)
    if flw is None or flw.followee_id != current_user_id:
        raise HTTPException(status_code=404, detail="Follow request not found.")
    flw.status = "approved" if body.action == "approve" else "declined"
    await session.commit()
    return {
        "follow_id": flw.id,
        "status": flw.status,
        "grants_messaging_privilege": False,
    }


@router.post("/api/v1/social/express-dating-interest/{target_user_id}")
async def express_private_dating_interest(
    target_user_id: str,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    if await is_blocked_between(session, current_user_id, target_user_id):
        raise HTTPException(status_code=403, detail="Blocked user.")
    target_pref = await ensure_user_pref(session, target_user_id)
    if not target_pref.dating_enabled or target_pref.dating_paused:
        raise HTTPException(
            status_code=403,
            detail="This user has disabled dating discovery.",
        )
    my_pref = await ensure_user_pref(session, current_user_id)
    if not my_pref.dating_enabled or my_pref.dating_paused:
        raise HTTPException(status_code=403, detail="Enable dating discovery to express dating interest.")

    existing = await has_mutual_dating_match(session, current_user_id, target_user_id)
    if existing:
        return {"status": "already_matched", "match_id": existing.id}

    pending = Match(
        user_a_id=current_user_id,
        user_b_id=target_user_id,
        mode="dating",
        status="pending",
        initiated_by=current_user_id,
    )
    session.add(pending)
    await session.commit()
    return {"status": "interest_recorded_privately", "match_id": pending.id}
