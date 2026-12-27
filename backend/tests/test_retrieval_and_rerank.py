from app.core.config import Settings
from app.services.bm25 import BM25, reciprocal_rank_fusion
from app.services.embeddings import FakeEmbedder
from app.services.qdrant_service import QdrantVibeService
from app.services.rerank import FakeCrossEncoderReranker


def service():
    cfg = Settings(qdrant_url=":memory:", use_fake_embeddings=True, rerank_enabled=True)
    return QdrantVibeService(cfg, FakeEmbedder())


def test_bm25_and_rank_fusion():
    scores = BM25(["vinyl ceramics", "hiking trails", "vinyl records"]).scores("vinyl")
    assert scores[0] > 0 and scores[1] == 0 and scores[2] > 0
    fused = reciprocal_rank_fusion(["a", "b"], ["b", "c"])
    assert fused["b"] > fused["a"] > fused["c"]
    assert BM25([]).scores("vinyl") == []


def test_empty_collection_and_bounded_search():
    svc = service()
    try:
        assert svc.search_profiles(viewer_id="viewer", query_text="vinyl", top_k=5) == []
        assert svc.search_profiles(viewer_id="viewer", query_text="vinyl", top_k=0) == []
        assert svc.search_bidirectional_slate(viewer_id="viewer", viewer_actual_doc="a",
                                              viewer_desired_doc="b", slate_size=0) == []
        for uid, doc in [("one", "vinyl ceramics"), ("two", "hiking trails")]:
            svc.upsert_profile(user_id=uid, city="SF", current_mode="both", vibe_tags=[],
                               document=doc, desired_document=doc)
        hits = svc.search_profiles(viewer_id="viewer", query_text="vinyl ceramics", top_k=1)
        assert len(hits) == 1 and hits[0].user_id == "one"
        assert svc.search_profiles(viewer_id="one", query_text="vinyl", top_k=5)[0].user_id == "two"
    finally:
        svc.client.close()


def test_fake_reranker_deterministic_and_empty():
    reranker = FakeCrossEncoderReranker()
    assert reranker.score("vinyl", []) == []
    scores = reranker.score("vinyl", ["vinyl records", "hiking trails"])
    assert scores[0] > scores[1]
