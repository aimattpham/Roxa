"""Realistic in-character persona auto-reply engine for Roxa 3.0.

When a user messages one of the seeded women (or social personas) via REST or
WebSocket, this engine:
1. Broadcasts a live typing indicator (`is_typing: True`) over WebSocket.
2. Waits a natural human pacing beat (1.1s - 2.1s).
3. Generates an authentic, in-character reply grounded in the persona's
   `PERSONA_RICH_META` (texting style, occupation, intent), `vibe_dna`,
   `neighborhood`, `vibe_tags`, and the last 8 messages of the thread.
   - Uses the configured LLM (`mlx` / `ollama` / `openai` / `anthropic`) when
     available.
   - Falls back seamlessly to a rich, context-aware, non-repetitive persona
     response generator so every woman feels genuinely alive even offline.
4. Persists the reply in the database, clears typing, and broadcasts the
   message in real time over WebSocket.
"""
from __future__ import annotations

import asyncio
import hashlib
import os
import random
import re

from sqlalchemy import select

from app.api.deps import fetch_profile_bundle
from app.core.logging_config import get_logger
from app.core.sanitizer import sanitize_user_text
from app.models.entities import Match, Message
from app.providers.factory import generate_with_fallback
from app.schemas.api import MessageOut
from app.services.seed import PERSONA_RICH_META
from app.services.voice_vibe import waveform_bars_for_text

log = get_logger(__name__)

# Track active background tasks so they aren't garbage-collected mid-flight.
_ACTIVE_TASKS: set[asyncio.Task] = set()

# Per-persona signature openers / quirks for authentic offline texting style
_PERSONA_FLAIR: dict[str, dict[str, list[str]]] = {
    "usr_maya": {
        "style": ["lowercase"],
        "tease": [
            "okay wait you're actually passing the vibe check so far",
            "don't gas me up unless you can back it up on aux",
            "bold energy for a weeknight, i respect it",
        ],
        "plans": [
            "i'm down if we hit a dim vinyl bar in the mission first and grab late-night ramen after",
            "thursday or friday night? i already have a spot on valencia in mind",
            "say less, let's lock a spot in the mission — losers buy the second round",
        ],
        "checkin": [
            "yesss 100% down for a 5-min voice check. texting hides half the chemistry anyway, call me when you're free tonight?",
            "love that you didn't make us text for 6 days first. i'm free in like 20 mins if you wanna hop on a quick voice check",
        ],
    },
    "usr_camila": {
        "style": ["bold"],
        "tease": [
            "ooh okay Matt, smooth talker huh? let's see if you keep that energy in person 😏",
            "jaja bold move, i like a guy who doesn't overthink it",
            "wait that actually made me smile, peligroso energy",
        ],
        "plans": [
            "friday night salsa in the mission or mezcalitos on polk — pick your poison",
            "only if you can keep up with me on the dance floor AND split al pastor tacos after",
            "i'm free tomorrow evening if you want to grab spicy margs and see if the banter translates IRL",
        ],
        "checkin": [
            "dale! a 5-min voice check is way sexier than texting back and forth all week. let's do it",
            "yes!! i wanna hear your voice anyway — drop the time and i'm in",
        ],
    },
    "usr_elena": {
        "style": ["dry"],
        "tease": [
            "careful, you're dangerously close to saying something actually charming",
            "not bad. most guys on dating apps open with 'hey how's your week', so you're already in the top 2%",
            "intriguing. i'll reserve final judgment until we argue over espresso",
        ],
        "plans": [
            "north beach espresso or a natural wine bar on fillmore — i don't do loud sports bars",
            "i'm free thursday after 7 if you want to test this chemistry over a glass of skin-contact wine",
            "let's skip the stiff dinner interview and walk pac heights with cortados first",
        ],
        "checkin": [
            "honestly refreshing. 5 minutes on voice tells you more than 50 texts — i'm in",
            "accepted. fair warning, my European deadpan hits harder over voice",
        ],
    },
    "usr_bianca": {
        "style": ["fiery"],
        "tease": [
            "oh you're trouble, i can already tell 🔥",
            "wait don't make me actually like you this fast",
            "okay fine that was smooth, i'll give you 9/10 for delivery",
        ],
        "plans": [
            "late-night pasta in north beach and then we walk down to the water — you in?",
            "friday night drinks, my pick of negroni spot, your pick of dessert",
            "don't threaten me with a good time — give me a day and time and let's make it happen",
        ],
        "checkin": [
            "yes!! i'm way better on voice anyway, let's do a quick 5-min vibe check tonight",
            "locked in. let's see if your voice matches the confidence",
        ],
    },
    "usr_mina": {
        "style": ["lowercase", "dry"],
        "tease": [
            "hate to admit it but that actually got a real laugh out of me",
            "you're surprisingly easy to talk to, suspicious",
            "okay point taken. i'll allow it",
        ],
        "plans": [
            "outer sunset coffee walk or late-night yakitori in japantown — both are elite",
            "i'm down this weekend if we keep it zero-pressure and high-snack",
            "let's grab matcha + walk the beach before sunset, way better than a stiff bar",
        ],
        "checkin": [
            "down. 5 minutes, no small talk about the weather",
            "yes please, my thumbs are tired and voice notes are undefeated",
        ],
    },
}


def _clean_llm_reply(raw: str) -> str:
    text = (raw or "").strip()
    # Strip surrounding quotes or role prefixes like "Maya: "
    text = re.sub(r'^[A-Za-z][A-Za-z\s]{0,20}:\s*', "", text)
    if (text.startswith('"') and text.endswith('"')) or (
        text.startswith("'") and text.endswith("'")
    ):
        text = text[1:-1].strip()
    # Reject generic FakeProvider boilerplate if it ever slips through
    lower = text.lower()
    if any(
        bad in lower
        for bad in (
            "fakeprovider",
            "deterministic",
            "as an ai",
            "language model",
            "vibe_score",
            "```",
            "{",
        )
    ):
        return ""
    return sanitize_user_text(text)[:420]


def _pick_unused(options: list[str], prior_partner_msgs: set[str], seed_key: str) -> str:
    unused = [o for o in options if o.lower() not in prior_partner_msgs]
    pool = unused or options
    idx = int(hashlib.sha256(seed_key.encode("utf-8")).hexdigest(), 16) % len(pool)
    return pool[idx]


def _craft_smart_offline_reply(
    *,
    partner_id: str,
    partner_name: str,
    neighborhood: str,
    occupation: str,
    vibe_tags: list[str],
    vibe_prompts: list[dict],
    texting_style: str,
    user_message: str,
    user_msg_kind: str,
    prior_partner_msgs: set[str],
    turn_number: int,
) -> tuple[str, str]:
    """Generate a lively, context-aware, non-repetitive in-character reply."""
    msg = user_message.strip()
    lower = msg.lower()
    first_tag = (vibe_tags[0] if vibe_tags else "late-night coffee").lower()
    second_tag = (vibe_tags[1] if len(vibe_tags) > 1 else neighborhood).lower()
    flair = _PERSONA_FLAIR.get(partner_id, {})
    is_lowercase_persona = (
        "lowercase" in texting_style.lower()
        or "lowercase" in flair.get("style", [])
    )
    seed_key = f"{partner_id}:{turn_number}:{lower[:40]}"

    # 1. Voice check-in card response
    if user_msg_kind == "voice_checkin" or "voice vibe check-in" in lower:
        options = flair.get("checkin") or [
            "yesss I'm so down for a 5-min voice check! Way better than texting back and forth all week — free tonight after 8?",
            f"love that you sent a voice check-in instead of dragging out small talk. Let's hop on for 5 mins and plan a {neighborhood} spot!",
            "accepted! Honestly voice chemistry is everything — give me 10 minutes to pour a drink and I'm ready.",
        ]
        reply = _pick_unused(options, prior_partner_msgs, seed_key)
        kind = "voice_note"
    # 2. User sent a voice note
    elif user_msg_kind == "voice_note":
        options = [
            f"wait okay you actually have a really good voice?? sending a quick voice note back because now I have to match the energy — what are you getting into in {neighborhood} this week?",
            f"okay voice notes are officially undefeated, I could literally hear you smiling on that one. Tell me your go-to {first_tag} spot and I'll tell you mine.",
            "not me replaying that twice haha. Love the energy — are you more of a spontaneous weeknight drink person or a Saturday afternoon adventure person?",
        ]
        reply = _pick_unused(options, prior_partner_msgs, seed_key)
        kind = "voice_note"
    # 3. Date / hangout / drinks / coffee / dinner / weekend / tonight
    elif any(
        k in lower
        for k in (
            "dinner",
            "drinks",
            "coffee",
            "matcha",
            "bar",
            "taco",
            "ramen",
            "kbbq",
            "sushi",
            "wine",
            "tonight",
            "tomorrow",
            "weekend",
            "friday",
            "saturday",
            "thursday",
            "hang",
            "date",
            "meet",
            "spot",
            "free",
        )
    ):
        options = flair.get("plans") or [
            f"I'm definitely down — how about we meet in {neighborhood} and see where the night goes? I know a hidden spot that fits our {first_tag} vibe.",
            "say less! Thursday or Friday evening works best for me. You pick the first round, I'll pick the late-night food stop.",
            "honestly love that you actually suggest real plans instead of endless texting. Let's lock in a time — are you free after 7:30?",
        ]
        reply = _pick_unused(options, prior_partner_msgs, seed_key)
        kind = "voice_note" if turn_number % 3 == 0 else "video_note"
    # 4. Flirting / compliments / cute / gorgeous / hot / vibe
    elif any(
        k in lower
        for k in (
            "cute",
            "gorgeous",
            "beautiful",
            "stunning",
            "pretty",
            "hot",
            "smile",
            "eyes",
            "trouble",
            "crush",
            "flirt",
            "kiss",
            "charm",
            "vibe",
            "chemistry",
        )
    ):
        options = flair.get("tease") or [
            "okay careful Matt, keep talking like that and I might actually clear my Friday night for you 😏",
            "bold move coming out swinging like that — lucky for you I'm into confidence. What else have you got?",
            f"haha okay you're smooth, I'll give you that. Now let's see if you're just as charming over a drink in {neighborhood}.",
        ]
        reply = _pick_unused(options, prior_partner_msgs, seed_key)
        kind = "video_note"
    # 5. Music / movies / art / work / questions ("?")
    elif "?" in msg or any(
        k in lower
        for k in ("music", "song", "vinyl", "work", "do you", "what", "where", "how", "favorite", "tell me")
    ):
        prompt_hook = ""
        if vibe_prompts:
            first_ans = str(vibe_prompts[0].get("answer", "")).strip()
            if first_ans:
                prompt_hook = first_ans[:110]
        options = [
            f"ooh good question — between {occupation.lower() or 'work'} and obsessing over {first_tag}, I've been living for {second_tag} lately. What's been your biggest obsession this month?",
            f"honestly? {prompt_hook or f'anything involving {first_tag} in {neighborhood}'} — I feel like you'd actually get it. Tell me your most controversial food or music take.",
            f"haha I love that you asked! I'm usually somewhere around {neighborhood} hunting down the best {first_tag}. What's your ideal no-plans Saturday look like?",
        ]
        reply = _pick_unused(options, prior_partner_msgs, seed_key)
        kind = "voice_note" if turn_number % 4 == 1 else "video_note"
    # 6. Casual greeting or open banter
    else:
        options = [
            f"wait I was literally just looking at your profile — {first_tag} + {neighborhood} energy is dangerously my type. How's your night going so far?",
            f"okay I'm into this energy already. Quick vibe check: spontaneous late-night {first_tag} run or slow Sunday morning espresso walk?",
            f"haha I like how you think. Seriously though, when are we testing if this banter holds up in real life? I'm around {neighborhood} this week.",
            "not gonna lie, you're way more fun to talk to than 99% of my inbox. Give me the honest answer — what made you spark on my profile first?",
        ]
        reply = _pick_unused(options, prior_partner_msgs, seed_key)
        kind = "voice_note" if turn_number % 4 == 2 else "video_note"

    if is_lowercase_persona and reply:
        reply = reply[0].lower() + reply[1:]
    return reply, kind


async def _run_persona_reply(
    app_state,
    match_id: str,
    sender_id: str,
    user_message: str,
    user_msg_kind: str,
) -> None:
    session_factory = app_state.session_factory
    ws_manager = app_state.ws_manager
    redis = app_state.redis
    settings = app_state.settings

    try:
        async with session_factory() as session:
            match = (
                await session.execute(select(Match).where(Match.id == match_id))
            ).scalar_one_or_none()
            if match is None:
                return
            partner_id = (
                match.user_b_id if match.user_a_id == sender_id else match.user_a_id
            )
            # Only auto-reply for seeded personas (never hijack two real user accounts)
            if partner_id not in PERSONA_RICH_META or partner_id == sender_id:
                return

            _, partner_prof = await fetch_profile_bundle(session, partner_id)
            _, sender_prof = await fetch_profile_bundle(session, sender_id)
            recent_rows = (
                await session.execute(
                    select(Message)
                    .where(Message.match_id == match_id)
                    .order_by(Message.created_at.asc())
                )
            ).scalars().all()

        rich = PERSONA_RICH_META.get(partner_id, {})
        partner_name = partner_prof.display_name.split(" ")[0]
        sender_name = sender_prof.display_name.split(" ")[0]

        await redis.mark_online(partner_id)
        await ws_manager.broadcast(
            match_id,
            {
                "type": "typing",
                "match_id": match_id,
                "user_id": partner_id,
                "is_typing": True,
            },
        )

        # Realistic human reading + typing delay
        await asyncio.sleep(random.uniform(1.1, 2.0))

        prior_partner_msgs = {
            m.content.strip().lower()
            for m in recent_rows
            if m.sender_id == partner_id
        }

        reply_text = ""
        reply_kind = "video_note"

        # Try real LLM if a non-fake provider is configured
        if settings.llm_provider.strip().lower() != "fake":
            history_lines = []
            for m in recent_rows[-8:]:
                speaker = sender_name if m.sender_id == sender_id else partner_name
                history_lines.append(f"{speaker}: {m.content}")
            dna = partner_prof.vibe_dna_json or {}
            system_prompt = (
                f"You are {partner_prof.display_name}, a {partner_prof.age}-year-old "
                f"{rich.get('occupation', 'creative')} living in {partner_prof.neighborhood}, "
                f"{partner_prof.city} on the dating & social app Roxa.\n"
                f"Bio: {partner_prof.bio}\n"
                f"Intent: {rich.get('intent', 'Real chemistry')}\n"
                f"Texting style: {rich.get('texting_style', 'Warm, playful, natural')}\n"
                f"Humor style: {dna.get('humor_style', 'Playful and witty')}\n"
                f"Vibe tags: {', '.join(partner_prof.vibe_tags or [])}\n\n"
                "Rules:\n"
                "- Reply in 1-2 short, natural text messages (under 240 chars total) as a real woman who matched with him.\n"
                "- Be flirty, witty, specific, and human. Never sound like an AI assistant.\n"
                "- Never wrap in quotes or prefix with your name."
            )
            user_prompt = (
                f"Recent chat with {sender_name}:\n"
                + "\n".join(history_lines)
                + f"\n\nWrite {partner_name}'s next reply:"
            )
            try:
                raw_text, prov_name, _ms = await asyncio.to_thread(
                    generate_with_fallback,
                    settings,
                    user_prompt,
                    system_prompt,
                    task="voice_fast",
                )
                if prov_name != "fake":
                    reply_text = _clean_llm_reply(raw_text)
            except Exception as exc:
                log.debug("LLM persona reply fell back to offline persona engine: %s", exc)

        if not reply_text:
            reply_text, reply_kind = _craft_smart_offline_reply(
                partner_id=partner_id,
                partner_name=partner_name,
                neighborhood=partner_prof.neighborhood,
                occupation=str(rich.get("occupation", "")),
                vibe_tags=list(partner_prof.vibe_tags or []),
                vibe_prompts=list(partner_prof.vibe_prompts or []),
                texting_style=str(rich.get("texting_style", "")),
                user_message=user_message,
                user_msg_kind=user_msg_kind,
                prior_partner_msgs=prior_partner_msgs,
                turn_number=len(recent_rows),
            )
        else:
            if user_msg_kind in ("voice_note", "voice_checkin") or (
                len(recent_rows) % 4 == 2
            ):
                reply_kind = "voice_note"

        async with session_factory() as session:
            msg = Message(
                match_id=match_id,
                sender_id=partner_id,
                content=reply_text,
                message_kind=reply_kind,
                is_ai_icebreaker=False,
                moderation_status="clean",
            )
            session.add(msg)
            await session.commit()
            await session.refresh(msg)

        out = MessageOut(
            id=msg.id,
            match_id=msg.match_id,
            sender_id=msg.sender_id,
            content=msg.content,
            message_kind=reply_kind,
            waveform=waveform_bars_for_text(msg.content)
            if reply_kind in ("voice_note", "video_note")
            else None,
            is_ai_icebreaker=False,
            moderation_status="clean",
            created_at=msg.created_at,
        )

        await ws_manager.broadcast(
            match_id,
            {
                "type": "typing",
                "match_id": match_id,
                "user_id": partner_id,
                "is_typing": False,
            },
        )
        await ws_manager.broadcast(
            match_id,
            {"type": "message", "message": out.model_dump(mode="json")},
        )
    except Exception as exc:
        log.warning("Persona auto-reply error on match %s: %s", match_id, exc)


def schedule_persona_reply(
    app_state,
    match_id: str,
    sender_id: str,
    user_message: str,
    user_msg_kind: str = "text",
) -> None:
    """Schedule a non-blocking in-character persona reply in the background."""
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return
    task = loop.create_task(
        _run_persona_reply(
            app_state, match_id, sender_id, user_message, user_msg_kind
        )
    )
    _ACTIVE_TASKS.add(task)
    task.add_done_callback(_ACTIVE_TASKS.discard)
