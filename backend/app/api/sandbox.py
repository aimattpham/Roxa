"""Private Developer-Only AI Dating Sandbox API.

STRICT PRODUCTION SEPARATION:
- Fails closed whenever `ENVIRONMENT == "production"`.
- Requires developer sandbox switch `ai_dating_sandbox_enabled = True` (or explicit dev toggle in non-prod).
- Separate controls for Simulated Voice Calls vs Simulated Video Calls.
- Seeds Matt Pham's editable personal test profile + 20 fictional adult Latina personas (25-35).
- Provides Reset, Clear History, Regenerate, Simulated Voice/Video Turn, and Private 0-100 Coaching Rubric.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.core.security import hash_password
from app.models.entities import Profile, User
from app.models.platform import (
    DEFAULT_COMPATIBILITY_WEIGHTS,
    SandboxConversation,
    UserPreference,
)
from app.services.compatibility_engine import compute_preference_alignment
from app.services.feature_flags import DEFAULT_FEATURE_FLAGS
from app.services.sandbox_personas import (
    MATT_DEV_USER_ID,
    MATT_PERSONAL_PROFILE,
    SANDBOX_LATINA_PERSONAS,
    SANDBOX_PERSONA_MAP,
    evaluate_private_coaching_rubric,
    generate_sandbox_persona_reply,
    get_avatar_provider_status,
)

router = APIRouter(tags=["private ai dating sandbox"])


def _require_non_production_sandbox(request: Request) -> dict[str, Any]:
    """Fail closed in production."""
    if request.app.state.settings.environment.lower() == "production":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="AI Dating Sandbox is strictly disabled in production (fail-closed).",
        )
    if not hasattr(request.app.state, "feature_flags"):
        request.app.state.feature_flags = dict(DEFAULT_FEATURE_FLAGS)
    return request.app.state.feature_flags


async def _ensure_sandbox_records(session: AsyncSession) -> None:
    """Idempotently ensure Matt Pham's dev profile and all 20 synthetic Latina personas exist with is_sandbox_account=True."""
    matt_user = await session.get(User, MATT_DEV_USER_ID)
    if matt_user is None:
        session.add(
            User(
                id=MATT_DEV_USER_ID,
                email=MATT_PERSONAL_PROFILE["email"],
                handle=MATT_PERSONAL_PROFILE["handle"],
                password_hash=hash_password("roxa-dev-sandbox"),
            )
        )
        session.add(
            Profile(
                user_id=MATT_DEV_USER_ID,
                display_name=MATT_PERSONAL_PROFILE["display_name"],
                age=MATT_PERSONAL_PROFILE["age"],
                pronouns=MATT_PERSONAL_PROFILE["pronouns"],
                city=MATT_PERSONAL_PROFILE["city"],
                neighborhood=MATT_PERSONAL_PROFILE["neighborhood"],
                bio=MATT_PERSONAL_PROFILE["bio"],
                vibe_tags=list(MATT_PERSONAL_PROFILE["vibe_tags"]),
                looking_for=MATT_PERSONAL_PROFILE["looking_for"],
            )
        )
        session.add(
            UserPreference(
                user_id=MATT_DEV_USER_ID,
                is_sandbox_account=False,  # Developer viewer account
                dealbreakers_json=dict(MATT_PERSONAL_PROFILE["dealbreakers"]),
                compatibility_answers_json=dict(MATT_PERSONAL_PROFILE["compatibility_answers"]),
                compatibility_weights_json=dict(DEFAULT_COMPATIBILITY_WEIGHTS),
            )
        )

    for p in SANDBOX_LATINA_PERSONAS:
        u = await session.get(User, p["id"])
        if u is None:
            session.add(
                User(
                    id=p["id"],
                    email=f"{p['id']}@sandbox.roxa.local",
                    handle=f"@{p['id']}",
                    password_hash=hash_password("synthetic-sandbox-only"),
                )
            )
            session.add(
                Profile(
                    user_id=p["id"],
                    display_name=p["name"],
                    age=p["age"],
                    pronouns="she/her",
                    city=p["city"],
                    neighborhood=p["city"],
                    bio=p["bio"],
                    vibe_tags=list(p["interests"]),
                    looking_for=p["relationship_intention"],
                )
            )
            session.add(
                UserPreference(
                    user_id=p["id"],
                    is_sandbox_account=True,  # STRICT PRODUCTION EXCLUSION FLAG
                    dating_enabled=True,
                    social_enabled=False,
                    compatibility_answers_json=dict(p["answers"]),
                )
            )
    await session.commit()


class SandboxToggleRequest(BaseModel):
    ai_dating_sandbox_enabled: bool | None = None
    sandbox_sim_voice_enabled: bool | None = None
    sandbox_sim_video_enabled: bool | None = None


class SandboxTurnRequest(BaseModel):
    persona_id: str
    utterance: str = Field(min_length=1, max_length=2000)
    mode: Literal["voice_message", "video_message", "live_voice_call", "live_video_call"] = "live_voice_call"
    interrupted_partner: bool = False


class MattProfilePatch(BaseModel):
    display_name: str | None = None
    age: int | None = None
    city: str | None = None
    bio: str | None = None
    looking_for: str | None = None
    vibe_tags: list[str] | None = None


@router.get("/api/v1/sandbox/status")
async def get_sandbox_status(
    request: Request,
    session: AsyncSession = Depends(get_db),
) -> dict:
    flags = _require_non_production_sandbox(request)
    await _ensure_sandbox_records(session)
    prof = await session.get(Profile, MATT_DEV_USER_ID)
    return {
        "ai_dating_sandbox_enabled": bool(flags.get("ai_dating_sandbox_enabled", False)),
        "sandbox_sim_voice_enabled": bool(flags.get("sandbox_sim_voice_enabled", True)),
        "sandbox_sim_video_enabled": bool(flags.get("sandbox_sim_video_enabled", True)),
        "production_isolation": "strict_fail_closed",
        "persona_count": len(SANDBOX_LATINA_PERSONAS),
        "avatar_status": get_avatar_provider_status().__dict__,
        "developer_profile": {
            "user_id": MATT_DEV_USER_ID,
            "display_name": prof.display_name if prof else MATT_PERSONAL_PROFILE["display_name"],
            "age": prof.age if prof else MATT_PERSONAL_PROFILE["age"],
            "height": MATT_PERSONAL_PROFILE["height"],
            "background": MATT_PERSONAL_PROFILE["background"],
            "city": prof.city if prof else MATT_PERSONAL_PROFILE["city"],
            "bio": prof.bio if prof else MATT_PERSONAL_PROFILE["bio"],
            "looking_for": prof.looking_for if prof else MATT_PERSONAL_PROFILE["looking_for"],
            "vibe_tags": prof.vibe_tags if prof else MATT_PERSONAL_PROFILE["vibe_tags"],
        },
    }


@router.post("/api/v1/sandbox/toggle")
async def toggle_sandbox(body: SandboxToggleRequest, request: Request) -> dict:
    flags = _require_non_production_sandbox(request)
    if body.ai_dating_sandbox_enabled is not None:
        flags["ai_dating_sandbox_enabled"] = body.ai_dating_sandbox_enabled
    if body.sandbox_sim_voice_enabled is not None:
        flags["sandbox_sim_voice_enabled"] = body.sandbox_sim_voice_enabled
    if body.sandbox_sim_video_enabled is not None:
        flags["sandbox_sim_video_enabled"] = body.sandbox_sim_video_enabled
    return {
        "ai_dating_sandbox_enabled": flags["ai_dating_sandbox_enabled"],
        "sandbox_sim_voice_enabled": flags["sandbox_sim_voice_enabled"],
        "sandbox_sim_video_enabled": flags["sandbox_sim_video_enabled"],
    }


@router.patch("/api/v1/sandbox/developer-profile")
async def update_developer_profile(
    body: MattProfilePatch,
    request: Request,
    session: AsyncSession = Depends(get_db),
) -> dict:
    _require_non_production_sandbox(request)
    await _ensure_sandbox_records(session)
    prof = await session.get(Profile, MATT_DEV_USER_ID)
    if prof is None:
        raise HTTPException(status_code=404, detail="Developer profile not found.")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(prof, k, v)
    await session.commit()
    return {"status": "updated", "display_name": prof.display_name, "city": prof.city, "bio": prof.bio}


@router.get("/api/v1/sandbox/personas")
async def list_sandbox_personas(
    request: Request,
    session: AsyncSession = Depends(get_db),
) -> list[dict]:
    flags = _require_non_production_sandbox(request)
    if not flags.get("ai_dating_sandbox_enabled", False):
        raise HTTPException(
            status_code=403,
            detail="Turn AI Dating Sandbox ON to access synthetic test personas.",
        )
    await _ensure_sandbox_records(session)
    matt_pref = await session.get(UserPreference, MATT_DEV_USER_ID)
    matt_answers = (matt_pref.compatibility_answers_json if matt_pref else None) or MATT_PERSONAL_PROFILE["compatibility_answers"]

    out: list[dict] = []
    for p in SANDBOX_LATINA_PERSONAS:
        alignment = compute_preference_alignment(
            matt_answers,
            p["answers"],
            user_a_tags=MATT_PERSONAL_PROFILE["vibe_tags"],
            user_b_tags=p["interests"],
        )
        out.append(
            {
                "id": p["id"],
                "name": p["name"],
                "age": p["age"],
                "heritage": p["heritage"],
                "city": p["city"],
                "occupation": p["occupation"],
                "voice_id": p["voice_id"],
                "bilingual": p["bilingual"],
                "compatibility_tier": p["compatibility_tier"],
                "accepts_match": p["accepts_match"],
                "initiates_first": p["initiates_first"],
                "pacing": p["pacing"],
                "humor_style": p["humor_style"],
                "social_energy": p["social_energy"],
                "relationship_intention": p["relationship_intention"],
                "bio": p["bio"],
                "boundaries": p["boundaries"],
                "interests": p["interests"],
                "availability_label": p["availability_label"],
                "intro_script": p["intro_script"],
                "is_synthetic_simulation": True,
                "preference_alignment": alignment,
            }
        )
    return out


@router.post("/api/v1/sandbox/simulate-turn")
async def simulate_sandbox_turn(
    body: SandboxTurnRequest,
    request: Request,
    session: AsyncSession = Depends(get_db),
) -> dict:
    flags = _require_non_production_sandbox(request)
    if not flags.get("ai_dating_sandbox_enabled", False):
        raise HTTPException(status_code=403, detail="AI Dating Sandbox is OFF.")
    if "voice" in body.mode and not flags.get("sandbox_sim_voice_enabled", True):
        raise HTTPException(status_code=403, detail="Simulated voice calls are disabled.")
    if "video" in body.mode and not flags.get("sandbox_sim_video_enabled", True):
        raise HTTPException(status_code=403, detail="Simulated video calls are disabled.")

    persona = SANDBOX_PERSONA_MAP.get(body.persona_id)
    if persona is None:
        raise HTTPException(status_code=404, detail="Sandbox persona not found.")

    await _ensure_sandbox_records(session)
    conv = (
        await session.execute(
            select(SandboxConversation).where(
                SandboxConversation.dev_user_id == MATT_DEV_USER_ID,
                SandboxConversation.persona_id == body.persona_id,
            )
        )
    ).scalar_one_or_none()
    if conv is None:
        conv = SandboxConversation(
            dev_user_id=MATT_DEV_USER_ID,
            persona_id=body.persona_id,
            transcript_json=[],
            memory_summary="",
        )
        session.add(conv)
        await session.flush()

    history = list(conv.transcript_json or [])
    now_iso = datetime.now(timezone.utc).isoformat()
    history.append(
        {
            "speaker": "user",
            "text": body.utterance.strip(),
            "mode": body.mode,
            "interrupted_partner": body.interrupted_partner,
            "ts": now_iso,
        }
    )

    reply_data = generate_sandbox_persona_reply(
        persona,
        body.utterance,
        history,
        tts_local_url=request.app.state.settings.tts_local_url,
    )
    history.append(
        {
            "speaker": "persona",
            "text": reply_data["reply_text"],
            "mode": body.mode,
            "ts": datetime.now(timezone.utc).isoformat(),
        }
    )
    conv.transcript_json = history
    conv.memory_summary = f"{len(history)} turns exchanged with {persona['name']}."
    await session.commit()

    return {
        **reply_data,
        "turn_count": len(history),
        "is_synthetic_simulation": True,
    }


@router.post("/api/v1/sandbox/coaching/{persona_id}")
async def get_private_coaching_feedback(
    persona_id: str,
    request: Request,
    session: AsyncSession = Depends(get_db),
) -> dict:
    flags = _require_non_production_sandbox(request)
    if not flags.get("ai_dating_sandbox_enabled", False):
        raise HTTPException(status_code=403, detail="AI Dating Sandbox is OFF.")
    conv = (
        await session.execute(
            select(SandboxConversation).where(
                SandboxConversation.dev_user_id == MATT_DEV_USER_ID,
                SandboxConversation.persona_id == persona_id,
            )
        )
    ).scalar_one_or_none()
    transcript = list(conv.transcript_json or []) if conv else []
    return {
        "persona_id": persona_id,
        "coaching": evaluate_private_coaching_rubric(transcript),
    }


@router.post("/api/v1/sandbox/reset")
async def reset_sandbox(
    request: Request,
    session: AsyncSession = Depends(get_db),
) -> dict:
    _require_non_production_sandbox(request)
    await session.execute(
        delete(SandboxConversation).where(SandboxConversation.dev_user_id == MATT_DEV_USER_ID)
    )
    await session.commit()
    await _ensure_sandbox_records(session)
    return {
        "status": "sandbox_reset_complete",
        "persona_count": len(SANDBOX_LATINA_PERSONAS),
        "history_cleared": True,
    }
