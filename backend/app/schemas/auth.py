"""Auth request/response schemas."""
from pydantic import BaseModel, EmailStr


class LoginRequest(BaseModel):
    """Login with email + password (MVP; no OAuth yet)."""
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    """Access token returned after login."""
    access_token: str
    token_type: str = "bearer"
