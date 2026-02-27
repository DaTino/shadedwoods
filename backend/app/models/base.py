"""Base model and shared columns."""
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from datetime import datetime, timezone


class Base(DeclarativeBase):
    """Declarative base for all models."""
    pass


def utc_now() -> datetime:
    return datetime.now(timezone.utc)
