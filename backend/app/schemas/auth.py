"""Auth request/response schemas."""
from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    """Login with email + password (MVP; no OAuth yet)."""
    email: EmailStr
    password: str = Field(max_length=200)


class SignupRequest(LoginRequest):
    """A new account. invite is needed when the woods are invite-only (see /auth/entry)."""
    invite: str = Field(default="", max_length=200)


class EntryResponse(BaseModel):
    """What the gate needs to know before you've signed in."""
    invite_only: bool


class TokenResponse(BaseModel):
    """Access token returned after login."""
    access_token: str
    token_type: str = "bearer"
