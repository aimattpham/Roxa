"""Long-Term Relationship Compatibility & Situational Questions API."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import fetch_profile_bundle, get_db
from app.api.safety import ensure_user_pref, is_blocked_between
from app.core.security import require_current_user_id
from app.models.platform import DEFAULT_COMPATIBILITY_WEIGHTS
from app.services.compatibility_engine import (
    CATEGORY_LABELS,
    SITUATIONAL_QUESTIONS,
    compute_preference_alignment,
    evaluate_mutual_eligibility,
)

router = APIRouter(tags=["compatibility engine"])


class CompatibilityAnswersUpdate(BaseModel):
    answers: dict[str, str] = Field(default_factory=dict)
    weights: dict[str, float] | None = None
    dealbreakers: dict | None = None


@router.get("/api/v1/compatibility/questions")
async def get_situational_questions() -> dict:
    return {
        "questions": SITUATIONAL_QUESTIONS,
        "default_weights": DEFAULT_COMPATIBILITY_WEIGHTS,
        "category_labels": CATEGORY_LABELS,
        "disclaimer": (
            "Weights are configurable product hypotheses, not scientifically validated "
            "probabilities of romantic success."
        ),
    }


@router.put("/api/v1/compatibility/answers")
async def update_compatibility_answers(
    body: CompatibilityAnswersUpdate,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    pref = await ensure_user_pref(session, current_user_id)
    merged = dict(pref.compatibility_answers_json or {})
    merged.update(body.answers)
    pref.compatibility_answers_json = merged
    if body.weights is not None:
        pref.compatibility_weights_json = body.weights
    if body.dealbreakers is not None:
        pref.dealbreakers_json = body.dealbreakers
    await session.commit()
    return {
        "user_id": current_user_id,
        "answered_count": len(merged),
        "weights": pref.compatibility_weights_json,
        "dealbreakers": pref.dealbreakers_json,
    }


@router.get("/api/v1/compatibility/evaluate/{target_user_id}")
async def evaluate_compatibility(
    target_user_id: str,
    current_user_id: str = Depends(require_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> dict:
    if await is_blocked_between(session, current_user_id, target_user_id):
        raise HTTPException(status_code=403, detail="User is blocked.")

    _, my_prof = await fetch_profile_bundle(session, current_user_id)
    _, target_prof = await fetch_profile_bundle(session, target_user_id)
    my_pref = await ensure_user_pref(session, current_user_id)
    target_pref = await ensure_user_pref(session, target_user_id)

    my_facts = {
        "age": my_prof.age,
        "relationship_intention": (my_pref.dealbreakers_json or {}).get("self_relationship_intention", "serious_long_term"),
        "monogamy": (my_pref.dealbreakers_json or {}).get("self_monogamy", "monogamous"),
        "smoking": (my_pref.dealbreakers_json or {}).get("self_smoking", "non_smoker"),
        "alcohol": (my_pref.dealbreakers_json or {}).get("self_alcohol", "social_or_none"),
        "wants_children": (my_pref.dealbreakers_json or {}).get("self_wants_children", "open"),
        "religion": (my_pref.dealbreakers_json or {}).get("self_religion", ""),
    }
    target_facts = {
        "age": target_prof.age,
        "relationship_intention": (target_pref.dealbreakers_json or {}).get("self_relationship_intention", "serious_long_term"),
        "monogamy": (target_pref.dealbreakers_json or {}).get("self_monogamy", "monogamous"),
        "smoking": (target_pref.dealbreakers_json or {}).get("self_smoking", "non_smoker"),
        "alcohol": (target_pref.dealbreakers_json or {}).get("self_alcohol", "social_or_none"),
        "wants_children": (target_pref.dealbreakers_json or {}).get("self_wants_children", "open"),
        "religion": (target_pref.dealbreakers_json or {}).get("self_religion", ""),
    }

    eligibility = evaluate_mutual_eligibility(
        my_facts,
        my_pref.dealbreakers_json or {},
        target_facts,
        target_pref.dealbreakers_json or {},
    )
    alignment = compute_preference_alignment(
        my_pref.compatibility_answers_json or {},
        target_pref.compatibility_answers_json or {},
        weights=my_pref.compatibility_weights_json or DEFAULT_COMPATIBILITY_WEIGHTS,
        user_a_tags=list(my_prof.vibe_tags or []),
        user_b_tags=list(target_prof.vibe_tags or []),
    )
    return {
        "target_user_id": target_user_id,
        "stage_1_eligibility": {
            "eligible": eligibility.eligible,
            "failed_dealbreakers": eligibility.failed_dealbreakers,
        },
        "stage_2_alignment": alignment,
    }
