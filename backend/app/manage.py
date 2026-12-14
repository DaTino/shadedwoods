"""Looking after a running Shaded Woods, from a shell with its settings (see docs/hosting.md).

  python -m app.manage set-password EMAIL   give someone a new password (asks for it)
  python -m app.manage reports              the latest conduct reports, newest first
"""
import argparse
import asyncio
import getpass
import sys

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.db.session import AsyncSessionLocal, async_engine
from app.models.account import Account
from app.models.report import Report
from app.services.auth_service import MIN_PASSWORD_LENGTH, get_account_by_email, set_password

LATEST_REPORTS = 50


async def reset_password(db: AsyncSession, email: str, password: str) -> str:
    """Returns what to tell whoever asked. Raises ValueError if it can't be done."""
    if len(password) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"Choose a password of at least {MIN_PASSWORD_LENGTH} characters.")
    account = await get_account_by_email(db, email)
    if account is None:
        raise ValueError(f"No account for {email}.")
    await set_password(db, account, password)
    await db.commit()
    return f"New password set for {account.email}."


async def latest_reports(db: AsyncSession) -> list[str]:
    reporter, reported = aliased(Account), aliased(Account)
    rows = await db.execute(
        select(Report, reporter.email, reported.email)
        .join(reporter, reporter.id == Report.reporter_account_id)
        .join(reported, reported.id == Report.reported_account_id)
        .order_by(Report.created_at.desc())
        .limit(LATEST_REPORTS)
    )
    out = []
    for report, by, about in rows:
        out.append(f"{report.created_at:%Y-%m-%d %H:%M} UTC  {report.reason}  in {report.room_id}: {about} (reported by {by})")
        out.extend(f"    {line['text']}" for line in report.excerpt)
    return out


async def _run(args: argparse.Namespace, password: str | None) -> list[str]:
    try:
        async with AsyncSessionLocal() as db:
            if args.command == "set-password":
                return [await reset_password(db, args.email, password)]
            return await latest_reports(db) or ["No reports."]
    finally:
        await async_engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.manage", description="Look after a running Shaded Woods.")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("set-password", help="give someone a new password").add_argument("email")
    commands.add_parser("reports", help="the latest conduct reports")
    args = parser.parse_args()
    password = getpass.getpass("New password: ") if args.command == "set-password" else None
    try:
        print("\n".join(asyncio.run(_run(args, password))))
    except ValueError as problem:
        sys.exit(str(problem))


if __name__ == "__main__":
    main()
