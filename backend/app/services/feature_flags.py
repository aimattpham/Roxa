"""Feature flags, server-side subscription entitlements, and experiment controls for Roxa."""
from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any


@dataclass
class SubscriptionTierSpec:
    tier: str
    display_name: str
    monthly_price_usd: float
    daily_likes_limit: int
    can_save_profiles: bool
    can_see_incoming_likes: bool
    can_use_advanced_filters: bool
    can_use_travel_mode: bool
    can_use_incognito: bool
    can_use_expanded_compatibility: bool
    can_use_enhanced_scheduling: bool
    # Core communication & safety are ALWAYS free and non-negotiable
    free_messaging_with_matches: bool = True
    free_live_calls: bool = True
    free_safety_controls: bool = True
    free_account_deletion: bool = True


SUBSCRIPTION_TIERS: dict[str, SubscriptionTierSpec] = {
    "free": SubscriptionTierSpec(
        tier="free",
        display_name="Roxa Free",
        monthly_price_usd=0.0,
        daily_likes_limit=15,
        can_save_profiles=False,
        can_see_incoming_likes=False,
        can_use_advanced_filters=False,
        can_use_travel_mode=False,
        can_use_incognito=False,
        can_use_expanded_compatibility=False,
        can_use_enhanced_scheduling=False,
    ),
    "plus": SubscriptionTierSpec(
        tier="plus",
        display_name="Roxa Plus",
        monthly_price_usd=14.99,
        daily_likes_limit=50,
        can_save_profiles=True,
        can_see_incoming_likes=False,
        can_use_advanced_filters=True,
        can_use_travel_mode=False,
        can_use_incognito=False,
        can_use_expanded_compatibility=False,
        can_use_enhanced_scheduling=True,
    ),
    "premium": SubscriptionTierSpec(
        tier="premium",
        display_name="Roxa Premium",
        monthly_price_usd=24.99,
        daily_likes_limit=150,
        can_save_profiles=True,
        can_see_incoming_likes=True,
        can_use_advanced_filters=True,
        can_use_travel_mode=True,
        can_use_incognito=True,
        can_use_expanded_compatibility=True,
        can_use_enhanced_scheduling=True,
    ),
    "elite": SubscriptionTierSpec(
        tier="elite",
        display_name="Roxa Elite (Experimental)",
        monthly_price_usd=39.99,
        daily_likes_limit=500,
        can_save_profiles=True,
        can_see_incoming_likes=True,
        can_use_advanced_filters=True,
        can_use_travel_mode=True,
        can_use_incognito=True,
        can_use_expanded_compatibility=True,
        can_use_enhanced_scheduling=True,
    ),
}


DEFAULT_FEATURE_FLAGS: dict[str, Any] = {
    "video_only_profiles": False,  # True -> max_secondary_photos=0
    "max_secondary_photos": 3,
    "mandatory_video_first_message": False,
    "timed_chemistry_calls_enabled": True,
    "onboarding_length": "conversational_3_step",
    "subscription_pricing_variant": "standard_1499_2499",
    "match_explanation_style": "transparent_categories",
    "ai_dating_sandbox_enabled": False,  # Developer-only switch (fail-closed in prod)
    "sandbox_sim_voice_enabled": True,
    "sandbox_sim_video_enabled": True,
}


def get_tier_spec(tier: str) -> SubscriptionTierSpec:
    return SUBSCRIPTION_TIERS.get((tier or "free").lower(), SUBSCRIPTION_TIERS["free"])


def list_tiers_payload() -> list[dict[str, Any]]:
    return [asdict(spec) for spec in SUBSCRIPTION_TIERS.values()]


def check_entitlement(tier: str, entitlement: str) -> bool:
    spec = get_tier_spec(tier)
    return bool(getattr(spec, entitlement, False))
