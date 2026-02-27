"""Session / current user response."""
from pydantic import BaseModel


class SessionUser(BaseModel):
    """Current user info from GET /me."""
    id: str
    email: str

    class Config:
        from_attributes = True
