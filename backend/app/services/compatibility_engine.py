"""Transparent, Configurable Long-Term Relationship Compatibility Engine for Roxa.

Stage 1: Mutual Eligibility (hard essential dealbreakers respected mutually on both sides).
Stage 2: Configurable 10-Factor Preference Alignment Ranking (starting weights sum to 100%).
- Never claims scientific prediction of romantic destiny.
- Never infers sensitive traits (mental health, ethnicity, sexuality, EQ) from face/voice.
- Never assigns hidden attractiveness scores.
- Reports `confidence_score` separately from `preference_alignment_score` so missing
  answers are never penalized as incompatibility.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from app.models.platform import DEFAULT_COMPATIBILITY_WEIGHTS

CATEGORY_LABELS: dict[str, str] = {
    "core_values_goals": "Core values & relationship goals",
    "emotional_communication_conflict": "Emotional communication & conflict repair",
    "lifestyle_routine": "Lifestyle & daily routine compatibility",
    "family_future": "Family & future planning",
    "affection_intimacy": "Affection & intimacy preferences",
    "personality_social_energy": "Personality & social energy",
    "financial_roles": "Financial expectations & relationship roles",
    "communication_frequency": "Communication frequency & availability",
    "intellectual_curiosity": "Intellectual curiosity & openness",
    "shared_hobbies": "Shared hobbies & interests",
}

SITUATIONAL_QUESTIONS: list[dict[str, Any]] = [
    {
        "id": "conflict_upset",
        "category": "emotional_communication_conflict",
        "question": "When you're upset with your partner, what usually helps?",
        "options": [
            "talking_immediately",
            "taking_space_first",
            "receiving_reassurance",
            "thinking_independently_first",
            "depends_on_situation",
        ],
        "labels": {
            "talking_immediately": "Talking immediately",
            "taking_space_first": "Taking a little space first",
            "receiving_reassurance": "Receiving reassurance",
            "thinking_independently_first": "Thinking independently before discussing it",
            "depends_on_situation": "Depends on the situation",
        },
        "mode": "flexibility",
    },
    {
        "id": "ordinary_day",
        "category": "lifestyle_routine",
        "question": "What does a great ordinary relationship day look like?",
        "options": ["quiet_home_and_cook", "active_outdoors_and_errands", "mix_of_solo_and_together", "spontaneous_city_night"],
        "mode": "similarity",
    },
    {
        "id": "see_partner_frequency",
        "category": "communication_frequency",
        "question": "How often would you ideally see your partner?",
        "options": ["almost_daily", "three_to_four_times_week", "weekends_plus_one_night", "flexible_by_season"],
        "mode": "similarity",
    },
    {
        "id": "independent_hobbies",
        "category": "shared_hobbies",
        "question": "How important is having independent hobbies?",
        "options": ["very_important", "balanced_mix", "prefer_mostly_shared", "flexible"],
        "mode": "complementarity",
    },
    {
        "id": "shared_expenses",
        "category": "financial_roles",
        "question": "How do you prefer to divide shared expenses?",
        "options": ["proportional_to_income", "fifty_fifty_collaborative", "one_primary_provider", "flexible_open_talk"],
        "mode": "similarity",
    },
    {
        "id": "commitment_meaning",
        "category": "core_values_goals",
        "question": "What does commitment mean to you?",
        "options": ["exclusive_long_term_partnership", "marriage_and_shared_life", "intentional_steady_growth", "casual_open"],
        "mode": "similarity",
    },
    {
        "id": "when_wrong",
        "category": "emotional_communication_conflict",
        "question": "What do you usually do when you realize you're wrong?",
        "options": ["apologize_directly_and_repair", "reflect_then_apologize", "show_through_actions", "struggle_but_try"],
        "mode": "similarity",
    },
    {
        "id": "communicate_disappointment",
        "category": "emotional_communication_conflict",
        "question": "How do you prefer someone to communicate disappointment?",
        "options": ["calm_direct_honesty", "gentle_with_reassurance", "written_or_voice_after_cooling", "direct_in_the_moment"],
        "mode": "flexibility",
    },
    {
        "id": "feel_appreciated",
        "category": "affection_intimacy",
        "question": "What makes you feel appreciated?",
        "options": ["quality_time_and_presence", "physical_affection", "thoughtful_actions", "spoken_affirmation"],
        "mode": "flexibility",
    },
    {
        "id": "physical_affection_role",
        "category": "affection_intimacy",
        "question": "What role should physical affection play in your relationship?",
        "options": ["high_daily_warmth", "moderate_private_affection", "gradual_trust_based", "low_key"],
        "mode": "similarity",
    },
    {
        "id": "emotional_pacing",
        "category": "core_values_goals",
        "question": "How quickly do you normally become emotionally invested?",
        "options": ["steady_intentional", "slow_and_guarded", "warm_and_expressive_early", "depends_on_chemistry"],
        "mode": "flexibility",
    },
    {
        "id": "alone_time_need",
        "category": "personality_social_energy",
        "question": "How much alone time do you need?",
        "options": ["daily_recharge_time", "few_hours_a_week", "minimal_love_togetherness", "flexible"],
        "mode": "complementarity",
    },
    {
        "id": "unfamiliar_ideas",
        "category": "intellectual_curiosity",
        "question": "Do you enjoy discussing unfamiliar ideas?",
        "options": ["love_deep_exploration", "enjoy_curious_conversations", "prefer_practical_topics", "depends_on_mood"],
        "mode": "similarity",
    },
    {
        "id": "ambition_income_diff",
        "category": "financial_roles",
        "question": "How do you handle differences in ambition or income?",
        "options": ["team_mindset_mutual_respect", "prefer_similar_drive", "value_stability_over_status", "open_discussion"],
        "mode": "similarity",
    },
    {
        "id": "five_year_vision",
        "category": "family_future",
        "question": "What do you want your relationship to feel like five years from now?",
        "options": ["best_friend_home_and_family", "best_friend_adventure_partners", "calm_devoted_companionship", "still_figuring_it_out"],
        "mode": "similarity",
    },
]

QUESTION_BY_ID: dict[str, dict[str, Any]] = {q["id"]: q for q in SITUATIONAL_QUESTIONS}


@dataclass
class EligibilityResult:
    eligible: bool
    failed_dealbreakers: list[str]
    notes: list[str]


def _check_one_way_dealbreakers(
    actor_prefs: dict[str, Any],
    target_facts: dict[str, Any],
    actor_label: str,
) -> list[str]:
    """Check essential dealbreakers declared by actor against target's profile facts."""
    failures: list[str] = []
    if not actor_prefs:
        return failures

    target_age = target_facts.get("age")
    if target_age is not None and int(target_age) < 18:
        failures.append("adults_only_minimum_age")

    min_age = actor_prefs.get("min_age")
    max_age = actor_prefs.get("max_age")
    if target_age is not None:
        if min_age is not None and int(target_age) < int(min_age):
            failures.append(f"{actor_label}:age_below_min")
        if max_age is not None and int(target_age) > int(max_age):
            failures.append(f"{actor_label}:age_above_max")

    for field in (
        "relationship_intention",
        "monogamy",
        "wants_children",
        "smoking",
        "alcohol",
        "religion",
    ):
        rule = actor_prefs.get(field)
        if not isinstance(rule, dict):
            continue
        importance = str(rule.get("importance", "no_preference")).lower()
        if importance != "essential":
            continue
        allowed = rule.get("allowed")
        disallowed = rule.get("disallowed")
        target_val = target_facts.get(field)
        if target_val is None or target_val == "":
            # Missing info is NOT silently treated as incompatibility unless strict_require=True
            if rule.get("strict_require"):
                failures.append(f"{actor_label}:{field}_missing")
            continue
        if isinstance(allowed, list) and allowed and target_val not in allowed:
            failures.append(f"{actor_label}:{field}_mismatch")
        if isinstance(disallowed, list) and target_val in disallowed:
            failures.append(f"{actor_label}:{field}_disallowed")

    max_distance_miles = actor_prefs.get("max_distance_miles")
    distance_miles = target_facts.get("distance_miles")
    if (
        max_distance_miles is not None
        and distance_miles is not None
        and float(distance_miles) > float(max_distance_miles)
        and str(actor_prefs.get("distance_importance", "important")).lower() == "essential"
    ):
        failures.append(f"{actor_label}:distance_exceeded")

    return failures


def evaluate_mutual_eligibility(
    user_a_facts: dict[str, Any],
    user_a_dealbreakers: dict[str, Any],
    user_b_facts: dict[str, Any],
    user_b_dealbreakers: dict[str, Any],
) -> EligibilityResult:
    """Stage 1: Both users' essential dealbreakers must be mutually respected."""
    a_age = user_a_facts.get("age", 25)
    b_age = user_b_facts.get("age", 25)
    failures: list[str] = []
    if int(a_age) < 18 or int(b_age) < 18:
        failures.append("adults_only_required")
    failures.extend(_check_one_way_dealbreakers(user_a_dealbreakers, user_b_facts, "viewer"))
    failures.extend(_check_one_way_dealbreakers(user_b_dealbreakers, user_a_facts, "candidate"))
    return EligibilityResult(
        eligible=len(failures) == 0,
        failed_dealbreakers=failures,
        notes=[] if not failures else ["Mutual essential preference mismatch."],
    )


def _pair_answer_score(q_id: str, ans_a: Any, ans_b: Any) -> float:
    """Score a single situational question respecting similarity, complementarity, and flexibility."""
    if ans_a is None or ans_b is None or ans_a == "" or ans_b == "":
        return -1.0  # Sentinel for missing answer (excluded from penalty, lowers confidence)

    q_meta = QUESTION_BY_ID.get(q_id, {})
    mode = q_meta.get("mode", "similarity")
    a_str = str(ans_a).lower()
    b_str = str(ans_b).lower()

    if a_str == b_str:
        return 1.0
    if "flexible" in a_str or "flexible" in b_str or "depends" in a_str or "depends" in b_str:
        return 0.85
    if mode == "complementarity":
        return 0.78
    if mode == "flexibility":
        return 0.72
    # Similarity mode with distinct choices
    return 0.42


def compute_preference_alignment(
    user_a_answers: dict[str, Any],
    user_b_answers: dict[str, Any],
    *,
    weights: dict[str, float] | None = None,
    user_a_tags: list[str] | None = None,
    user_b_tags: list[str] | None = None,
) -> dict[str, Any]:
    """Stage 2: Compute transparent Preference Alignment Score + separate Confidence Score."""
    raw_weights = dict(DEFAULT_COMPATIBILITY_WEIGHTS)
    if weights:
        for k, v in weights.items():
            if k in raw_weights and isinstance(v, (int, float)) and v >= 0:
                raw_weights[k] = float(v)
    total_w = sum(raw_weights.values()) or 1.0
    norm_weights = {k: v / total_w for k, v in raw_weights.items()}

    cat_scores_raw: dict[str, list[float]] = {k: [] for k in norm_weights}
    for q in SITUATIONAL_QUESTIONS:
        qid = q["id"]
        cat = q["category"]
        sc = _pair_answer_score(qid, user_a_answers.get(qid), user_b_answers.get(qid))
        if sc >= 0.0:
            cat_scores_raw[cat].append(sc)

    # Also incorporate shared hobbies/interests if tags are provided without penalizing unfamiliar tags
    if user_a_tags and user_b_tags:
        set_a = {t.strip().lower() for t in user_a_tags if t.strip()}
        set_b = {t.strip().lower() for t in user_b_tags if t.strip()}
        if set_a and set_b:
            overlap = len(set_a & set_b)
            # Gentle boost, never punishing unfamiliar interests
            tag_score = min(1.0, 0.55 + 0.15 * overlap)
            cat_scores_raw["shared_hobbies"].append(tag_score)

    answered_weight = 0.0
    weighted_sum = 0.0
    category_breakdown: list[dict[str, Any]] = []
    why_connect: list[str] = []
    topics_to_discuss: list[str] = []

    for cat, w in norm_weights.items():
        vals = cat_scores_raw.get(cat, [])
        label = CATEGORY_LABELS.get(cat, cat)
        if not vals:
            category_breakdown.append(
                {
                    "category": cat,
                    "label": label,
                    "weight_pct": round(w * 100, 1),
                    "alignment_pct": None,
                    "status": "not_enough_info",
                }
            )
            continue
        avg = sum(vals) / len(vals)
        answered_weight += w
        weighted_sum += avg * w
        pct = round(avg * 100, 1)
        category_breakdown.append(
            {
                "category": cat,
                "label": label,
                "weight_pct": round(w * 100, 1),
                "alignment_pct": pct,
                "status": "aligned" if avg >= 0.72 else "worth_discussing",
            }
        )
        if avg >= 0.75:
            why_connect.append(f"Strong alignment on {label.lower()}.")
        elif avg < 0.60:
            topics_to_discuss.append(f"Different preferences around {label.lower()}.")

    if answered_weight > 0:
        alignment_pct = round((weighted_sum / answered_weight) * 100, 1)
    else:
        alignment_pct = None

    confidence_pct = round(answered_weight * 100, 1)

    return {
        "score_label": "Preference Alignment Score",
        "disclaimer": (
            "Preference alignment summarizes shared answers and stated priorities. "
            "It is not a scientific prediction of romantic destiny."
        ),
        "preference_alignment_score": alignment_pct,
        "confidence_score": confidence_pct,
        "why_you_might_connect": why_connect[:5],
        "topics_worth_discussing": topics_to_discuss[:4],
        "categories": category_breakdown,
    }
