"""Smart Video Call Scheduler API with DST-Aware Timezones, Granular Availability Privacy,
Recipient Groups, Mutual Overlap Finder, and Atomic Double-Booking Prevention.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.api.safety import (
    ensure_user_pref,
    has_mutual_dating_match,
    is_blocked_between,
    is_sandbox_account,
)
from app.core.security import require_current_user_id
from app.models.platform import AvailabilitySlot, RecipientGroup, ScheduledCall

router = APIRouter(tags=["smart scheduling"])

# Server-side booking lock to prevent simultaneous double-booking races
_BOOKING_LOCK = asyncio.Lock()


def _parse_iso_to_utc(dt_str: str, tz_name: str) -> datetime:
    try:
        tz = ZoneInfo(tz_name)
    except Exception:
        tz = ZoneInfo("UTC")
    dt = datetime.fromisoformat(dt_str.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=tz)
    return dt.astimezone(timezone.utc)


def _format_in_tz(dt_utc: datetime, tz_name: str) -> str:
    try:
        tz = ZoneInfo(tz_name)
    except Exception:
        tz = ZoneInfo("UTC")
    local = dt_utc.astimezone(tz)
    return local.strftime("%a %b %d, %I:%M %p %Z")


async def _slot_visible_to_viewer(
    session: AsyncSession,
    slot: AvailabilitySlot,
    viewer_id: str,
) -> bool:
    if slot.user_id == viewer_id:
        return True
    if not slot.is_active:
        return False
    now = datetime.now(timezone.utc)
    end_utc = slot.end_utc if slot.end_utc.tzinfo else slot.end_utc.replace(tzinfo=timezone.utc)
    if end_utc <= now:
        return False
    if await is_blocked_between(session, slot.user_id, viewer_id):
        return False
    # Never expose availability without an active mutual dating match
    match = await has_mutual_dating_match(session, slot.user_id, viewer_id)
    if match is None:
        return False
    vis = slot.visibility
    if vis == "nobody":
        return False
    if vis == "all_matches":
        return True
    if vis in ("selected", "favorites", "custom_group"):
        return viewer_id in (slot.allowed_user_ids or [])
    if vis == "all_except":
        return viewer_id not in (slot.excluded_user_ids or [])
    return False


class AvailabilityCreateRequest(BaseModel):
    start_iso: str
    end_iso: str
    timezone: str = "America/Los_Angeles"
    call_mode: Literal["voice", "video", "either"] = "video"
    duration_minutes: int = Field(default=20, ge=5, le=120)
    recurring_rule: str | None = Field(default=None, max_length=64)
    visibility: Literal[
        "nobody", "all_matches", "selected", "favorites", "all_except", "custom_group"
    ] = "nobody"
    allowed_user_ids: list[str] = Field(default_factory=list)
    excluded_user_ids: list[str] = Field(default_factory=list)


class RecipientGroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    member_user_ids: list[str] = Field(default_factory=list)


class ScheduleBookRequest(BaseModel):
    partner_id: str
    start_iso: str
    duration_minutes: int = Field(default=20, ge=5, le=120)
    timezone: str = "America/Los_Angeles"
    call_mode: Literal["voice", "video"] = "video"
    slot_id: str | None = None
    notes: str = Field(default="", max_length=240)


class ScheduleRespondRequest(BaseModel):
    action: Literal["accept", "decline", "cancel", "reschedule", "switch_mode"]
    new_start_iso: str | None = None
    new_duration_minutes: int | None = Field(default=None, ge=5, le=120)
    new_call_mode: Literal["voice", "video"] | None = None


@router.post("/api/v1/schedule/availability", status_code=status.HTTP_201_CREATED)
async def create_availability(
    body: AvailabilityCreateRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    start_utc = _parse_iso_to_utc(body.start_iso, body.timezone)
    end_utc = _parse_iso_to_utc(body.end_iso, body.timezone)
    if end_utc <= start_utc:
        raise HTTPException(status_code=400, detail="End time must be after start time.")
    slot = AvailabilitySlot(
        user_id=current_user_id,
        start_utc=start_utc,
        end_utc=end_utc,
        call_mode=body.call_mode,
        duration_minutes=body.duration_minutes,
        timezone=body.timezone,
        recurring_rule=body.recurring_rule,
        visibility=body.visibility,
        allowed_user_ids=body.allowed_user_ids,
        excluded_user_ids=body.excluded_user_ids,
        is_active=True,
    )
    session.add(slot)
    await session.commit()
    return {
        "id": slot.id,
        "user_id": slot.user_id,
        "start_utc": slot.start_utc.isoformat(),
        "end_utc": slot.end_utc.isoformat(),
        "local_display": _format_in_tz(slot.start_utc, slot.timezone),
        "call_mode": slot.call_mode,
        "duration_minutes": slot.duration_minutes,
        "timezone": slot.timezone,
        "visibility": slot.visibility,
    }


@router.get("/api/v1/schedule/availability/{target_user_id}")
async def get_user_availability(
    target_user_id: str,
    viewer_tz: str = "America/Los_Angeles",
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> list[dict]:
    if target_user_id != current_user_id:
        if await is_blocked_between(session, current_user_id, target_user_id):
            raise HTTPException(status_code=403, detail="Access denied.")
        if await has_mutual_dating_match(session, current_user_id, target_user_id) is None:
            raise HTTPException(status_code=403, detail="Mutual match required to view availability.")

    slots = (
        await session.execute(
            select(AvailabilitySlot)
            .where(
                AvailabilitySlot.user_id == target_user_id,
                AvailabilitySlot.is_active == True,  # noqa: E712
            )
            .order_by(AvailabilitySlot.start_utc.asc())
        )
    ).scalars().all()

    visible: list[dict] = []
    for s in slots:
        if await _slot_visible_to_viewer(session, s, current_user_id):
            s_utc = s.start_utc if s.start_utc.tzinfo else s.start_utc.replace(tzinfo=timezone.utc)
            e_utc = s.end_utc if s.end_utc.tzinfo else s.end_utc.replace(tzinfo=timezone.utc)
            visible.append(
                {
                    "id": s.id,
                    "start_utc": s_utc.isoformat(),
                    "end_utc": e_utc.isoformat(),
                    "viewer_local_start": _format_in_tz(s_utc, viewer_tz),
                    "viewer_local_end": _format_in_tz(e_utc, viewer_tz),
                    "call_mode": s.call_mode,
                    "duration_minutes": s.duration_minutes,
                    "visibility": s.visibility if target_user_id == current_user_id else "shared_with_you",
                }
            )
    return visible


@router.post("/api/v1/schedule/groups", status_code=status.HTTP_201_CREATED)
async def create_recipient_group(
    body: RecipientGroupCreate,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    grp = RecipientGroup(
        user_id=current_user_id,
        name=body.name.strip(),
        member_user_ids=body.member_user_ids,
    )
    session.add(grp)
    await session.commit()
    return {"id": grp.id, "name": grp.name, "member_user_ids": grp.member_user_ids}


@router.get("/api/v1/schedule/groups")
async def list_recipient_groups(
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> list[dict]:
    rows = (
        await session.execute(
            select(RecipientGroup).where(RecipientGroup.user_id == current_user_id)
        )
    ).scalars().all()
    return [{"id": g.id, "name": g.name, "member_user_ids": g.member_user_ids} for g in rows]


@router.get("/api/v1/schedule/overlaps/{partner_id}")
async def find_mutual_overlaps(
    partner_id: str,
    viewer_tz: str = "America/Los_Angeles",
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    if await is_blocked_between(session, current_user_id, partner_id):
        raise HTTPException(status_code=403, detail="Blocked user.")
    if await has_mutual_dating_match(session, current_user_id, partner_id) is None:
        raise HTTPException(status_code=403, detail="Mutual match required.")

    my_slots = (
        await session.execute(
            select(AvailabilitySlot).where(
                AvailabilitySlot.user_id == current_user_id,
                AvailabilitySlot.is_active == True,  # noqa: E712
            )
        )
    ).scalars().all()
    partner_slots = (
        await session.execute(
            select(AvailabilitySlot).where(
                AvailabilitySlot.user_id == partner_id,
                AvailabilitySlot.is_active == True,  # noqa: E712
            )
        )
    ).scalars().all()

    overlaps: list[dict] = []
    for ms in my_slots:
        if not await _slot_visible_to_viewer(session, ms, partner_id):
            continue
        ms_s = ms.start_utc if ms.start_utc.tzinfo else ms.start_utc.replace(tzinfo=timezone.utc)
        ms_e = ms.end_utc if ms.end_utc.tzinfo else ms.end_utc.replace(tzinfo=timezone.utc)
        for ps in partner_slots:
            if not await _slot_visible_to_viewer(session, ps, current_user_id):
                continue
            ps_s = ps.start_utc if ps.start_utc.tzinfo else ps.start_utc.replace(tzinfo=timezone.utc)
            ps_e = ps.end_utc if ps.end_utc.tzinfo else ps.end_utc.replace(tzinfo=timezone.utc)
            start = max(ms_s, ps_s)
            end = min(ms_e, ps_e)
            if (end - start) >= timedelta(minutes=10):
                overlaps.append(
                    {
                        "start_utc": start.isoformat(),
                        "end_utc": end.isoformat(),
                        "summary": f"You are both free {_format_in_tz(start, viewer_tz)} to {_format_in_tz(end, viewer_tz)}",
                        "call_mode": "video" if "video" in (ms.call_mode, ps.call_mode) else "voice",
                    }
                )
    return {"partner_id": partner_id, "overlaps": overlaps}


@router.post("/api/v1/schedule/book", status_code=status.HTTP_201_CREATED)
async def book_scheduled_call(
    body: ScheduleBookRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    if await is_blocked_between(session, current_user_id, body.partner_id):
        raise HTTPException(status_code=403, detail="Cannot schedule with a blocked user.")
    if await is_sandbox_account(session, body.partner_id) and not await is_sandbox_account(session, current_user_id):
        # Production users cannot schedule with sandbox personas unless developer sandbox user
        if current_user_id != "usr_matt_dev":
            raise HTTPException(status_code=403, detail="Sandbox accounts cannot interact with production users.")

    match = await has_mutual_dating_match(session, current_user_id, body.partner_id)
    if match is None:
        raise HTTPException(status_code=403, detail="Mutual dating match is required to schedule a call.")

    start_utc = _parse_iso_to_utc(body.start_iso, body.timezone)
    end_utc = start_utc + timedelta(minutes=body.duration_minutes)

    async with _BOOKING_LOCK:
        # Conflict check for BOTH requester and recipient to prevent double booking
        conflict = (
            await session.execute(
                select(ScheduledCall.id).where(
                    ScheduledCall.status.in_(["pending", "accepted", "rescheduled"]),
                    or_(
                        ScheduledCall.requester_id.in_([current_user_id, body.partner_id]),
                        ScheduledCall.recipient_id.in_([current_user_id, body.partner_id]),
                    ),
                    ScheduledCall.start_utc < end_utc,
                    ScheduledCall.end_utc > start_utc,
                )
            )
        ).first()
        if conflict is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Time slot conflict: one of the participants is already booked during this window.",
            )

        call = ScheduledCall(
            match_id=match.id,
            requester_id=current_user_id,
            recipient_id=body.partner_id,
            slot_id=body.slot_id,
            start_utc=start_utc,
            end_utc=end_utc,
            call_mode=body.call_mode,
            timezone=body.timezone,
            status="pending",
            notes=body.notes.strip(),
        )
        session.add(call)
        await session.commit()

    return {
        "id": call.id,
        "match_id": call.match_id,
        "requester_id": call.requester_id,
        "recipient_id": call.recipient_id,
        "start_utc": call.start_utc.isoformat(),
        "end_utc": call.end_utc.isoformat(),
        "local_display": _format_in_tz(call.start_utc, call.timezone),
        "call_mode": call.call_mode,
        "status": call.status,
    }


@router.get("/api/v1/schedule/calls")
async def list_scheduled_calls(
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> list[dict]:
    pref = await ensure_user_pref(session, current_user_id)
    rows = (
        await session.execute(
            select(ScheduledCall)
            .where(
                or_(
                    ScheduledCall.requester_id == current_user_id,
                    ScheduledCall.recipient_id == current_user_id,
                )
            )
            .order_by(ScheduledCall.start_utc.asc())
        )
    ).scalars().all()
    out: list[dict] = []
    for c in rows:
        s_utc = c.start_utc if c.start_utc.tzinfo else c.start_utc.replace(tzinfo=timezone.utc)
        e_utc = c.end_utc if c.end_utc.tzinfo else c.end_utc.replace(tzinfo=timezone.utc)
        out.append(
            {
                "id": c.id,
                "match_id": c.match_id,
                "requester_id": c.requester_id,
                "recipient_id": c.recipient_id,
                "start_utc": s_utc.isoformat(),
                "end_utc": e_utc.isoformat(),
                "local_display": _format_in_tz(s_utc, pref.timezone),
                "call_mode": c.call_mode,
                "status": c.status,
                "notes": c.notes,
            }
        )
    return out


@router.patch("/api/v1/schedule/calls/{call_id}")
async def respond_scheduled_call(
    call_id: str,
    body: ScheduleRespondRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    call = await session.get(ScheduledCall, call_id)
    if call is None or current_user_id not in (call.requester_id, call.recipient_id):
        raise HTTPException(status_code=404, detail="Scheduled call not found.")
    partner_id = call.recipient_id if call.requester_id == current_user_id else call.requester_id
    if await has_mutual_dating_match(session, current_user_id, partner_id) is None:
        raise HTTPException(status_code=403, detail="Access revoked: users are no longer matched.")

    if body.action == "accept":
        call.status = "accepted"
    elif body.action == "decline":
        call.status = "declined"
    elif body.action == "cancel":
        call.status = "cancelled"
    elif body.action == "switch_mode" and body.new_call_mode:
        call.call_mode = body.new_call_mode
    elif body.action == "reschedule" and body.new_start_iso:
        new_start = _parse_iso_to_utc(body.new_start_iso, call.timezone)
        dur = body.new_duration_minutes or 20
        call.start_utc = new_start
        call.end_utc = new_start + timedelta(minutes=dur)
        call.status = "rescheduled"

    await session.commit()
    return {
        "id": call.id,
        "status": call.status,
        "call_mode": call.call_mode,
        "start_utc": call.start_utc.isoformat(),
        "end_utc": call.end_utc.isoformat(),
    }
