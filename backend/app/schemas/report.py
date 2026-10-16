"""Report request/response schemas."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

# Conduct, not content: every reason names a behaviour. There is deliberately no
# "offensive" or "other" bucket that would invite reporting viewpoints.
ReportReason = Literal["spam", "sexual", "harassment", "following", "threats"]


class ReportCreate(BaseModel):
    """Report a shade in a clearing the reporter is in. The server resolves who is behind it."""

    shade_id: str = Field(min_length=1, max_length=64)
    room_id: str = Field(min_length=1, max_length=64)
    reason: ReportReason


class ReportReceipt(BaseModel):
    """Acknowledgement only; never says anything about the reported account."""

    id: str
    created_at: datetime
