"""Create tables on startup (no Alembic for MVP)."""
from app.models.base import Base
from app.models import Account, Report  # noqa: F401 - register with Base.metadata
from app.db.session import async_engine


async def init_db() -> None:
    """Create all tables. Safe to call if they already exist."""
    async with async_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
