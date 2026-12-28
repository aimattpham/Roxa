"""Roxa v2 — Dating + Social Hybrid FastAPI Application."""
from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from time import perf_counter

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from pydantic import BaseModel
from sqlalchemy import text

from app.agents.vibe_graph import VibeMultiAgentEngine
from app.api import (
    ai,
    auth_profiles,
    calls,
    chat,
    compatibility,
    feed,
    matches,
    monetization,
    observability,
    onboarding,
    safety,
    sandbox,
    scheduling,
    social,
)
from app.api.deps import sync_all_profiles_to_qdrant
from app.core import metrics
from app.core.audit import AuditLog
from app.core.config import Settings
from app.core.db import (
    Base,
    ensure_v3_columns,
    make_async_engine,
    make_async_session_factory,
)
from app.core.logging_config import get_logger, setup_logging
from app.core.otel import setup_opentelemetry
from app.core.redis_service import RedisService
from app.models import entities as _models  # noqa: F401
from app.models import platform as _platform_models  # noqa: F401
from app.providers.factory import provider_chain
from app.services.embeddings import Embedder, get_embedder
from app.services.qdrant_service import QdrantVibeService
from app.services.seed import DEMO_VIEWER_ID, ensure_seeded
from app.services.ws_manager import ConnectionManager

log = get_logger(__name__)


class HealthResponse(BaseModel):
    status: str
    service: str
    environment: str
    llm_provider: str
    llm_chain: list[str]
    qdrant_collection: str
    qdrant_mode: str
    redis_live: bool


def create_app(
    settings: Settings | None = None,
    *,
    embedder: Embedder | None = None,
    seed_demo: bool | None = None,
) -> FastAPI:
    cfg = settings or Settings.from_env()
    if seed_demo is None:
        seed_demo = cfg.environment.lower() != "production"
    setup_logging()

    emb = embedder or get_embedder(cfg)
    engine = make_async_engine(cfg.database_url)
    session_factory = make_async_session_factory(engine)
    redis_svc = RedisService(cfg.redis_url)
    qdrant_svc = QdrantVibeService(cfg, emb)
    ws_manager = ConnectionManager()
    audit_log = AuditLog.from_settings(cfg)
    vibe_engine = VibeMultiAgentEngine(cfg, audit_log=audit_log)

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        log.info(
            "Starting %s (env=%s, llm=%s, qdrant=%s)",
            cfg.app_name,
            cfg.environment,
            cfg.llm_provider,
            cfg.qdrant_url,
        )
        await redis_svc.connect()
        # Production schemas are managed by Alembic before startup.
        if cfg.environment.lower() != "production":
            async with engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
                await conn.run_sync(ensure_v3_columns)
        if seed_demo:
            async with session_factory() as session:
                viewer_id = await ensure_seeded(session)
                application.state.default_demo_user_id = viewer_id
                indexed = await sync_all_profiles_to_qdrant(session, qdrant_svc)
                await redis_svc.mark_online(viewer_id)
                for online_uid in (
                    "usr_maya",
                    "usr_elena",
                    "usr_camila",
                    "usr_bianca",
                    "usr_mina",
                    "usr_naomi",
                    "usr_sofia",
                    "usr_chloe",
                    "usr_zara",
                    "usr_priya",
                    "usr_ava",
                    "usr_hana",
                ):
                    await redis_svc.mark_online(online_uid)
                log.info("Seeded demo data & indexed %d profiles into Qdrant", indexed)
        yield
        await redis_svc.close()
        await engine.dispose()
        log.info("Shutting down %s", cfg.app_name)

    application = FastAPI(
        title=cfg.app_name,
        version="3.0.0",
        description="Roxa 3.0 — Voice-First AI Social & Dating App with Dual-Vector Vibe Matching",
        lifespan=lifespan,
    )
    application.state.settings = cfg
    application.state.embedder = emb
    application.state.engine = engine
    application.state.session_factory = session_factory
    application.state.redis = redis_svc
    application.state.qdrant = qdrant_svc
    application.state.ws_manager = ws_manager
    application.state.audit_log = audit_log
    application.state.vibe_engine = vibe_engine
    application.state.moderate_text_fn = vibe_engine.moderate_text
    application.state.default_demo_user_id = DEMO_VIEWER_ID if seed_demo else None

    application.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origin_list,
        allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$|^capacitor://localhost$|^ionic://localhost$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.middleware("http")
    async def redis_rate_limit_middleware(request: Request, call_next):
        if request.url.path in ("/health", "/api/v1/health", "/healthz", "/readyz", "/metrics"):
            return await call_next(request)
        client_host = request.client.host if request.client else "local"
        allowed, _count = await redis_svc.allow_request(
            client_host, limit_per_min=cfg.rate_limit_per_min
        )
        if not allowed:
            metrics.rejections.inc()
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Try again shortly."},
                headers={"Retry-After": "60"},
            )
        return await call_next(request)

    @application.middleware("http")
    async def measure_http(request: Request, call_next):
        start = perf_counter()
        status = 500
        try:
            response = await call_next(request)
            status = response.status_code
            return response
        finally:
            route = getattr(request.scope.get("route"), "path", "unmatched")
            method = request.method if request.method in {"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"} else "OTHER"
            metrics.http_requests.labels(method=method, route=route, status=str(status)).inc()
            metrics.http_latency.labels(method=method, route=route).observe(perf_counter() - start)

    setup_opentelemetry(application, cfg)

    @application.get("/metrics", include_in_schema=False)
    async def prometheus_metrics():
        return Response(generate_latest(metrics.registry), headers={"Content-Type": CONTENT_TYPE_LATEST})

    @application.get("/healthz", tags=["system"])
    async def liveness():
        return {"status": "ok"}

    @application.get("/readyz", tags=["system"])
    async def readiness():
        async def check_database():
            async with engine.connect() as conn:
                await conn.execute(text("SELECT 1"))

        try:
            await asyncio.wait_for(check_database(), timeout=3)
            if (cfg.environment.lower() == "production"
                    and cfg.qdrant_url not in ("", ":memory:")
                    and qdrant_svc.is_in_memory):
                raise RuntimeError("Configured Qdrant is unavailable")
            if not qdrant_svc.is_in_memory:
                await asyncio.wait_for(asyncio.to_thread(qdrant_svc.client.get_collections), timeout=3)
        except Exception:
            return JSONResponse(status_code=503, content={"status": "not_ready"})
        return {"status": "ready"}

    @application.get("/health", response_model=HealthResponse, tags=["system"])
    @application.get(
        "/api/v1/health", response_model=HealthResponse, tags=["system"]
    )
    async def health() -> HealthResponse:
        chain = [p.name for p in provider_chain(cfg)]
        return HealthResponse(
            status="ok",
            service=cfg.app_name,
            environment=cfg.environment,
            llm_provider=cfg.llm_provider,
            llm_chain=chain,
            qdrant_collection=cfg.qdrant_collection,
            qdrant_mode="memory" if qdrant_svc.is_in_memory else "remote",
            redis_live=redis_svc.is_live_redis,
        )

    application.include_router(auth_profiles.router)
    application.include_router(onboarding.router)
    application.include_router(feed.router)
    application.include_router(matches.router)
    application.include_router(chat.router)
    application.include_router(ai.router)
    application.include_router(observability.router)
    application.include_router(safety.router)
    application.include_router(scheduling.router)
    application.include_router(calls.router)
    application.include_router(compatibility.router)
    application.include_router(social.router)
    application.include_router(monetization.router)
    application.include_router(sandbox.router)

    return application


app = create_app()
