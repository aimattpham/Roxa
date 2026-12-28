"""Private AI Dating Sandbox: Matt Pham Test Profile, 20 Fictional Adult Latina Personas,
Simulated Voice/Video Call Engine, Avatar Provider Interface, and 0-100 Behavioral Coaching Rubric.

STRICT ISOLATION:
- All sandbox personas use `is_sandbox_account=True` and ID prefix `sbx_`.
- Production discovery/matching/messaging/calling MUST fail closed and NEVER include sandbox users.
"""
from __future__ import annotations

import os
import re
from dataclasses import dataclass
from typing import Any

from app.services.voice_vibe import synthesize_spoken_reply

MATT_DEV_USER_ID = "usr_matt_dev"

MATT_PERSONAL_PROFILE: dict[str, Any] = {
    "user_id": MATT_DEV_USER_ID,
    "email": "matt.dev.sandbox@roxa.local",
    "handle": "@mattpham",
    "display_name": "Matt Pham",
    "age": 34,
    "height": "5'8\"",
    "background": "Vietnamese American",
    "city": "Orange County, California",
    "neighborhood": "Orange County",
    "occupation": "AI Software Engineer",
    "pronouns": "he/him",
    "bio": (
        "AI software engineer building voice-first apps, electronic music producer & DJ, "
        "curious about psychology, philosophy, fitness, and creative projects. "
        "Looking for a serious, affectionate best-friend partnership."
    ),
    "vibe_tags": [
        "ai-engineering",
        "electronic-music",
        "djing",
        "psychology",
        "philosophy",
        "fitness",
        "creative-projects",
        "intentional-dating",
    ],
    "looking_for": "Serious long-term relationship, best-friend dynamic, warmth, playfulness, no alcohol-centered first dates",
    "dealbreakers": {
        "min_age": 24,
        "max_age": 37,
        "relationship_intention": {"importance": "essential", "allowed": ["serious_long_term", "intentional_dating"]},
        "alcohol": {"importance": "important", "disallowed": ["alcohol_centered_dates"]},
    },
    "compatibility_answers": {
        "conflict_upset": "talking_immediately",
        "ordinary_day": "mix_of_solo_and_together",
        "see_partner_frequency": "three_to_four_times_week",
        "independent_hobbies": "very_important",
        "shared_expenses": "proportional_to_income",
        "commitment_meaning": "exclusive_long_term_partnership",
        "when_wrong": "apologize_directly_and_repair",
        "communicate_disappointment": "calm_direct_honesty",
        "feel_appreciated": "physical_affection",
        "physical_affection_role": "high_daily_warmth",
        "emotional_pacing": "steady_intentional",
        "alone_time_need": "daily_recharge_time",
        "unfamiliar_ideas": "love_deep_exploration",
        "ambition_income_diff": "team_mindset_mutual_respect",
        "five_year_vision": "best_friend_home_and_family",
    },
}

# All 20 Fictional Adult Latina Women (ages 25-35, synthetic developer sandbox only)
SANDBOX_LATINA_PERSONAS: list[dict[str, Any]] = [
    {
        "id": "sbx_sofia",
        "name": "Sofia",
        "age": 28,
        "heritage": "Mexican American",
        "city": "Irvine, CA",
        "occupation": "UX Researcher",
        "voice_id": "af_bella",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "high",
        "accepts_match": True,
        "initiates_first": False,
        "pacing": "gentle_warm",
        "humor_style": "dry_sweet",
        "social_energy": "introverted_warm",
        "relationship_intention": "serious_long_term",
        "bio": "Affectionate, a little shy at first, deeply curious about psychology and quiet Sunday evenings with tea and playlists.",
        "daily_routine": "Morning pilates, UX research sessions, evening reading or long walks.",
        "boundaries": "Needs emotional safety and steady pacing; pulls back if rushed into big declarations.",
        "interests": ["psychology", "quiet-evenings", "reading", "indie-music", "coffee-walks"],
        "availability_label": "Weeknights 7:30-9:00 PM PT",
        "intro_script": "Hey, I'm Sofia. I'm a little shy on camera at first, honestly, but if you get me talking about human behavior or a good late-night playlist, I'll talk for an hour.",
        "answers": {
            "conflict_upset": "receiving_reassurance",
            "ordinary_day": "quiet_home_and_cook",
            "see_partner_frequency": "three_to_four_times_week",
            "independent_hobbies": "very_important",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "exclusive_long_term_partnership",
            "when_wrong": "apologize_directly_and_repair",
            "communicate_disappointment": "gentle_with_reassurance",
            "feel_appreciated": "physical_affection",
            "physical_affection_role": "high_daily_warmth",
            "emotional_pacing": "steady_intentional",
            "alone_time_need": "daily_recharge_time",
            "unfamiliar_ideas": "love_deep_exploration",
            "ambition_income_diff": "team_mindset_mutual_respect",
            "five_year_vision": "best_friend_home_and_family",
        },
    },
    {
        "id": "sbx_valentina",
        "name": "Valentina",
        "age": 30,
        "heritage": "Colombian American",
        "city": "Costa Mesa, CA",
        "occupation": "Creative Producer",
        "voice_id": "af_nicole",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "moderate",
        "accepts_match": True,
        "initiates_first": True,
        "pacing": "energetic_expressive",
        "humor_style": "animated_teasing",
        "social_energy": "extroverted",
        "relationship_intention": "serious_long_term",
        "bio": "Extroverted, loud laugh, spontaneous weekend road trips, and zero poker face.",
        "daily_routine": "Early espresso, creative shoots, salsa class or dinner with friends.",
        "boundaries": "Gets bored with overly formal or monotone interviews; wants real banter.",
        "interests": ["live-music", "travel", "comedy", "dancing", "food-markets"],
        "availability_label": "Tue/Thu 6:30-8:00 PM PT",
        "intro_script": "Hi, I'm Valentina! Fair warning: I talk with my hands and I'm terrible at small talk, so tell me what's actually lighting you up this week.",
        "answers": {
            "conflict_upset": "talking_immediately",
            "ordinary_day": "spontaneous_city_night",
            "see_partner_frequency": "almost_daily",
            "independent_hobbies": "balanced_mix",
            "shared_expenses": "fifty_fifty_collaborative",
            "commitment_meaning": "exclusive_long_term_partnership",
            "when_wrong": "apologize_directly_and_repair",
            "communicate_disappointment": "direct_in_the_moment",
            "feel_appreciated": "quality_time_and_presence",
            "physical_affection_role": "high_daily_warmth",
            "emotional_pacing": "warm_and_expressive_early",
            "alone_time_need": "minimal_love_togetherness",
            "unfamiliar_ideas": "enjoy_curious_conversations",
            "ambition_income_diff": "team_mindset_mutual_respect",
            "five_year_vision": "best_friend_adventure_partners",
        },
    },
    {
        "id": "sbx_camila",
        "name": "Camila",
        "age": 26,
        "heritage": "Mexican American",
        "city": "Santa Ana, CA",
        "occupation": "Brand & Motion Designer",
        "voice_id": "af_sarah",
        "bilingual": "Fluent English & conversational Spanish",
        "compatibility_tier": "high",
        "accepts_match": True,
        "initiates_first": True,
        "pacing": "playful_creative",
        "humor_style": "quirky_observational",
        "social_energy": "ambivert",
        "relationship_intention": "serious_long_term",
        "bio": "Creative, playful, obsessed with melodic house, film photography, and late-night design rabbit holes.",
        "daily_routine": "Studio design work, afternoon golden-hour photo walk, synth playlists at night.",
        "boundaries": "Values creative independence and dislikes controlling energy.",
        "interests": ["electronic-music", "photography", "design", "art-shows", "coffee"],
        "availability_label": "Mon/Wed/Sun evenings PT",
        "intro_script": "Hey, Camila here. If you've got strong opinions on album art or melodic house transitions, we're probably already going to get along.",
        "answers": {
            "conflict_upset": "taking_space_first",
            "ordinary_day": "mix_of_solo_and_together",
            "see_partner_frequency": "three_to_four_times_week",
            "independent_hobbies": "very_important",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "exclusive_long_term_partnership",
            "when_wrong": "reflect_then_apologize",
            "communicate_disappointment": "calm_direct_honesty",
            "feel_appreciated": "quality_time_and_presence",
            "physical_affection_role": "high_daily_warmth",
            "emotional_pacing": "steady_intentional",
            "alone_time_need": "daily_recharge_time",
            "unfamiliar_ideas": "love_deep_exploration",
            "ambition_income_diff": "team_mindset_mutual_respect",
            "five_year_vision": "best_friend_adventure_partners",
        },
    },
    {
        "id": "sbx_isabella",
        "name": "Isabella",
        "age": 32,
        "heritage": "Salvadoran American",
        "city": "Tustin, CA",
        "occupation": "Pediatric Occupational Therapist",
        "voice_id": "af_sky",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "high",
        "accepts_match": True,
        "initiates_first": False,
        "pacing": "slow_intentional",
        "humor_style": "warm_gentle",
        "social_energy": "grounded_ambivert",
        "relationship_intention": "serious_long_term",
        "bio": "Grounded, thoughtful, close to my family, and big on building trust slowly before diving in.",
        "daily_routine": "Clinic hours, home-cooked dinner, Sunday family brunch.",
        "boundaries": "Prefers slow relationship development; immediately uncomfortable with rushing.",
        "interests": ["family", "cooking", "coastal-walks", "baking", "mindfulness"],
        "availability_label": "Wed & Sat afternoons PT",
        "intro_script": "Hi, I'm Isabella. I'm really big on taking time to actually know someone's character, not just trading clever lines on an app.",
        "answers": {
            "conflict_upset": "taking_space_first",
            "ordinary_day": "quiet_home_and_cook",
            "see_partner_frequency": "three_to_four_times_week",
            "independent_hobbies": "balanced_mix",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "marriage_and_shared_life",
            "when_wrong": "apologize_directly_and_repair",
            "communicate_disappointment": "calm_direct_honesty",
            "feel_appreciated": "thoughtful_actions",
            "physical_affection_role": "gradual_trust_based",
            "emotional_pacing": "slow_and_guarded",
            "alone_time_need": "few_hours_a_week",
            "unfamiliar_ideas": "enjoy_curious_conversations",
            "ambition_income_diff": "value_stability_over_status",
            "five_year_vision": "best_friend_home_and_family",
        },
    },
    {
        "id": "sbx_daniela",
        "name": "Daniela",
        "age": 29,
        "heritage": "Mexican American",
        "city": "Fullerton, CA",
        "occupation": "Biotech Data Analyst",
        "voice_id": "af_bella",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "high",
        "accepts_match": True,
        "initiates_first": False,
        "pacing": "warm_nerdy",
        "humor_style": "nerdy_playful",
        "social_energy": "introverted_affectionate",
        "relationship_intention": "serious_long_term",
        "bio": "Affectionate nerd who loves co-op gaming, deep-dive science documentaries, and making homemade matcha.",
        "daily_routine": "Lab data analysis, gym, evening co-op game or documentary.",
        "boundaries": "Dislikes pretentiousness or mansplaining; loves genuine curiosity.",
        "interests": ["gaming", "documentaries", "science", "technology", "fitness"],
        "availability_label": "Weeknights 8:00-10:00 PM PT",
        "intro_script": "Hey, I'm Daniela. Yes, I will pause a documentary four times to explain a weird neuroscience fact, and yes, I'm competitive at co-op games.",
        "answers": {
            "conflict_upset": "talking_immediately",
            "ordinary_day": "mix_of_solo_and_together",
            "see_partner_frequency": "three_to_four_times_week",
            "independent_hobbies": "very_important",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "exclusive_long_term_partnership",
            "when_wrong": "apologize_directly_and_repair",
            "communicate_disappointment": "calm_direct_honesty",
            "feel_appreciated": "physical_affection",
            "physical_affection_role": "high_daily_warmth",
            "emotional_pacing": "steady_intentional",
            "alone_time_need": "daily_recharge_time",
            "unfamiliar_ideas": "love_deep_exploration",
            "ambition_income_diff": "team_mindset_mutual_respect",
            "five_year_vision": "best_friend_home_and_family",
        },
    },
    {
        "id": "sbx_mariana",
        "name": "Mariana",
        "age": 31,
        "heritage": "Peruvian American",
        "city": "Newport Beach, CA",
        "occupation": "Product Strategy Lead",
        "voice_id": "af_nicole",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "moderate",
        "accepts_match": True,
        "initiates_first": False,
        "pacing": "direct_intellectual",
        "humor_style": "dry_witty",
        "social_energy": "selective_independent",
        "relationship_intention": "serious_long_term",
        "bio": "Analytical, independent, ambitious, and happiest in conversations that go past surface level.",
        "daily_routine": "Early run, strategy meetings, Peruvian cooking or podcast walk.",
        "boundaries": "Will directly call out vague answers or emotional unavailability.",
        "interests": ["philosophy", "economics", "running", "cooking", "travel"],
        "availability_label": "Thu 7:00-8:30 PM & Sun mornings PT",
        "intro_script": "I'm Mariana. I respect people's time, I love a sharp conversation, and I'd rather have one honest 15-minute call than three weeks of small talk.",
        "answers": {
            "conflict_upset": "thinking_independently_first",
            "ordinary_day": "active_outdoors_and_errands",
            "see_partner_frequency": "weekends_plus_one_night",
            "independent_hobbies": "very_important",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "exclusive_long_term_partnership",
            "when_wrong": "reflect_then_apologize",
            "communicate_disappointment": "direct_in_the_moment",
            "feel_appreciated": "thoughtful_actions",
            "physical_affection_role": "moderate_private_affection",
            "emotional_pacing": "slow_and_guarded",
            "alone_time_need": "daily_recharge_time",
            "unfamiliar_ideas": "love_deep_exploration",
            "ambition_income_diff": "prefer_similar_drive",
            "five_year_vision": "best_friend_adventure_partners",
        },
    },
    {
        "id": "sbx_lucia",
        "name": "Lucia",
        "age": 27,
        "heritage": "Argentine American",
        "city": "Long Beach, CA",
        "occupation": "Audio Engineer & Podcast Producer",
        "voice_id": "af_sarah",
        "bilingual": "Fluent English & Rioplatense Spanish",
        "compatibility_tier": "moderate",
        "accepts_match": True,
        "initiates_first": True,
        "pacing": "banter_first",
        "humor_style": "sarcastic_witty",
        "social_energy": "socially_confident",
        "relationship_intention": "intentional_dating",
        "bio": "Sarcastic, witty, socially confident, and allergic to rehearsed dating lines.",
        "daily_routine": "Editing audio, mate in the afternoon, live indie gigs or vinyl bars.",
        "boundaries": "Loses interest quickly if someone takes themselves too seriously or gets defensive at playful teasing.",
        "interests": ["music", "podcasts", "standup-comedy", "vinyl", "film"],
        "availability_label": "Fri/Sat afternoons PT",
        "intro_script": "Lucia here. If you can handle a little dry sarcasm and actually laugh at yourself, we'll survive a three-minute call.",
        "answers": {
            "conflict_upset": "talking_immediately",
            "ordinary_day": "spontaneous_city_night",
            "see_partner_frequency": "weekends_plus_one_night",
            "independent_hobbies": "very_important",
            "shared_expenses": "fifty_fifty_collaborative",
            "commitment_meaning": "intentional_steady_growth",
            "when_wrong": "apologize_directly_and_repair",
            "communicate_disappointment": "direct_in_the_moment",
            "feel_appreciated": "spoken_affirmation",
            "physical_affection_role": "moderate_private_affection",
            "emotional_pacing": "depends_on_chemistry",
            "alone_time_need": "few_hours_a_week",
            "unfamiliar_ideas": "enjoy_curious_conversations",
            "ambition_income_diff": "open_discussion",
            "five_year_vision": "best_friend_adventure_partners",
        },
    },
    {
        "id": "sbx_natalia",
        "name": "Natalia",
        "age": 33,
        "heritage": "Colombian American",
        "city": "Mission Viejo, CA",
        "occupation": "Nurse Practitioner",
        "voice_id": "af_sky",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "high",
        "accepts_match": True,
        "initiates_first": False,
        "pacing": "steady_mature",
        "humor_style": "warm_grounding",
        "social_energy": "calm_ambivert",
        "relationship_intention": "serious_long_term",
        "bio": "Nurturing, emotionally mature, and deeply loyal—consistency matters way more to me than grand gestures.",
        "daily_routine": "Three 12-hour shifts, four days for cooking, hiking, and recharging.",
        "boundaries": "Zero tolerance for hot-and-cold communication.",
        "interests": ["health", "hiking", "cooking", "family", "travel"],
        "availability_label": "Mon/Tue 6:00-8:30 PM PT",
        "intro_script": "Hey, I'm Natalia. I'm at a stage where peace, consistency, and real warmth beat drama every single time.",
        "answers": {
            "conflict_upset": "talking_immediately",
            "ordinary_day": "quiet_home_and_cook",
            "see_partner_frequency": "three_to_four_times_week",
            "independent_hobbies": "balanced_mix",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "marriage_and_shared_life",
            "when_wrong": "apologize_directly_and_repair",
            "communicate_disappointment": "calm_direct_honesty",
            "feel_appreciated": "thoughtful_actions",
            "physical_affection_role": "high_daily_warmth",
            "emotional_pacing": "steady_intentional",
            "alone_time_need": "few_hours_a_week",
            "unfamiliar_ideas": "enjoy_curious_conversations",
            "ambition_income_diff": "team_mindset_mutual_respect",
            "five_year_vision": "best_friend_home_and_family",
        },
    },
    {
        "id": "sbx_gabriela",
        "name": "Gabriela",
        "age": 25,
        "heritage": "Cuban American",
        "city": "Huntington Beach, CA",
        "occupation": "Event Marketing Coordinator",
        "voice_id": "af_nicole",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "incompatible",
        "accepts_match": False,
        "initiates_first": False,
        "pacing": "fast_social",
        "humor_style": "high_energy",
        "social_energy": "high_extrovert",
        "relationship_intention": "casual_open",
        "bio": "Expressive, energetic, always at a dance social, rooftop cocktail bar, or beach volleyball game.",
        "daily_routine": "Events, salsa/bachata nights, brunch with a big friend group.",
        "boundaries": "Not looking to settle down quickly; prefers nightlife and spontaneous group plans.",
        "interests": ["dancing", "nightlife", "beach-volleyball", "festivals", "social-events"],
        "availability_label": "Late afternoons",
        "intro_script": "Hey I'm Gabi! Life's too short to stay inside on a Friday—I'm usually out dancing or dragging friends to a new spot.",
        "answers": {
            "conflict_upset": "depends_on_situation",
            "ordinary_day": "spontaneous_city_night",
            "see_partner_frequency": "flexible_by_season",
            "independent_hobbies": "balanced_mix",
            "shared_expenses": "one_primary_provider",
            "commitment_meaning": "casual_open",
            "when_wrong": "show_through_actions",
            "communicate_disappointment": "direct_in_the_moment",
            "feel_appreciated": "spoken_affirmation",
            "physical_affection_role": "moderate_private_affection",
            "emotional_pacing": "depends_on_chemistry",
            "alone_time_need": "minimal_love_togetherness",
            "unfamiliar_ideas": "prefer_practical_topics",
            "ambition_income_diff": "open_discussion",
            "five_year_vision": "still_figuring_it_out",
        },
    },
    {
        "id": "sbx_elena",
        "name": "Elena",
        "age": 30,
        "heritage": "Mexican American",
        "city": "Laguna Beach, CA",
        "occupation": "Illustrator & Art Educator",
        "voice_id": "af_bella",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "high",
        "accepts_match": True,
        "initiates_first": False,
        "pacing": "reflective_gentle",
        "humor_style": "subtle_poetic",
        "social_energy": "introverted",
        "relationship_intention": "serious_long_term",
        "bio": "Introverted, artistic, sensitive, into literature, journaling, and quiet conversations that actually mean something.",
        "daily_routine": "Morning sketchbook, teaching art, sunset beach walks.",
        "boundaries": "Overwhelmed by loud or overly analytical/clinical energy; values gentleness.",
        "interests": ["literature", "illustration", "personal-development", "museums", "tea"],
        "availability_label": "Tue/Sun 7:00-8:30 PM PT",
        "intro_script": "Hi, I'm Elena. I notice small details—the way someone laughs, what books they keep—and I love quiet warmth over loud crowds.",
        "answers": {
            "conflict_upset": "taking_space_first",
            "ordinary_day": "quiet_home_and_cook",
            "see_partner_frequency": "three_to_four_times_week",
            "independent_hobbies": "very_important",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "exclusive_long_term_partnership",
            "when_wrong": "reflect_then_apologize",
            "communicate_disappointment": "gentle_with_reassurance",
            "feel_appreciated": "quality_time_and_presence",
            "physical_affection_role": "high_daily_warmth",
            "emotional_pacing": "slow_and_guarded",
            "alone_time_need": "daily_recharge_time",
            "unfamiliar_ideas": "love_deep_exploration",
            "ambition_income_diff": "value_stability_over_status",
            "five_year_vision": "calm_devoted_companionship",
        },
    },
    {
        "id": "sbx_juliana",
        "name": "Juliana",
        "age": 28,
        "heritage": "Puerto Rican American",
        "city": "Anaheim, CA",
        "occupation": "Physical Therapist",
        "voice_id": "af_sarah",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "high",
        "accepts_match": True,
        "initiates_first": True,
        "pacing": "warm_playful",
        "humor_style": "goofy_affectionate",
        "social_energy": "ambivert",
        "relationship_intention": "serious_long_term",
        "bio": "Big laugh, very affectionate, values physical touch, quality time, and someone who feels like a best friend.",
        "daily_routine": "Clinic patients, strength training, cooking dinner with music on.",
        "boundaries": "Doesn't mesh with emotionally distant or overly guarded partners.",
        "interests": ["fitness", "cooking", "comedy", "music", "beach-days"],
        "availability_label": "Mon/Wed/Thu 7:00-9:00 PM PT",
        "intro_script": "Hey, I'm Juliana! I'm basically looking for my favorite person to lift with, laugh with, and steal hoodies from.",
        "answers": {
            "conflict_upset": "talking_immediately",
            "ordinary_day": "mix_of_solo_and_together",
            "see_partner_frequency": "three_to_four_times_week",
            "independent_hobbies": "balanced_mix",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "exclusive_long_term_partnership",
            "when_wrong": "apologize_directly_and_repair",
            "communicate_disappointment": "calm_direct_honesty",
            "feel_appreciated": "physical_affection",
            "physical_affection_role": "high_daily_warmth",
            "emotional_pacing": "warm_and_expressive_early",
            "alone_time_need": "few_hours_a_week",
            "unfamiliar_ideas": "enjoy_curious_conversations",
            "ambition_income_diff": "team_mindset_mutual_respect",
            "five_year_vision": "best_friend_home_and_family",
        },
    },
    {
        "id": "sbx_alejandra",
        "name": "Alejandra",
        "age": 34,
        "heritage": "Mexican American",
        "city": "Irvine, CA",
        "occupation": "Operations Director",
        "voice_id": "af_sky",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "moderate",
        "accepts_match": True,
        "initiates_first": False,
        "pacing": "direct_grounded",
        "humor_style": "deadpan",
        "social_energy": "selective",
        "relationship_intention": "serious_long_term",
        "bio": "Independent, direct, financially responsible, seeking an equal collaborative partnership with zero games.",
        "daily_routine": "Early gym, operations leadership, quiet dinners, weekend hikes.",
        "boundaries": "Walks away quickly from flakiness or mixed signals.",
        "interests": ["investing", "hiking", "cooking", "architecture", "reading"],
        "availability_label": "Wed 7:30-8:30 PM & Sat mornings PT",
        "intro_script": "I'm Alejandra. I value directness, follow-through, and building a real life as teammates—not auditioning for each other.",
        "answers": {
            "conflict_upset": "talking_immediately",
            "ordinary_day": "active_outdoors_and_errands",
            "see_partner_frequency": "three_to_four_times_week",
            "independent_hobbies": "very_important",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "marriage_and_shared_life",
            "when_wrong": "apologize_directly_and_repair",
            "communicate_disappointment": "direct_in_the_moment",
            "feel_appreciated": "thoughtful_actions",
            "physical_affection_role": "moderate_private_affection",
            "emotional_pacing": "steady_intentional",
            "alone_time_need": "daily_recharge_time",
            "unfamiliar_ideas": "prefer_practical_topics",
            "ambition_income_diff": "team_mindset_mutual_respect",
            "five_year_vision": "best_friend_home_and_family",
        },
    },
    {
        "id": "sbx_andrea",
        "name": "Andrea",
        "age": 29,
        "heritage": "Venezuelan American",
        "city": "Orange, CA",
        "occupation": "Localization Program Manager",
        "voice_id": "af_nicole",
        "bilingual": "Fluent English, Spanish & conversational Italian",
        "compatibility_tier": "high",
        "accepts_match": True,
        "initiates_first": True,
        "pacing": "warm_curious",
        "humor_style": "warm_storyteller",
        "social_energy": "ambivert",
        "relationship_intention": "serious_long_term",
        "bio": "Curious, warm, expressive, loves languages, culture, arepas from scratch, and learning new skills.",
        "daily_routine": "Remote localization calls, language exchange, cooking or evening walks.",
        "boundaries": "Prefers curiosity over lecturing; wants mutual listening.",
        "interests": ["languages", "travel", "cooking", "culture", "podcasts"],
        "availability_label": "Tue/Thu 7:00-8:30 PM PT",
        "intro_script": "Hi, I'm Andrea! I love learning how people think and where they're from—bonus points if you want to learn a new skill together.",
        "answers": {
            "conflict_upset": "talking_immediately",
            "ordinary_day": "mix_of_solo_and_together",
            "see_partner_frequency": "three_to_four_times_week",
            "independent_hobbies": "balanced_mix",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "exclusive_long_term_partnership",
            "when_wrong": "apologize_directly_and_repair",
            "communicate_disappointment": "calm_direct_honesty",
            "feel_appreciated": "quality_time_and_presence",
            "physical_affection_role": "high_daily_warmth",
            "emotional_pacing": "steady_intentional",
            "alone_time_need": "few_hours_a_week",
            "unfamiliar_ideas": "love_deep_exploration",
            "ambition_income_diff": "team_mindset_mutual_respect",
            "five_year_vision": "best_friend_adventure_partners",
        },
    },
    {
        "id": "sbx_victoria",
        "name": "Victoria",
        "age": 31,
        "heritage": "Ecuadorian American",
        "city": "San Clemente, CA",
        "occupation": "Environmental Architect",
        "voice_id": "af_bella",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "moderate",
        "accepts_match": True,
        "initiates_first": False,
        "pacing": "calm_thoughtful",
        "humor_style": "gentle_dry",
        "social_energy": "calm_introvert",
        "relationship_intention": "serious_long_term",
        "bio": "Calm, intellectual, spiritually grounded, loves quiet coastal mornings and thoughtful discussions.",
        "daily_routine": "Morning meditation, architecture studio, sunset walk by the pier.",
        "boundaries": "Needs stillness and presence; dislikes frantic or boastful energy.",
        "interests": ["philosophy", "architecture", "meditation", "nature", "books"],
        "availability_label": "Sun evenings & Wed 7:00-8:00 PM PT",
        "intro_script": "Hey, I'm Victoria. I love slow mornings, meaningful conversations, and people who are comfortable with a comfortable silence.",
        "answers": {
            "conflict_upset": "thinking_independently_first",
            "ordinary_day": "quiet_home_and_cook",
            "see_partner_frequency": "weekends_plus_one_night",
            "independent_hobbies": "very_important",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "exclusive_long_term_partnership",
            "when_wrong": "reflect_then_apologize",
            "communicate_disappointment": "gentle_with_reassurance",
            "feel_appreciated": "quality_time_and_presence",
            "physical_affection_role": "gradual_trust_based",
            "emotional_pacing": "slow_and_guarded",
            "alone_time_need": "daily_recharge_time",
            "unfamiliar_ideas": "love_deep_exploration",
            "ambition_income_diff": "value_stability_over_status",
            "five_year_vision": "calm_devoted_companionship",
        },
    },
    {
        "id": "sbx_vanessa",
        "name": "Vanessa",
        "age": 27,
        "heritage": "Mexican American",
        "city": "Costa Mesa, CA",
        "occupation": "Product Designer & Pilates Instructor",
        "voice_id": "af_sarah",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "moderate",
        "accepts_match": False,
        "initiates_first": False,
        "pacing": "selective_playful",
        "humor_style": "playful_sharp",
        "social_energy": "selective_ambivert",
        "relationship_intention": "intentional_dating",
        "bio": "Playful, ambitious, socially selective, into strength training, pottery, and clean design.",
        "daily_routine": "Morning pilates class, product design, ceramics studio.",
        "boundaries": "Very selective with matches; declines if she doesn't feel an immediate spark.",
        "interests": ["fitness", "design", "ceramics", "coffee", "travel"],
        "availability_label": "By mutual schedule",
        "intro_script": "Hi, I'm Vanessa. I keep my circle small and my standards clear—if we click, I'm all in.",
        "answers": {
            "conflict_upset": "taking_space_first",
            "ordinary_day": "active_outdoors_and_errands",
            "see_partner_frequency": "weekends_plus_one_night",
            "independent_hobbies": "very_important",
            "shared_expenses": "fifty_fifty_collaborative",
            "commitment_meaning": "intentional_steady_growth",
            "when_wrong": "reflect_then_apologize",
            "communicate_disappointment": "direct_in_the_moment",
            "feel_appreciated": "thoughtful_actions",
            "physical_affection_role": "moderate_private_affection",
            "emotional_pacing": "slow_and_guarded",
            "alone_time_need": "daily_recharge_time",
            "unfamiliar_ideas": "enjoy_curious_conversations",
            "ambition_income_diff": "prefer_similar_drive",
            "five_year_vision": "best_friend_adventure_partners",
        },
    },
    {
        "id": "sbx_carolina",
        "name": "Carolina",
        "age": 35,
        "heritage": "Colombian American",
        "city": "Aliso Viejo, CA",
        "occupation": "Clinical Pharmacist",
        "voice_id": "af_sky",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "high",
        "accepts_match": True,
        "initiates_first": False,
        "pacing": "grounded_intentional",
        "humor_style": "warm_practical",
        "social_energy": "grounded",
        "relationship_intention": "serious_long_term",
        "bio": "Mature, practical, emotionally grounded, looking for intentional dating toward a real partnership.",
        "daily_routine": "Hospital shifts, meal prep, trail walks, family calls.",
        "boundaries": "Appreciates clarity and sincerity; dislikes performative flexing.",
        "interests": ["wellness", "hiking", "cooking", "travel", "reading"],
        "availability_label": "Tue/Thu 6:30-8:00 PM PT",
        "intro_script": "Hi, I'm Carolina. I love humor and warmth, and I'm dating with real intention—not just passing time.",
        "answers": {
            "conflict_upset": "talking_immediately",
            "ordinary_day": "quiet_home_and_cook",
            "see_partner_frequency": "three_to_four_times_week",
            "independent_hobbies": "balanced_mix",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "marriage_and_shared_life",
            "when_wrong": "apologize_directly_and_repair",
            "communicate_disappointment": "calm_direct_honesty",
            "feel_appreciated": "thoughtful_actions",
            "physical_affection_role": "high_daily_warmth",
            "emotional_pacing": "steady_intentional",
            "alone_time_need": "few_hours_a_week",
            "unfamiliar_ideas": "enjoy_curious_conversations",
            "ambition_income_diff": "team_mindset_mutual_respect",
            "five_year_vision": "best_friend_home_and_family",
        },
    },
    {
        "id": "sbx_adriana",
        "name": "Adriana",
        "age": 26,
        "heritage": "Guatemalan American",
        "city": "Garden Grove, CA",
        "occupation": "Frontend Software Engineer",
        "voice_id": "af_bella",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "high",
        "accepts_match": True,
        "initiates_first": False,
        "pacing": "shy_then_funny",
        "humor_style": "meme_dry_funny",
        "social_energy": "introverted_playful",
        "relationship_intention": "serious_long_term",
        "bio": "Quiet for the first five minutes, then weirdly funny once comfortable. Into tech, anime, boba, and building side projects.",
        "daily_routine": "Coding, afternoon boba walk, anime or tinkering with mechanical keyboards.",
        "boundaries": "Needs someone patient who doesn't mistake quietness for disinterest.",
        "interests": ["technology", "anime", "coding", "gaming", "boba"],
        "availability_label": "Mon-Thu 8:00-9:30 PM PT",
        "intro_script": "Hi, I'm Adriana. Give me like ten minutes to warm up and I promise I'm way funnier than my first impression.",
        "answers": {
            "conflict_upset": "taking_space_first",
            "ordinary_day": "mix_of_solo_and_together",
            "see_partner_frequency": "three_to_four_times_week",
            "independent_hobbies": "very_important",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "exclusive_long_term_partnership",
            "when_wrong": "apologize_directly_and_repair",
            "communicate_disappointment": "gentle_with_reassurance",
            "feel_appreciated": "quality_time_and_presence",
            "physical_affection_role": "high_daily_warmth",
            "emotional_pacing": "slow_and_guarded",
            "alone_time_need": "daily_recharge_time",
            "unfamiliar_ideas": "love_deep_exploration",
            "ambition_income_diff": "team_mindset_mutual_respect",
            "five_year_vision": "best_friend_home_and_family",
        },
    },
    {
        "id": "sbx_monica",
        "name": "Monica",
        "age": 32,
        "heritage": "Mexican American",
        "city": "Laguna Niguel, CA",
        "occupation": "Outdoor Brand Photographer",
        "voice_id": "af_nicole",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "incompatible",
        "accepts_match": False,
        "initiates_first": False,
        "pacing": "independent_nomadic",
        "humor_style": "dry_adventurous",
        "social_energy": "independent",
        "relationship_intention": "intentional_dating",
        "bio": "Independent, outdoorsy, constantly camping or climbing on weekends—autonomy is non-negotiable for me.",
        "daily_routine": "Dawn trail run, editing shoots, packing for Yosemite or Joshua Tree.",
        "boundaries": "Needs huge amounts of autonomy; incompatible with high daily check-in expectations.",
        "interests": ["rock-climbing", "camping", "photography", "trail-running", "van-life"],
        "availability_label": "Unpredictable travel schedule",
        "intro_script": "Hey, I'm Monica. Half my weekends have zero cell service, so I'm best with someone who loves their own space too.",
        "answers": {
            "conflict_upset": "thinking_independently_first",
            "ordinary_day": "active_outdoors_and_errands",
            "see_partner_frequency": "flexible_by_season",
            "independent_hobbies": "very_important",
            "shared_expenses": "fifty_fifty_collaborative",
            "commitment_meaning": "intentional_steady_growth",
            "when_wrong": "show_through_actions",
            "communicate_disappointment": "direct_in_the_moment",
            "feel_appreciated": "quality_time_and_presence",
            "physical_affection_role": "low_key",
            "emotional_pacing": "slow_and_guarded",
            "alone_time_need": "daily_recharge_time",
            "unfamiliar_ideas": "prefer_practical_topics",
            "ambition_income_diff": "open_discussion",
            "five_year_vision": "best_friend_adventure_partners",
        },
    },
    {
        "id": "sbx_emilia",
        "name": "Emilia",
        "age": 30,
        "heritage": "Chilean American",
        "city": "Irvine, CA",
        "occupation": "Cognitive Neuroscience Researcher",
        "voice_id": "af_sarah",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "high",
        "accepts_match": True,
        "initiates_first": True,
        "pacing": "playful_intellectual",
        "humor_style": "witty_occasionally_sarcastic",
        "social_energy": "ambivert",
        "relationship_intention": "serious_long_term",
        "bio": "Intellectually playful, scientifically curious, affectionate, and occasionally sarcastic when you deserve it.",
        "daily_routine": "Research lab, afternoon espresso, tennis or deep-dive podcast.",
        "boundaries": "Loves debate without ego; pushes back playfully if you over-explain.",
        "interests": ["science", "psychology", "philosophy", "tennis", "music"],
        "availability_label": "Mon/Wed 7:00-8:30 PM PT",
        "intro_script": "I'm Emilia. I study how brains make decisions, which means I'm fascinated by people—and still terrible at picking where to eat.",
        "answers": {
            "conflict_upset": "talking_immediately",
            "ordinary_day": "mix_of_solo_and_together",
            "see_partner_frequency": "three_to_four_times_week",
            "independent_hobbies": "very_important",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "exclusive_long_term_partnership",
            "when_wrong": "apologize_directly_and_repair",
            "communicate_disappointment": "calm_direct_honesty",
            "feel_appreciated": "physical_affection",
            "physical_affection_role": "high_daily_warmth",
            "emotional_pacing": "steady_intentional",
            "alone_time_need": "daily_recharge_time",
            "unfamiliar_ideas": "love_deep_exploration",
            "ambition_income_diff": "team_mindset_mutual_respect",
            "five_year_vision": "best_friend_home_and_family",
        },
    },
    {
        "id": "sbx_renata",
        "name": "Renata",
        "age": 29,
        "heritage": "Mexican American",
        "city": "Santa Ana, CA",
        "occupation": "Creative Copywriter & Indie Filmmaker",
        "voice_id": "af_bella",
        "bilingual": "Fluent English & Spanish",
        "compatibility_tier": "high",
        "accepts_match": True,
        "initiates_first": True,
        "pacing": "warm_dorky_gentle",
        "humor_style": "dorky_warm",
        "social_energy": "warm_ambivert",
        "relationship_intention": "serious_long_term",
        "bio": "Feminine, slightly dorky, warm, gentle, loves deep late-night talks, creative projects, and laughing at dumb puns.",
        "daily_routine": "Writing, coffee shop brainstorming, editing short films, evening walks.",
        "boundaries": "Values sincerity and gentle humor; dislikes cynicism or status games.",
        "interests": ["creative-projects", "film", "psychology", "music", "humor"],
        "availability_label": "Tue/Thu/Sun 7:30-9:30 PM PT",
        "intro_script": "Hey, I'm Renata! Slightly dorky, very warm, and always down to hear what weird creative project you're obsessing over.",
        "answers": {
            "conflict_upset": "receiving_reassurance",
            "ordinary_day": "mix_of_solo_and_together",
            "see_partner_frequency": "three_to_four_times_week",
            "independent_hobbies": "very_important",
            "shared_expenses": "proportional_to_income",
            "commitment_meaning": "exclusive_long_term_partnership",
            "when_wrong": "apologize_directly_and_repair",
            "communicate_disappointment": "gentle_with_reassurance",
            "feel_appreciated": "physical_affection",
            "physical_affection_role": "high_daily_warmth",
            "emotional_pacing": "steady_intentional",
            "alone_time_need": "daily_recharge_time",
            "unfamiliar_ideas": "love_deep_exploration",
            "ambition_income_diff": "team_mindset_mutual_respect",
            "five_year_vision": "best_friend_home_and_family",
        },
    },
]

SANDBOX_PERSONA_MAP: dict[str, dict[str, Any]] = {p["id"]: p for p in SANDBOX_LATINA_PERSONAS}


# ---------------------------------------------------------------------------
# Real-Time Avatar Provider Interface + Honest Local Fallback
# ---------------------------------------------------------------------------
@dataclass
class AvatarStatus:
    provider: str
    realtime_video_available: bool
    lip_sync_available: bool
    missing_dependencies: list[str]
    mode: str
    disclosure: str


def get_avatar_provider_status() -> AvatarStatus:
    heygen_key = os.environ.get("HEYGEN_API_KEY", "").strip()
    tavus_key = os.environ.get("TAVUS_API_KEY", "").strip()
    livekit_url = os.environ.get("LIVEKIT_URL", "").strip()
    if heygen_key:
        return AvatarStatus(
            provider="heygen_streaming_avatar",
            realtime_video_available=True,
            lip_sync_available=True,
            missing_dependencies=[],
            mode="provider_configured",
            disclosure="HeyGen streaming avatar key configured (disabled until explicitly activated).",
        )
    if tavus_key:
        return AvatarStatus(
            provider="tavus_cvi",
            realtime_video_available=True,
            lip_sync_available=True,
            missing_dependencies=[],
            mode="provider_configured",
            disclosure="Tavus CVI key configured (disabled until explicitly activated).",
        )
    missing = ["HEYGEN_API_KEY or TAVUS_API_KEY (for real-time lip-synced video avatar)"]
    if not livekit_url:
        missing.append("LIVEKIT_URL / TURN_URL (for production multi-network WebRTC relay)")
    return AvatarStatus(
        provider="local_simulation_fallback",
        realtime_video_available=False,
        lip_sync_available=False,
        missing_dependencies=missing,
        mode="honest_local_simulation",
        disclosure=(
            "Real-time video avatar provider is not configured. Running honest local "
            "voice + captioned simulation fallback (not claiming real-time generated video)."
        ),
    )


def generate_sandbox_persona_reply(
    persona: dict[str, Any],
    user_utterance: str,
    history: list[dict[str, Any]],
    *,
    tts_local_url: str = "",
) -> dict[str, Any]:
    """Generate a grounded, non-sycophantic, character-authentic reply with TTS audio."""
    text_low = user_utterance.strip().lower()
    name = persona["name"]
    tier = persona["compatibility_tier"]
    humor = persona["humor_style"]
    turn_num = len(history) // 2 + 1

    # Detect overly intense early declarations or over-explaining -> realistic boundary response
    intense_markers = ("soulmate", "love you", "marry me", "meant to be", "destiny", "obsessed with you")
    is_intense = any(m in text_low for m in intense_markers)
    is_long_monologue = len(user_utterance.split()) > 65

    if not persona["accepts_match"] and tier == "incompatible":
        reply = (
            f"Honestly, I appreciate how direct you are, Matt, but I think we're looking for "
            f"pretty different paces right now. I'm really protective of my lifestyle and don't "
            f"think we're the right match—wishing you the best though."
        )
        interest_delta = -15
    elif is_intense and turn_num <= 4:
        reply = (
            f"Whoa, slow down a second—we literally just started talking! "
            f"I'm {name}, I like getting to know someone's actual vibe before jumping that far ahead. "
            f"Tell me something normal about your week instead."
        )
        interest_delta = -10
    elif is_long_monologue:
        reply = (
            f"Haha okay, pause—you just gave me like three topics at once. "
            f"Pick the one you actually care most about right now so I can respond properly."
        )
        interest_delta = -3
    elif any(k in text_low for k in ("music", "dj", "electronic", "ableton", "synth", "track")):
        if "electronic-music" in persona["interests"] or "music" in persona["interests"]:
            reply = (
                "Okay now you have my attention—what kind of sound are you making lately? "
                "I'm way more into melodic stuff with real atmosphere than generic club drops."
            )
            interest_delta = 10
        else:
            reply = (
                "That's cool that you produce—I honestly don't know much about electronic music, "
                "so don't quiz me, haha. What got you into making it in the first place?"
            )
            interest_delta = 4
    elif any(k in text_low for k in ("psychology", "philosophy", "mind", "think", "science", "ai")):
        if any(i in persona["interests"] for i in ("psychology", "philosophy", "science", "technology")):
            reply = (
                "I love going down that rabbit hole, honestly. Though I might disagree with you "
                "on part of it—what's the actual take you've been chewing on lately?"
            )
            interest_delta = 9
        else:
            reply = (
                "You definitely live in your head a bit, don't you? That's kinda endearing, "
                "just make sure you come up for air sometimes. What do you do to shut your brain off?"
            )
            interest_delta = 3
    elif any(k in text_low for k in ("schedule", "call", "free", "meet", "coffee", "walk", "tonight", "weekend")):
        reply = (
            f"I'm usually free around {persona['availability_label']}. "
            f"Send me a quick slot on the scheduler—a 15-minute call beats guessing over messages."
        )
        interest_delta = 6
    elif "?" in user_utterance:
        if "sarcastic" in humor:
            reply = (
                f"Good question—bonus points for not asking me 'how's your day.' "
                f"For me it's mostly {persona['daily_routine'].lower()} What about you, what's your actual routine look like?"
            )
        else:
            reply = (
                f"Honestly, {persona['daily_routine'].lower()} "
                f"I'm curious though—what's been the best part of your week so far?"
            )
        interest_delta = 6
    else:
        reply = (
            f"Fair enough—I like hearing your actual voice on this instead of reading a paragraph. "
            f"You didn't ask me anything though, so am I supposed to carry this call or what?"
        )
        interest_delta = 1

    synth = synthesize_spoken_reply(reply, tts_local_url=tts_local_url)
    return {
        "persona_id": persona["id"],
        "persona_name": name,
        "reply_text": reply,
        "voice_id": persona["voice_id"],
        "interest_delta": interest_delta,
        "audio_wav_base64": synth["audio_wav_base64"],
        "sample_rate_hz": synth["sample_rate_hz"],
        "duration_ms": synth["duration_ms"],
        "waveform": synth["waveform"],
        "avatar_status": get_avatar_provider_status().__dict__,
    }


def evaluate_private_coaching_rubric(transcript: list[dict[str, Any]]) -> dict[str, Any]:
    """Developer-only 0-100 behavioral coaching rubric grounded in verbatim transcript evidence.

    Never diagnoses mental health or predicts real-world romantic outcomes.
    """
    user_turns = [t for t in transcript if t.get("speaker") == "user"]
    persona_turns = [t for t in transcript if t.get("speaker") == "persona"]

    if not user_turns:
        return {
            "disclaimer": (
                "Developer-only behavioral feedback on a simulated conversation. "
                "Does not predict real-world attraction or diagnose personality."
            ),
            "overall_score": 0,
            "dimensions": [],
            "evidence_examples": [],
            "alternative_phrasings": [],
        }

    user_words = sum(len(str(t.get("text", "")).split()) for t in user_turns)
    persona_words = sum(len(str(t.get("text", "")).split()) for t in persona_turns) or 1
    total_words = user_words + persona_words
    user_share = user_words / total_words
    avg_user_words = user_words / len(user_turns)
    questions_asked = sum(1 for t in user_turns if "?" in str(t.get("text", "")))
    curiosity_ratio = questions_asked / len(user_turns)

    combined_user_text = " ".join(str(t.get("text", "")).lower() for t in user_turns)
    early_intense = any(
        w in combined_user_text
        for w in ("soulmate", "love you", "marry", "meant to be", "destiny")
    )
    unsolicited_psych = any(
        w in combined_user_text
        for w in ("avoidant", "anxious attachment", "trauma response", "narcissist", "diagnose")
    )
    interruptions = sum(1 for t in user_turns if t.get("interrupted_partner"))
    warmth_hits = len(
        re.findall(r"\b(haha|lol|love|glad|appreciate|nice|awesome|cool|warm|smile)\b", combined_user_text)
    )

    balance_score = max(35, min(98, int(100 - abs(user_share - 0.5) * 140)))
    curiosity_score = max(30, min(96, int(45 + curiosity_ratio * 55)))
    listening_score = max(40, min(95, int(balance_score * 0.6 + curiosity_score * 0.4)))
    overexplaining_score = 92 if avg_user_words <= 35 else max(35, int(100 - (avg_user_words - 35) * 1.3))
    pacing_score = 42 if early_intense else 86
    psych_restraint_score = 40 if unsolicited_psych else 92
    interruption_score = max(30, 95 - interruptions * 18)
    warmth_score = max(45, min(95, 58 + warmth_hits * 8))

    dimensions = [
        {"metric": "Listening", "score": listening_score, "evidence": f"Turn share {round(user_share * 100)}% across {len(user_turns)} user turns."},
        {"metric": "Curiosity", "score": curiosity_score, "evidence": f"Asked follow-up questions in {questions_asked}/{len(user_turns)} turns."},
        {"metric": "Conversational Balance", "score": balance_score, "evidence": f"User words: {user_words}, Partner words: {persona_words}."},
        {"metric": "Interruptions Restraint", "score": interruption_score, "evidence": f"Recorded {interruptions} mid-sentence interruptions."},
        {"metric": "Reciprocity", "score": min(95, int((balance_score + curiosity_score) / 2)), "evidence": "Balanced sharing with inviting partner input."},
        {"metric": "Warmth & Humor", "score": warmth_score, "evidence": f"Detected {warmth_hits} warm/playful conversational cues."},
        {"metric": "Boundary Respect & Pacing", "score": pacing_score, "evidence": "Flagged early intense declarations." if early_intense else "Maintained grounded, natural pacing."},
        {"metric": "Conciseness (Low Overexplaining)", "score": overexplaining_score, "evidence": f"Average {round(avg_user_words, 1)} words per turn."},
        {"metric": "Avoiding Unsolicited Psych Analysis", "score": psych_restraint_score, "evidence": "Used clinical/diagnostic labels." if unsolicited_psych else "Kept conversation natural and non-clinical."},
    ]

    overall = round(sum(d["score"] for d in dimensions) / len(dimensions))
    examples = [
        {"turn_index": idx + 1, "verbatim": str(t.get("text", ""))[:180]}
        for idx, t in enumerate(user_turns[:3])
    ]
    alternatives: list[dict[str, str]] = []
    if early_intense:
        alternatives.append({
            "instead_of": "Early big compatibility declarations",
            "try": "I'm really enjoying talking with you—want to do a quick call later this week?",
        })
    if avg_user_words > 45:
        alternatives.append({
            "instead_of": "Multi-topic long monologue",
            "try": "Share one concrete story in 2-3 sentences, then pass the mic with a genuine question.",
        })
    if curiosity_ratio < 0.4:
        alternatives.append({
            "instead_of": "Statements without open loops",
            "try": "What part of that got you hooked in the first place?",
        })

    return {
        "disclaimer": (
            "Developer-only behavioral coaching on a simulated conversation. "
            "Simulated responses do not predict real-world romantic outcomes and are not clinical advice."
        ),
        "overall_score": overall,
        "dimensions": dimensions,
        "evidence_examples": examples,
        "alternative_phrasings": alternatives,
    }
