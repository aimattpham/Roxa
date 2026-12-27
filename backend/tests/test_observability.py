from fastapi.testclient import TestClient

from app.core import metrics
from app.core.config import Settings
from app.core.otel import otel_span_exporter
from app.core.tracing import start_span
from app.main import create_app


def make_settings(tmp_path, **kwargs):
    return Settings(database_url=f"sqlite+aiosqlite:///{tmp_path / 'obs.db'}",
                    redis_url="memory://", qdrant_url=":memory:",
                    use_fake_embeddings=True, llm_provider="fake",
                    llm_fallbacks="fake", trace_enabled=True, **kwargs)


def test_probes_metrics_and_route_labels(tmp_path):
    app = create_app(make_settings(tmp_path), seed_demo=False)
    with TestClient(app) as client:
        assert client.get("/healthz").json() == {"status": "ok"}
        assert client.get("/readyz").json() == {"status": "ready"}
        assert client.get("/health").status_code == 200
        text = client.get("/metrics").text
        assert "roxa_http_requests_total" in text
        assert 'route="/healthz"' in text
        assert "roxa_http_request_seconds_bucket" in text
        assert client.get("/not-a-real-route").status_code == 404
        assert 'route="unmatched"' in client.get("/metrics").text
        assert app.state.otel_instrumented


def test_readiness_failure_is_503(tmp_path, monkeypatch):
    app = create_app(make_settings(tmp_path), seed_demo=False)
    with TestClient(app) as client:
        def unavailable(*args, **kwargs):
            raise RuntimeError("database unavailable")
        monkeypatch.setattr(type(app.state.engine), "connect", unavailable)
        assert client.get("/readyz").status_code == 503
        assert client.get("/healthz").status_code == 200


def test_metrics_route_cost_and_local_savings():
    before = metrics.routing.labels(task="voice_fast", tier="local", provider="mlx", model="test")._value.get()
    saved = metrics.saved.labels(provider="mlx")._value.get()
    metrics.record_route("voice_fast", "mlx", "test", {"prompt_tokens": 1000, "completion_tokens": 100})
    assert metrics.routing.labels(task="voice_fast", tier="local", provider="mlx", model="test")._value.get() == before + 1
    assert abs(metrics.saved.labels(provider="mlx")._value.get() - saved - 0.00021) < 1e-9
    cost = metrics.cost.labels(provider="openai", model="gpt-4o-mini")._value.get()
    metrics.record_route("creative", "openai", "gpt-4o-mini", {"prompt_tokens": 1000, "completion_tokens": 100})
    assert abs(metrics.cost.labels(provider="openai", model="gpt-4o-mini")._value.get() - cost - 0.00021) < 1e-9


def test_disabled_tracing_is_safe():
    with start_span("offline", settings=Settings(trace_enabled=False)) as span:
        span.set_output(ok=True)


def test_internal_spans_reach_otel_exporter():
    with start_span("test.retrieval", settings=Settings(trace_enabled=True)):
        pass
    assert any(span.name == "test.retrieval" for span in otel_span_exporter.get_finished_spans())
