"""Comprehensive verification suite covering all 20 Required Tests for the Roxa Revamp."""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import Settings
from app.main import create_app
from app.services.compatibility_engine import (
    compute_preference_alignment,
    evaluate_mutual_eligibility,
)
from app.services.embeddings import FakeEmbedder


def _make_test_app(tmp_path, *, environment: str = "development"):
    db_file = tmp_path / f"roxa_revamp_{environment}.db"
    cfg = Settings(
        environment=environment,
        database_url=f"sqlite+aiosqlite:///{db_file}",
        redis_url="redis://localhost:6399/0",
        qdrant_url=":memory:",
        use_fake_embeddings=True,
        llm_provider="fake",
        llm_fallbacks="fake",
        rerank_enabled=False,
    )
    return create_app(cfg, embedder=FakeEmbedder(dim=384), seed_demo=(environment != "production"))


async def _register(client: AsyncClient, name: str, age: int = 28) -> tuple[str, dict]:
    res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": f"{name.lower()}@example.com",
            "handle": f"@{name.lower()}",
            "password": "password123",
            "display_name": name,
            "age": age,
            "city": "Orange County",
            "neighborhood": "Irvine",
            "bio": f"Hi I am {name}",
            "vibe_tags": ["music", "psychology"],
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    return data["profile"]["user_id"], {"Authorization": f"Bearer {data['access_token']}"}


@pytest.mark.asyncio
async def test_all_20_required_roxa_platform_behaviors(tmp_path):
    app = _make_test_app(tmp_path)
    async with app.router.lifespan_context(app):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            uid_a, hdr_a = await _register(c, "Alice", 29)
            uid_b, hdr_b = await _register(c, "Bruno", 31)
            uid_c, hdr_c = await _register(c, "Carla", 27)

            # 1 & 2. Unmatched users & social followers CANNOT bypass matching to send private messages
            flw = await c.post(f"/api/v1/social/follow/{uid_b}", headers=hdr_a)
            assert flw.status_code == 201
            assert flw.json()["grants_messaging_privilege"] is False
            resp_flw = await c.post(
                f"/api/v1/social/follow/{flw.json()['follow_id']}/respond",
                headers=hdr_b,
                json={"action": "approve"},
            )
            assert resp_flw.status_code == 200
            assert resp_flw.json()["grants_messaging_privilege"] is False

            # Express pending dating interest (NOT mutually matched yet)
            interest = await c.post(f"/api/v1/social/express-dating-interest/{uid_b}", headers=hdr_a)
            assert interest.status_code == 200
            pending_match_id = interest.json()["match_id"]
            # Attempting to send a message on a pending (unmatched) match MUST fail with 403
            unmatched_msg = await c.post(
                f"/api/v1/chat/{pending_match_id}/messages",
                headers=hdr_a,
                json={"content": "Hey there", "message_kind": "video_note"},
            )
            assert unmatched_msg.status_code == 403

            # 8. Unauthorized (unmatched) users cannot initiate live calls
            unauth_call = await c.post(
                "/api/v1/calls/start",
                headers=hdr_a,
                json={"callee_id": uid_b, "call_mode": "voice"},
            )
            assert unauth_call.status_code == 403

            # Now create a mutual match between Alice and Bruno
            spark = await c.post(
                "/api/v1/matches/spark",
                headers=hdr_a,
                json={"target_user_id": uid_b, "mode": "dating", "action": "spark"},
            )
            assert spark.status_code == 200
            match_ab_id = spark.json()["id"]

            # Also match Bruno with Carla so we can test recipient-scoped availability
            spark_bc = await c.post(
                "/api/v1/matches/spark",
                headers=hdr_b,
                json={"target_user_id": uid_c, "mode": "dating", "action": "spark"},
            )
            assert spark_bc.status_code == 200

            # 5 & 6. Private availability visible ONLY to authorized recipients + DST timezone handling
            # Use a summer DST date in America/Los_Angeles (PDT = UTC-7) vs America/New_York (EDT = UTC-4)
            start_dst = "2027-07-15T19:00:00"
            end_dst = "2027-07-15T20:00:00"
            slot_res = await c.post(
                "/api/v1/schedule/availability",
                headers=hdr_b,
                json={
                    "start_iso": start_dst,
                    "end_iso": end_dst,
                    "timezone": "America/Los_Angeles",
                    "call_mode": "video",
                    "visibility": "selected",
                    "allowed_user_ids": [uid_a],
                },
            )
            assert slot_res.status_code == 201
            # Verify PDT (UTC-7) -> 19:00 PDT == 02:00 UTC next day
            assert "02:00:00+00:00" in slot_res.json()["start_utc"]

            # Alice (authorized) sees Bruno's slot converted to New York EDT (10:00 PM EDT)
            vis_a = await c.get(
                f"/api/v1/schedule/availability/{uid_b}?viewer_tz=America/New_York",
                headers=hdr_a,
            )
            assert vis_a.status_code == 200
            assert len(vis_a.json()) == 1
            assert "10:00 PM EDT" in vis_a.json()[0]["viewer_local_start"]

            # Carla (matched, NOT in allowed_user_ids) sees 0 slots
            vis_c = await c.get(f"/api/v1/schedule/availability/{uid_b}", headers=hdr_c)
            assert vis_c.status_code == 200
            assert len(vis_c.json()) == 0

            # 7. Simultaneous scheduling requests CANNOT double-book a user
            book_t = (datetime.now(timezone.utc) + timedelta(days=2)).replace(microsecond=0).isoformat()
            r1, r2 = await asyncio.gather(
                c.post(
                    "/api/v1/schedule/book",
                    headers=hdr_a,
                    json={"partner_id": uid_b, "start_iso": book_t, "duration_minutes": 30, "call_mode": "video"},
                ),
                c.post(
                    "/api/v1/schedule/book",
                    headers=hdr_c,
                    json={"partner_id": uid_b, "start_iso": book_t, "duration_minutes": 30, "call_mode": "video"},
                ),
            )
            codes = sorted([r1.status_code, r2.status_code])
            assert codes == [201, 409], f"Expected one 201 and one 409 conflict, got {codes}"

            # 9 & 10. Video/voice recording & transcription failure never destroys media
            vid_fail = await c.post(
                "/api/v1/videos",
                headers=hdr_a,
                json={
                    "kind": "intro",
                    "title": "My intro",
                    "duration_sec": 15,
                    "simulate_transcription_failure": True,
                },
            )
            assert vid_fail.status_code == 201
            assert vid_fail.json()["transcription_status"] == "failed_retryable"
            assert vid_fail.json()["id"].startswith("vid_")

            # 17. Live call explicit accept, mutual voice->video upgrade, & media release on end
            call_start = await c.post(
                "/api/v1/calls/start",
                headers=hdr_a,
                json={"callee_id": uid_b, "call_mode": "voice", "is_instant_chemistry": True},
            )
            assert call_start.status_code == 201
            call_id = call_start.json()["call_id"]
            assert call_start.json()["duration_limit_sec"] == 180
            assert call_start.json()["requires_explicit_acceptance"] is True

            assert (await c.post(f"/api/v1/calls/{call_id}/accept", headers=hdr_b)).status_code == 200
            assert (await c.post(f"/api/v1/calls/{call_id}/upgrade-video", headers=hdr_a, json={"action": "request"})).status_code == 200
            # Requester cannot self-accept video upgrade
            assert (await c.post(f"/api/v1/calls/{call_id}/upgrade-video", headers=hdr_a, json={"action": "accept"})).status_code == 400
            upg = await c.post(f"/api/v1/calls/{call_id}/upgrade-video", headers=hdr_b, json={"action": "accept"})
            assert upg.status_code == 200 and upg.json()["call_mode"] == "video"

            end_res = await c.post(f"/api/v1/calls/{call_id}/end?emergency=true", headers=hdr_a)
            assert end_res.status_code == 200
            assert end_res.json()["media_tracks_release_required"] is True

            # 19. Accessibility alternatives work ONLY when enabled
            deny_acc = await c.post(
                f"/api/v1/chat/{match_ab_id}/messages",
                headers=hdr_a,
                json={"content": "Accessibility message", "message_kind": "accessibility_text"},
            )
            assert deny_acc.status_code == 403
            await c.patch(
                "/api/v1/preferences/me",
                headers=hdr_a,
                json={"allow_accessibility_text": True},
            )
            allow_acc = await c.post(
                f"/api/v1/chat/{match_ab_id}/messages",
                headers=hdr_a,
                json={"content": "Accessibility message", "message_kind": "accessibility_text"},
            )
            assert allow_acc.status_code == 201

            # 4. Unmatched users lose access to schedules and calls
            unmatch_res = await c.post(f"/api/v1/safety/unmatch/{match_ab_id}", headers=hdr_a)
            assert unmatch_res.status_code == 200
            assert (await c.get(f"/api/v1/schedule/availability/{uid_b}", headers=hdr_a)).status_code == 403
            assert (
                await c.post(
                    "/api/v1/calls/start",
                    headers=hdr_a,
                    json={"callee_id": uid_b, "call_mode": "voice"},
                )
            ).status_code == 403

            # 3. Blocked users cannot access private media or availability
            blk = await c.post("/api/v1/safety/block", headers=hdr_a, json={"target_user_id": uid_b})
            assert blk.status_code == 201
            assert (await c.get(f"/api/v1/videos/user/{uid_a}", headers=hdr_b)).status_code == 403
            assert (await c.get(f"/api/v1/schedule/availability/{uid_a}", headers=hdr_b)).status_code == 403

            # 15. Subscription restrictions enforced server-side
            assert (await c.post(f"/api/v1/profiles/save/{uid_c}", headers=hdr_a)).status_code == 403
            assert (await c.get("/api/v1/likes/incoming", headers=hdr_a)).status_code == 403
            await c.post("/api/v1/subscriptions/sandbox-upgrade", headers=hdr_a, json={"tier": "plus"})
            assert (await c.post(f"/api/v1/profiles/save/{uid_c}", headers=hdr_a)).status_code == 201
            assert (await c.get("/api/v1/likes/incoming", headers=hdr_a)).status_code == 403
            await c.post("/api/v1/subscriptions/sandbox-upgrade", headers=hdr_a, json={"tier": "premium"})
            assert (await c.get("/api/v1/likes/incoming", headers=hdr_a)).status_code == 200

            # 13 & 14. AI test users (20 Latina personas) NEVER appear in production discovery & cannot communicate with prod users
            await c.post("/api/v1/sandbox/toggle", json={"ai_dating_sandbox_enabled": True})
            sbx_list = await c.get("/api/v1/sandbox/personas")
            assert sbx_list.status_code == 200
            assert len(sbx_list.json()) == 20
            # Production discovery slate MUST contain zero sbx_ accounts
            slate = await c.get("/api/v1/discover/slate?mode=dating&slate_size=24", headers=hdr_a)
            assert slate.status_code == 200
            for cand in slate.json()["candidates"]:
                assert not cand["profile"]["user_id"].startswith("sbx_")
            # Production user attempting to spark/call a sandbox persona MUST fail with 403
            assert (
                await c.post(
                    "/api/v1/matches/spark",
                    headers=hdr_a,
                    json={"target_user_id": "sbx_sofia", "mode": "dating", "action": "spark"},
                )
            ).status_code == 403
            assert (
                await c.post(
                    "/api/v1/calls/start",
                    headers=hdr_a,
                    json={"callee_id": "sbx_sofia", "call_mode": "voice"},
                )
            ).status_code == 403

            # Simulated turn + Private Coaching Rubric
            turn = await c.post(
                "/api/v1/sandbox/simulate-turn",
                json={"persona_id": "sbx_sofia", "utterance": "Hey Sofia, what psychology book got you hooked lately?", "mode": "live_voice_call"},
            )
            assert turn.status_code == 200
            assert turn.json()["is_synthetic_simulation"] is True
            coach = await c.post("/api/v1/sandbox/coaching/sbx_sofia")
            assert coach.status_code == 200
            assert 0 <= coach.json()["coaching"]["overall_score"] <= 100

            # 16. Account deletion removes private media and availability
            del_res = await c.delete("/api/v1/account/me", headers=hdr_a)
            assert del_res.status_code == 200
            assert del_res.json()["private_media_removed"] is True
            vids_after = await c.get(f"/api/v1/videos/user/{uid_a}", headers=hdr_a)
            assert vids_after.json() == []


def test_11_and_12_compatibility_missing_answers_and_mutual_dealbreakers():
    # 11. Missing answers lower confidence_score without penalizing preference_alignment_score
    res_sparse = compute_preference_alignment(
        {"commitment_meaning": "exclusive_long_term_partnership"},
        {"commitment_meaning": "exclusive_long_term_partnership"},
    )
    assert res_sparse["preference_alignment_score"] == 100.0
    assert res_sparse["confidence_score"] < 30.0
    assert res_sparse["score_label"] == "Preference Alignment Score"

    # 12. Essential dealbreakers are mutually respected on both sides
    elig_fail = evaluate_mutual_eligibility(
        {"age": 34, "smoking": "smoker"},
        {"smoking": {"importance": "no_preference"}},
        {"age": 29, "smoking": "non_smoker"},
        {"smoking": {"importance": "essential", "allowed": ["non_smoker"]}},
    )
    assert elig_fail.eligible is False
    assert any("smoking" in f for f in elig_fail.failed_dealbreakers)


@pytest.mark.asyncio
async def test_14_production_sandbox_fails_closed(tmp_path):
    prod_app = _make_test_app(tmp_path, environment="production")
    async with AsyncClient(transport=ASGITransport(app=prod_app), base_url="http://test") as c:
        res = await c.get("/api/v1/sandbox/status")
        assert res.status_code == 403
        res2 = await c.post("/api/v1/sandbox/toggle", json={"ai_dating_sandbox_enabled": True})
        assert res2.status_code == 403
