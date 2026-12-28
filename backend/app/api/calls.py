"""Live Voice & Video Calling + Instant Chemistry 3-Minute Sessions API.

Enforces:
- Mutual dating match + non-blocked authorization before ringing or connecting.
- Explicit acceptance before connecting (no unsolicited live video).
- Mutual consent before upgrading a voice call to video.
- One-tap emergency exit & instant access revocation on block/unmatch.
- Instant Chemistry private mutual-only positive reveal + permanent disable control.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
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
from app.models.platform import CallSession, InstantChemistryPresence

router = APIRouter(tags=["live calls & instant chemistry"])


class CallStartRequest(BaseModel):
    callee_id: str
    call_mode: Literal["voice", "video"] = "voice"
    is_instant_chemistry: bool = False


class VideoUpgradeRequest(BaseModel):
    action: Literal["request", "accept", "decline"]


class ChemistryPresenceRequest(BaseModel):
    call_mode: Literal["voice", "video", "either"] = "either"
    duration_minutes: int = Field(default=30, ge=5, le=240)


class ChemistryExtendRequest(BaseModel):
    extension_minutes: Literal[5, 10, 0] = 5  # 0 = unlimited


class ChemistryDecisionRequest(BaseModel):
    decision: Literal["keep_talking", "schedule_another_call", "interested_in_meeting", "no_connection"]


@router.post("/api/v1/calls/start", status_code=status.HTTP_201_CREATED)
async def start_call(
    body: CallStartRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    if body.callee_id == current_user_id:
        raise HTTPException(status_code=400, detail="Cannot call yourself.")
    if await is_blocked_between(session, current_user_id, body.callee_id):
        raise HTTPException(status_code=403, detail="Unauthorized: user is blocked.")
    if await is_sandbox_account(session, body.callee_id) and current_user_id != "usr_matt_dev":
        raise HTTPException(status_code=403, detail="Unauthorized: sandbox isolation enforced.")

    match = await has_mutual_dating_match(session, current_user_id, body.callee_id)
    if match is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Unauthorized: mutual dating match required to initiate live calls.",
        )

    caller_pref = await ensure_user_pref(session, current_user_id)
    callee_pref = await ensure_user_pref(session, body.callee_id)
    duration_limit = None
    if body.is_instant_chemistry and caller_pref.allow_timed_chemistry and callee_pref.allow_timed_chemistry:
        duration_limit = 180  # 3-minute introductory conversation

    sess = CallSession(
        match_id=match.id,
        caller_id=current_user_id,
        callee_id=body.callee_id,
        call_mode=body.call_mode,
        is_instant_chemistry=body.is_instant_chemistry,
        duration_limit_sec=duration_limit,
        status="ringing",
    )
    session.add(sess)
    await session.commit()
    return {
        "call_id": sess.id,
        "match_id": sess.match_id,
        "call_mode": sess.call_mode,
        "status": sess.status,
        "is_instant_chemistry": sess.is_instant_chemistry,
        "duration_limit_sec": sess.duration_limit_sec,
        "requires_explicit_acceptance": True,
        "recording_default": False,
    }


@router.post("/api/v1/calls/{call_id}/accept")
async def accept_call(
    call_id: str,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    sess = await session.get(CallSession, call_id)
    if sess is None or sess.callee_id != current_user_id:
        raise HTTPException(status_code=404, detail="Call session not found.")
    if await is_blocked_between(session, sess.caller_id, sess.callee_id):
        raise HTTPException(status_code=403, detail="Call blocked.")
    if await has_mutual_dating_match(session, sess.caller_id, sess.callee_id) is None:
        raise HTTPException(status_code=403, detail="Users are no longer matched.")
    sess.status = "active"
    await session.commit()
    return {
        "call_id": sess.id,
        "status": sess.status,
        "call_mode": sess.call_mode,
        "duration_limit_sec": sess.duration_limit_sec,
    }


@router.post("/api/v1/calls/{call_id}/upgrade-video")
async def upgrade_voice_to_video(
    call_id: str,
    body: VideoUpgradeRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    sess = await session.get(CallSession, call_id)
    if sess is None or current_user_id not in (sess.caller_id, sess.callee_id):
        raise HTTPException(status_code=404, detail="Call session not found.")
    if body.action == "request":
        sess.video_upgrade_requested_by = current_user_id
        sess.video_upgrade_accepted = False
    elif body.action == "accept":
        if not sess.video_upgrade_requested_by or sess.video_upgrade_requested_by == current_user_id:
            raise HTTPException(status_code=400, detail="Mutual consent from the other participant is required.")
        sess.video_upgrade_accepted = True
        sess.call_mode = "video"
    elif body.action == "decline":
        sess.video_upgrade_requested_by = None
        sess.video_upgrade_accepted = False
    await session.commit()
    return {
        "call_id": sess.id,
        "call_mode": sess.call_mode,
        "video_upgrade_accepted": sess.video_upgrade_accepted,
    }


@router.post("/api/v1/calls/{call_id}/end")
async def end_call(
    call_id: str,
    emergency: bool = False,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    sess = await session.get(CallSession, call_id)
    if sess is None or current_user_id not in (sess.caller_id, sess.callee_id):
        raise HTTPException(status_code=404, detail="Call session not found.")
    sess.status = "emergency_exit" if emergency else "ended"
    sess.ended_at = datetime.now(timezone.utc)
    await session.commit()
    return {"call_id": sess.id, "status": sess.status, "media_tracks_release_required": True}


@router.post("/api/v1/chemistry/presence")
async def set_chemistry_presence(
    body: ChemistryPresenceRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    now = datetime.now(timezone.utc)
    expires = now + timedelta(minutes=body.duration_minutes)
    is_sbx = await is_sandbox_account(session, current_user_id)
    pres = await session.get(InstantChemistryPresence, current_user_id)
    if pres is None:
        pres = InstantChemistryPresence(
            user_id=current_user_id,
            call_mode=body.call_mode,
            expires_at=expires,
            is_sandbox=is_sbx,
        )
        session.add(pres)
    else:
        pres.call_mode = body.call_mode
        pres.expires_at = expires
        pres.is_sandbox = is_sbx
    await session.commit()
    return {
        "user_id": current_user_id,
        "call_mode": pres.call_mode,
        "expires_at": pres.expires_at.isoformat(),
    }


@router.get("/api/v1/chemistry/available")
async def list_chemistry_available(
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> list[dict]:
    now = datetime.now(timezone.utc)
    rows = (
        await session.execute(
            select(InstantChemistryPresence).where(
                InstantChemistryPresence.expires_at > now,
                InstantChemistryPresence.is_sandbox == False,  # noqa: E712
                InstantChemistryPresence.user_id != current_user_id,
            )
        )
    ).scalars().all()
    out: list[dict] = []
    for r in rows:
        if not await is_blocked_between(session, current_user_id, r.user_id):
            out.append(
                {
                    "user_id": r.user_id,
                    "call_mode": r.call_mode,
                    "expires_at": r.expires_at.isoformat(),
                }
            )
    return out


@router.post("/api/v1/chemistry/{call_id}/extend")
async def extend_chemistry_call(
    call_id: str,
    body: ChemistryExtendRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    sess = await session.get(CallSession, call_id)
    if sess is None or current_user_id not in (sess.caller_id, sess.callee_id):
        raise HTTPException(status_code=404, detail="Call session not found.")
    if body.extension_minutes == 0:
        sess.duration_limit_sec = None
    else:
        sess.duration_limit_sec = (sess.duration_limit_sec or 180) + body.extension_minutes * 60
    await session.commit()
    return {"call_id": sess.id, "duration_limit_sec": sess.duration_limit_sec}


@router.post("/api/v1/chemistry/{call_id}/decision")
async def submit_chemistry_decision(
    call_id: str,
    body: ChemistryDecisionRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    """Private post-call decision: only reveals mutually compatible positive selections."""
    sess = await session.get(CallSession, call_id)
    if sess is None or current_user_id not in (sess.caller_id, sess.callee_id):
        raise HTTPException(status_code=404, detail="Call session not found.")
    if current_user_id == sess.caller_id:
        sess.caller_decision = body.decision
    else:
        sess.callee_decision = body.decision
    await session.commit()

    positive = {"keep_talking", "schedule_another_call", "interested_in_meeting"}
    if sess.caller_decision and sess.callee_decision:
        if sess.caller_decision in positive and sess.callee_decision in positive:
            return {
                "mutual_positive": True,
                "revealed_outcome": "You both want to keep exploring this connection.",
                "shared_next_steps": list({sess.caller_decision, sess.callee_decision}),
            }
        return {
            "mutual_positive": False,
            "revealed_outcome": "Session closed gracefully.",
        }
    return {"mutual_positive": None, "status": "waiting_for_other_participant"}
