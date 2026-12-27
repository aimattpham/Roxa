"""Process-local Prometheus metrics with bounded route and task labels."""
from contextlib import contextmanager
from time import perf_counter

from prometheus_client import CollectorRegistry, Counter, Histogram

registry = CollectorRegistry()
BUCKETS = (0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 120)
http_requests = Counter("roxa_http_requests", "HTTP requests", ["method", "route", "status"], registry=registry)
http_latency = Histogram("roxa_http_request_seconds", "HTTP request duration", ["method", "route"], buckets=BUCKETS, registry=registry)
routing = Counter("roxa_llm_routes", "Successful LLM calls by tier and provider", ["task", "tier", "provider", "model"], registry=registry)
llm_latency = Histogram("roxa_llm_call_seconds", "Provider call duration", ["provider"], buckets=BUCKETS, registry=registry)
cost = Counter("roxa_llm_estimated_cost_usd", "Estimated hosted LLM cost in USD", ["provider", "model"], registry=registry)
saved = Counter("roxa_llm_estimated_cost_saved_usd", "Estimated local savings versus gpt-4o-mini", ["provider"], registry=registry)
retrieval = Histogram("roxa_retrieval_seconds", "Profile retrieval duration", ["operation"], buckets=BUCKETS, registry=registry)
rerank = Histogram("roxa_rerank_seconds", "Reranking duration", buckets=BUCKETS, registry=registry)
rejections = Counter("roxa_rate_limit_rejections", "HTTP rate limit rejections", registry=registry)

# USD per million input and output tokens. Unknown model prices are not estimated.
PRICES = {
    "gpt-4o-mini": (0.15, 0.60),
    "gpt-4o": (2.50, 10.0),
    "gpt-4.1-mini": (0.40, 1.60),
    "claude-sonnet-4-5": (3.0, 15.0),
}


def record_route(tier: str, provider: str, model: str, usage: dict | None) -> None:
    execution_tier = ("local" if provider in {"mlx", "ollama"} else
                      "offline" if provider == "fake" else "hosted")
    routing.labels(task=tier, tier=execution_tier, provider=provider, model=model or "unknown").inc()
    usage = usage or {}
    inputs, outputs = usage.get("prompt_tokens"), usage.get("completion_tokens")
    if inputs is None or outputs is None:
        return
    if provider in {"mlx", "ollama", "fake"}:
        if provider != "fake":
            saved.labels(provider=provider).inc((inputs * 0.15 + outputs * 0.60) / 1_000_000)
    elif model in PRICES:
        a, b = PRICES[model]
        cost.labels(provider=provider, model=model).inc((inputs * a + outputs * b) / 1_000_000)


@contextmanager
def timed(histogram):
    start = perf_counter()
    try:
        yield
    finally:
        histogram.observe(perf_counter() - start)


def timed_retrieval(operation):
    def decorate(func):
        from functools import wraps

        @wraps(func)
        def wrapper(*args, **kwargs):
            with timed(retrieval.labels(operation=operation)):
                return func(*args, **kwargs)
        return wrapper
    return decorate
