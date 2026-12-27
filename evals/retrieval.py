"""Offline ranking regression checks using the production retrieval pipeline.

The small labeled corpus tests deterministic integration, not model quality.
Qdrant runs in memory and the embedder and cross-encoder use local fakes.
"""
from __future__ import annotations

from typing import Any

from app.core.config import Settings
from app.services.embeddings import FakeEmbedder
from app.services.qdrant_service import QdrantVibeService
from app.services.rerank import FakeCrossEncoderReranker

# Profile text doubles as the indexed document. Labels are independent of scores.
PROFILES = {
    "p01": "Ceramics studio pottery glazing hand thrown clay workshops",
    "p02": "Pottery and ceramics hand building clay sculpture",
    "p03": "Film photography 35mm darkroom street portraits",
    "p04": "Analog film photography darkroom printing and portraits",
    "p05": "Bouldering climbing gym outdoor crags weekend routes",
    "p06": "Bouldering climbing partners indoor routes and chalk",
    "p07": "Vinyl DJ house music listening bars record collecting",
    "p08": "House music vinyl DJ sets collecting rare records",
    "p09": "Korean barbecue KBBQ food markets spicy noodles",
    "p10": "KBBQ Korean barbecue cooking noodles and food tours",
    "p11": "Urban gardening native plants seed swapping compost",
    "p12": "Botanical illustration watercolor plants and gardens",
    "p13": "Architecture city planning buildings and design",
    "p14": "Board games tabletop strategy chess nights",
    "p15": "Trail running marathon training hiking mountains",
    "p16": "Live jazz piano concerts improvisation music",
}
QUERIES = [
    ("ceramics pottery clay studio", {"p01", "p02"}),
    ("analog film photography darkroom", {"p03", "p04"}),
    ("bouldering climbing gym routes", {"p05", "p06"}),
    ("house music vinyl DJ records", {"p07", "p08"}),
    ("KBBQ Korean barbecue noodles", {"p09", "p10"}),
    ("gardening plants compost seeds", {"p11"}),
    ("watercolor botanical illustration", {"p12"}),
    ("tabletop board games chess", {"p14"}),
]

MIN_RECALL_AT_5 = 0.90
MIN_MRR = 0.70


def evaluate_retrieval() -> dict[str, Any]:
    settings = Settings(
        qdrant_url=":memory:",
        use_fake_embeddings=True,
        rerank_enabled=True,
        trace_enabled=False,
    )
    service = QdrantVibeService(
        settings, FakeEmbedder(settings.embedding_dim), FakeCrossEncoderReranker()
    )
    rows = []
    try:
        for uid, document in PROFILES.items():
            service.upsert_profile(
                user_id=uid, city="San Francisco", current_mode="both",
                vibe_tags=[], document=document, desired_document=document,
            )
        for query, relevant in QUERIES:
            hits = service.search_profiles(viewer_id="viewer", query_text=query, top_k=5)
            ids = [hit.user_id for hit in hits]
            recall = len(set(ids) & relevant) / len(relevant)
            reciprocal_rank = next(
                (1 / rank for rank, uid in enumerate(ids, start=1) if uid in relevant),
                0.0,
            )
            rows.append({
                "query": query, "relevant": sorted(relevant), "ranked": ids,
                "recall_at_5": recall, "reciprocal_rank": reciprocal_rank,
            })
    finally:
        service.client.close()
    recall = sum(row["recall_at_5"] for row in rows) / len(rows)
    mrr = sum(row["reciprocal_rank"] for row in rows) / len(rows)
    return {
        "n": len(rows), "recall_at_5": recall, "mrr": mrr,
        "gate_pass": recall >= MIN_RECALL_AT_5 and mrr >= MIN_MRR,
        "queries": rows,
    }
