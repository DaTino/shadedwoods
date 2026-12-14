"""Auth routes: entry, signup, login, logout, me."""
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.session import get_db
from app.schemas.auth import EntryResponse, LoginRequest, SignupRequest, TokenResponse
from app.schemas.session import SessionUser
from app.services import attempts
from app.services.auth_service import (
    MIN_PASSWORD_LENGTH,
    authenticate_user,
    create_account,
    create_token_for_account,
    get_account_by_email,
    invite_accepted,
    normalize_email,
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


def _address(request: Request) -> str:
    """Where a visitor is calling from, as told by the host's proxy (if there is one)."""
    told = request.headers.get(settings.client_ip_header, "") if settings.client_ip_header else ""
    # a list grows as it passes through proxies: the last entry is the one our own proxy added
    return told.split(",")[-1].strip() or (request.client.host if request.client else "unknown")


async def _begin_attempt(email: str, address: str) -> None:
    try:
        await attempts.begin(email, address)
    except attempts.TooManyAttempts as too_many:
        raise HTTPException(
            status_code=429,
            detail="Too many tries. Rest a few minutes, then try again.",
            headers={"Retry-After": str(too_many.retry_after)},
        )


async def _new_account(db: AsyncSession, email: str, password: str) -> Account:
    if len(password) < MIN_PASSWORD_LENGTH:
        raise HTTPException(status_code=422, detail=f"Choose a password of at least {MIN_PASSWORD_LENGTH} characters.")
    try:
        return await create_account(db, email, password)
    except IntegrityError:  # someone else took it this very moment
        raise HTTPException(status_code=409, detail="There's already an account with that email. Sign in instead.")


@router.get("/entry", response_model=EntryResponse)
async def entry():
    """How to get in: with an invite, or (in local dev) with any new email and password."""
    return EntryResponse(invite_only=settings.invite_only)


@router.post("/signup", response_model=TokenResponse, status_code=201)
async def signup(body: SignupRequest, request: Request, db: AsyncSession = Depends(get_db)):
    """Create an account, with the invite code if one is needed."""
    email, address = normalize_email(body.email), _address(request)
    await _begin_attempt(email, address)
    if not invite_accepted(body.invite):
        raise HTTPException(status_code=403, detail="That invite code isn't right.")
    if await get_account_by_email(db, email):
        raise HTTPException(status_code=409, detail="There's already an account with that email. Sign in instead.")
    account = await _new_account(db, email, body.password)
    await db.commit()  # stored before the token goes out, so it works the moment it arrives
    await attempts.succeeded(email, address)
    return TokenResponse(access_token=create_token_for_account(account))


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, request: Request, db: AsyncSession = Depends(get_db)):
    """Login with email/password. Without invites (local dev), a new email creates its account."""
    email, address = normalize_email(body.email), _address(request)
    await _begin_attempt(email, address)
    account = await authenticate_user(db, email=email, password=body.password)
    if account is None:
        # the same answer whether or not the email has an account
        if settings.invite_only or await get_account_by_email(db, email):
            raise HTTPException(status_code=401, detail="Invalid email or password")
        account = await _new_account(db, email, body.password)
        await db.commit()
    await attempts.succeeded(email, address)
    return TokenResponse(access_token=create_token_for_account(account))


@router.get("/me", response_model=SessionUser)
async def me(account: Account = Depends(get_current_account)):
    """Return current user from token."""
    return SessionUser(id=account.id, email=account.email)


@router.post("/logout")
async def logout():
    """MVP: stateless JWT; client should discard token. No server-side session."""
    return {"message": "OK"}
