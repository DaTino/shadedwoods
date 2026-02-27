"""Auth service: lookup/create account, issue token."""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token, hash_password, verify_password
from app.models.account import Account


# TODO: OAuth/IdP integration.


async def get_account_by_email(db: AsyncSession, email: str) -> Account | None:
    """Return account by email or None."""
    result = await db.execute(select(Account).where(Account.email == email))
    return result.scalar_one_or_none()


async def create_account(db: AsyncSession, email: str, password: str) -> Account:
    """Create a new account with hashed password."""
    account = Account(email=email, password_hash=hash_password(password))
    db.add(account)
    await db.flush()
    await db.refresh(account)
    return account


async def authenticate_user(db: AsyncSession, email: str, password: str) -> Account | None:
    """Verify credentials; return account if valid, else None."""
    account = await get_account_by_email(db, email)
    if account is None or account.password_hash is None:
        return None
    if not verify_password(password, account.password_hash):
        return None
    return account


def create_token_for_account(account: Account) -> str:
    """Create JWT with account id as subject."""
    return create_access_token(account.id)
