"""Exercise the revision graph and compare the migrated schema with ORM metadata."""
from pathlib import Path

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect

from app.core.db import Base, normalize_database_url
from app.models import entities  # noqa: F401
from app.models import platform  # noqa: F401


def test_migration_round_trip(tmp_path):
    cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    script = ScriptDirectory.from_config(cfg)
    assert script.get_heads() == ["0002"]
    engine = create_engine(f"sqlite:///{tmp_path / 'migration.db'}")
    try:
        with engine.begin() as conn:
            cfg.attributes["connection"] = conn
            command.upgrade(cfg, "head")
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
            command.downgrade(cfg, "base")
            assert set(inspect(conn).get_table_names()) <= {"alembic_version"}
            command.upgrade(cfg, "head")
            assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
    finally:
        engine.dispose()


def test_platform_postgres_urls():
    assert normalize_database_url("postgres://db/example") == "postgresql+psycopg://db/example"
    assert normalize_database_url("postgresql://db/example") == "postgresql+psycopg://db/example"
    assert normalize_database_url("sqlite+aiosqlite:///local") == "sqlite+aiosqlite:///local"
