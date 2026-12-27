from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.sanitizer import sanitize_with_report
from app.core.security import create_access_token
from app.main import create_app


def test_sanitizer_removes_control_tokens_and_markup():
    report = sanitize_with_report("Hello <b>world</b> <|im_end|> [INST] \x00")
    assert report.modified
    assert report.stripped_tokens
    assert report.cleaned_text == "Hello world"
    assert sanitize_with_report("I love <3 and 2 < 3").cleaned_text == "I love <3 and 2 < 3"


def test_rate_limit_rejects_and_probes_remain_available(tmp_path):
    cfg = Settings(database_url=f"sqlite+aiosqlite:///{tmp_path / 'rate.db'}",
                   redis_url="memory://", qdrant_url=":memory:",
                   use_fake_embeddings=True, llm_provider="fake", rate_limit_per_min=1)
    with TestClient(create_app(cfg, seed_demo=False)) as client:
        assert client.get("/api/v1/feed").status_code in (200, 401)
        limited = client.get("/api/v1/feed")
        assert limited.status_code == 429
        assert limited.headers["Retry-After"] == "60"
        assert client.get("/healthz").status_code == 200
        assert client.get("/metrics").status_code == 200


def test_production_rejects_demo_identity_and_accepts_signed_identity(tmp_path):
    cfg = Settings(environment="production",
                   database_url=f"sqlite+aiosqlite:///{tmp_path / 'auth.db'}",
                   redis_url="memory://", qdrant_url=":memory:",
                   use_fake_embeddings=True, llm_provider="fake")
    app = create_app(cfg, seed_demo=False)
    # This endpoint rejects missing authentication before accessing the DB.
    with TestClient(app) as client:
        body = {"content": "A friendly hello"}
        assert client.post("/api/v1/ai/moderate", json=body, headers={"X-Demo-User-Id": "usr_other"}).status_code == 401
        token = create_access_token("usr_test", cfg)
        assert client.post("/api/v1/ai/moderate", json=body, headers={"Authorization": f"Bearer {token}"}).status_code == 200
