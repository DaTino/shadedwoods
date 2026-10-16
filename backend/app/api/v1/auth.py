"""Auth routes: login, logout, me."""
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.schemas.auth import LoginRequest, TokenResponse
from app.schemas.session import SessionUser
from app.services.auth_service import (
    authenticate_user,
    create_account,
    create_token_for_account,
    get_account_by_email,
)
from app.core.security import decode_access_token
from app.models.account import Account

router = APIRouter(prefix="/auth", tags=["auth"])
security = HTTPBearer(auto_error=False)


async def get_current_account(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> Account:
    """Dependency: require valid Bearer token and return account."""
    if credentials is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    payload = decode_access_token(credentials.credentials)
    if payload is None:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    account_id = payload.get("sub")
    if not account_id:
        raise HTTPException(status_code=401, detail="Invalid token")
    result = await db.execute(select(Account).where(Account.id == account_id))
    account = result.scalar_one_or_none()
    if account is None:
        raise HTTPException(status_code=401, detail="Account not found")
    return account


@router.post("/login", response_model=TokenResponse)
async def login(request: LoginRequest, db: AsyncSession = Depends(get_db)):
    """Login with email/password. Creates account if new (MVP: no signup flow)."""
    account = await authenticate_user(db, email=request.email, password=request.password)
    if account is None:
        # MVP: auto-create account on first "login" with that email (treat as signup)
        account = await get_account_by_email(db, request.email)
        if account is None:
            account = await create_account(db, request.email, request.password)
        else:
            raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_token_for_account(account)
    return TokenResponse(access_token=token)


@router.get("/me", response_model=SessionUser)
async def me(account: Account = Depends(get_current_account)):
    """Return current user from token."""
    return SessionUser(id=account.id, email=account.email)


@router.post("/logout")
async def logout():
    """MVP: stateless JWT; client should discard token. No server-side session."""
    return {"message": "OK"}
