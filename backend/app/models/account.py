"""Account model: minimal durable identity."""
from datetime import datetime
from uuid import uuid4

from sqlalchemy import String, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, utc_now


class Account(Base):
    """User account (minimal: id, email or idp_sub, created_at)."""

    __tablename__ = "accounts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)  # None if OAuth-only
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    # TODO: OAuth/IdP integration — add idp_sub, idp_provider when adding IdP
