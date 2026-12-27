from unittest.mock import Mock

import pytest

from app.core.config import Settings
from app.providers.base import ProviderError, ProviderNotConfigured
from app.providers.factory import provider_chain_for_task
from app.providers.routing import Router, health_registry
from app.providers.usage import tracker


@pytest.fixture(autouse=True)
def clean_state():
    health_registry.reset()
    tracker.reset()
    yield
    health_registry.reset()
    tracker.reset()


def test_task_tiers_select_configured_providers():
    cfg = Settings(llm_provider="openai", llm_fallbacks="fake",
                   lightweight_provider="ollama", lightweight_fallbacks="fake")
    assert [p.name for p in provider_chain_for_task(cfg, "voice_fast")] == ["openai", "fake"]
    assert [p.name for p in provider_chain_for_task(cfg, "lightweight")] == ["ollama", "fake"]


def test_timeout_falls_back_and_records_only_success(monkeypatch):
    primary = Mock(name="primary")
    primary.name = "mlx"
    primary.is_configured.return_value = True
    primary.generate.side_effect = TimeoutError("timeout")
    secondary = Mock()
    secondary.name, secondary.model = "openai", "gpt-4o-mini"
    secondary.is_configured.return_value = True
    secondary.generate.return_value = "answer"
    secondary.last_usage = {"prompt_tokens": 100, "completion_tokens": 20}
    monkeypatch.setattr("app.providers.routing.provider_chain_for_task", lambda *a, **k: [primary, secondary])
    answer, provider, latency = Router(Settings()).generate("hello", task="voice_fast")
    assert (answer, provider) == ("answer", "openai")
    assert latency >= 0
    assert tracker.summary()["providers"]["openai"]["total_tokens"] == 120
    assert health_registry.snapshot()["mlx"]["failures"] == 1


def test_all_providers_failed_and_budget_enforced(monkeypatch):
    provider = Mock()
    provider.name = "fake"
    provider.is_configured.return_value = True
    provider.generate.side_effect = ProviderError("unavailable")
    monkeypatch.setattr("app.providers.routing.provider_chain_for_task", lambda *a, **k: [provider])
    with pytest.raises(ProviderNotConfigured):
        Router(Settings()).generate("hello")
    tracker.record("fake", "test", {"prompt_tokens": 5, "completion_tokens": 5})
    with pytest.raises(ProviderNotConfigured, match="Token budget"):
        Router(Settings(router_token_budget=10)).generate("hello")
