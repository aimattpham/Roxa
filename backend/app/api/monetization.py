"""Monetization, Server-Side Subscription Entitlements, Feature Flags & Privacy-Conscious Analytics."""
from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.api.safety import ensure_user_pref, is_blocked_between, is_sandbox_account
from app.core.security import require_current_user_id
from app.models.entities import Match
from app.models.platform import AnalyticsEvent, SavedProfile
from app.services.feature_flags import (
    DEFAULT_FEATURE_FLAGS,
    check_entitlement,
    get_tier_spec,
    list_tiers_payload,
)

router = APIRouter(tags=["monetization, flags & analytics"])


def _get_flags(request: Request) -> dict[str, Any]:
    if not hasattr(request.app.state, "feature_flags"):
        request.app.state.feature_flags = dict(DEFAULT_FEATURE_FLAGS)
    return request.app.state.feature_flags


class SandboxUpgradeRequest(BaseModel):
    tier: Literal["free", "plus", "premium", "elite"]


class AnalyticsEventRequest(BaseModel):
    event_name: str = Field(min_length=2, max_length=80)
    properties: dict[str, Any] = Field(default_factory=dict)
    estimated_cost_usd: float = Field(default=0.0, ge=0.0)
    is_sandbox: bool = False


class FeatureFlagsPatch(BaseModel):
    updates: dict[str, Any]


@router.get("/api/v1/subscriptions/tiers")
async def get_subscription_tiers(
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    pref = await ensure_user_pref(session, current_user_id)
    return {
        "current_tier": pref.subscription_tier,
        "entitlements": get_tier_spec(pref.subscription_tier).__dict__,
        "tiers": list_tiers_payload(),
        "billing_mode": "sandbox_development",
    }


@router.post("/api/v1/subscriptions/sandbox-upgrade")
async def sandbox_upgrade_tier(
    body: SandboxUpgradeRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    pref = await ensure_user_pref(session, current_user_id)
    pref.subscription_tier = body.tier
    await session.commit()
    return {
        "user_id": current_user_id,
        "subscription_tier": pref.subscription_tier,
        "entitlements": get_tier_spec(pref.subscription_tier).__dict__,
        "billing_mode": "sandbox_development",
    }


@router.post("/api/v1/profiles/save/{target_user_id}", status_code=status.HTTP_201_CREATED)
async def save_profile_privately(
    target_user_id: str,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    """Server-side subscription gate: private saved profiles require Roxa Plus or higher."""
    pref = await ensure_user_pref(session, current_user_id)
    if not check_entitlement(pref.subscription_tier, "can_save_profiles"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Roxa Plus ($14.99/mo) or higher is required to save profiles privately.",
        )
    if await is_blocked_between(session, current_user_id, target_user_id):
        raise HTTPException(status_code=403, detail="Cannot save a blocked user.")

    existing = (
        await session.execute(
            select(SavedProfile).where(
                SavedProfile.user_id == current_user_id,
                SavedProfile.target_user_id == target_user_id,
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        session.add(SavedProfile(user_id=current_user_id, target_user_id=target_user_id))
        await session.commit()
    return {"status": "saved_privately", "target_user_id": target_user_id}


@router.get("/api/v1/likes/incoming")
async def get_incoming_likes(
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    """Server-side subscription gate: seeing incoming romantic likes requires Roxa Premium."""
    pref = await ensure_user_pref(session, current_user_id)
    if not check_entitlement(pref.subscription_tier, "can_see_incoming_likes"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Roxa Premium ($24.99/mo) or higher is required to view incoming romantic likes.",
        )
    rows = (
        await session.execute(
            select(Match).where(
                Match.user_b_id == current_user_id,
                Match.status == "pending",
            )
        )
    ).scalars().all()
    return {
        "incoming_likes": [
            {"match_id": r.id, "from_user_id": r.user_a_id, "created_at": r.created_at.isoformat()}
            for r in rows
            if not r.user_a_id.startswith("sbx_")
        ]
    }


@router.get("/api/v1/flags")
async def get_feature_flags(request: Request) -> dict:
    return {"flags": _get_flags(request)}


@router.patch("/api/v1/flags")
async def update_feature_flags(body: FeatureFlagsPatch, request: Request) -> dict:
    flags = _get_flags(request)
    # Fail closed in production for AI dating sandbox
    if request.app.state.settings.environment.lower() == "production":
        if body.updates.get("ai_dating_sandbox_enabled"):
            raise HTTPException(
                status_code=403,
                detail="AI Dating Sandbox cannot be enabled in production.",
            )
    for k, v in body.updates.items():
        if k in flags:
            flags[k] = v
    return {"flags": flags}


@router.post("/api/v1/analytics/event", status_code=status.HTTP_201_CREATED)
async def record_analytics_event(
    body: AnalyticsEventRequest,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    is_sbx = body.is_sandbox or await is_sandbox_account(session, current_user_id)
    evt = AnalyticsEvent(
        user_id=current_user_id,
        event_name=body.event_name,
        is_sandbox=is_sbx,
        properties_json=body.properties,
        estimated_cost_usd=body.estimated_cost_usd,
    )
    session.add(evt)
    await session.commit()
    return {"event_id": evt.id, "is_sandbox": evt.is_sandbox}


@router.get("/api/v1/analytics/summary")
async def get_analytics_summary(
    include_sandbox: bool = False,
    session: AsyncSession = Depends(get_db),
) -> dict:
    """Strictly separates production analytics from sandbox analytics."""
    stmt = (
        select(
            AnalyticsEvent.event_name,
            func.count(AnalyticsEvent.id),
            func.sum(AnalyticsEvent.estimated_cost_usd),
        )
        .where(AnalyticsEvent.is_sandbox == include_sandbox)
        .group_by(AnalyticsEvent.event_name)
    )
    rows = (await session.execute(stmt)).all()
    events = {
        name: {"count": int(cnt), "estimated_cost_usd": round(float(cost or 0.0), 6)}
        for name, cnt, cost in rows
    }
    total_cost = round(sum(v["estimated_cost_usd"] for v in events.values()), 6)
    return {
        "scope": "sandbox" if include_sandbox else "production",
        "total_estimated_cost_usd": total_cost,
        "events": events,
    }
