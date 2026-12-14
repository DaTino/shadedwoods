"""Auth service: lookup/create account, issue token."""
import asyncio
import hmac

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import create_access_token, hash_password, verify_password
from app.models.account import Account

MIN_PASSWORD_LENGTH = 8
_nobody: str | None = None  # a hash no password matches, checked when there's no such account


# TODO: OAuth/IdP integration.


def normalize_email(email: str) -> str:
    return email.strip().lower()


def invite_accepted(code: str) -> bool:
    """Is this the invite code (or is none needed)? Capitals and stray spaces don't matter."""
    if not settings.invite_only:
        return True
    return hmac.compare_digest(code.strip().casefold().encode(), settings.invite_code.casefold().encode())


async def get_account_by_email(db: AsyncSession, email: str) -> Account | None:
    """Return account by email (case-insensitive) or None."""
    result = await db.execute(select(Account).where(func.lower(Account.email) == normalize_email(email)))
    return result.scalar_one_or_none()


# Hashing a password takes a good part of a second by design, so it's done off the event loop: one
# person signing in mustn't hold up everyone's chat and games.


async def create_account(db: AsyncSession, email: str, password: str) -> Account:
    """Create a new account with hashed password."""
    account = Account(email=normalize_email(email), password_hash=await asyncio.to_thread(hash_password, password))
    db.add(account)
    await db.flush()
    await db.refresh(account)
    return account


async def set_password(db: AsyncSession, account: Account, password: str) -> None:
    account.password_hash = await asyncio.to_thread(hash_password, password)
    await db.flush()


async def authenticate_user(db: AsyncSession, email: str, password: str) -> Account | None:
    """Verify credentials; return account if valid, else None. Takes as long either way, so the time
    it takes doesn't tell anyone whether the email has an account."""
    global _nobody
    account = await get_account_by_email(db, email)
    known = account.password_hash if account else None
    if known is None and _nobody is None:
        _nobody = await asyncio.to_thread(hash_password, "nobody")
    matches = await asyncio.to_thread(verify_password, password, known or _nobody)
    return account if known and matches else None


def create_token_for_account(account: Account) -> str:
    """Create JWT with account id as subject."""
    return create_access_token(account.id)
