"""Session / current user response."""
from pydantic import BaseModel, ConfigDict


class SessionUser(BaseModel):
    """Current user info from GET /me."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
