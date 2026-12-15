"""Moderation & Trust: trust tier, allow_message, shade ownership, blocks and reports.

Behaviour moderation, not belief moderation: report reasons name conduct and nothing here
scores what a message says.
"""
# TODO: behavior scoring, Fog.
from __future__ import annotations

from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.base import utc_now
from app.models.report import Report
from app.redis_client.client import get_redis
from app.services import presence_service

# Trust tiers for MVP: "new" (default) and "known". No persistence of tier yet.
TRUST_TIER_NEW = "new"
TRUST_TIER_KNOWN = "known"


def get_trust_tier(shade_id: str) -> str:
    """Return trust tier for shade. MVP: everyone is 'new' (or we could use 'known' for all)."""
    # MVP: no Redis/DB lookup; treat all as "new" for strict defaults
    return TRUST_TIER_NEW


def allow_message(shade_id: str, text: str) -> tuple[bool, str | None]:
    """
    Check if this message is allowed for this shade (e.g. no links for new).
    Returns (allowed, error_message). error_message is None if allowed.
    """
    tier = get_trust_tier(shade_id)
    if tier == TRUST_TIER_NEW:
        # No links for new shades
        if "http://" in text or "https://" in text or "www." in text.lower():
            return False, "Links aren't allowed for new shades."
    return True, None


# ---- Shade ownership (server-only) ----
# shade_account:{shade_id} -> account_id, so blocks and reports reach the person behind an
# ephemeral shade. Never sent to clients. The WS gateway binds it on connect and refreshes it
# with presence; after disconnect it lingers only while that shade's words can still be on
# screen (chat_service keeps the room buffer for RECENT_MESSAGE_TTL_SECONDS = 200).
SHADE_ACCOUNT_TTL_SECONDS = presence_service.PRESENCE_TTL_SECONDS
SHADE_ACCOUNT_LINGER_SECONDS = 200


def _shade_account_key(shade_id: str) -> str:
    return f"shade_account:{shade_id}"


async def bind_shade(shade_id: str, account_id: str) -> None:
    redis = await get_redis()
    await redis.set(_shade_account_key(shade_id), account_id, ex=SHADE_ACCOUNT_TTL_SECONDS)


async def touch_shade(shade_id: str) -> None:
    redis = await get_redis()
    await redis.expire(_shade_account_key(shade_id), SHADE_ACCOUNT_TTL_SECONDS)


async def release_shade(shade_id: str) -> None:
    """The shade's socket closed: keep the binding just long enough to act on what it said."""
    redis = await get_redis()
    await redis.expire(_shade_account_key(shade_id), SHADE_ACCOUNT_LINGER_SECONDS)


async def get_shade_accounts(shade_ids: list[str]) -> dict[str, str]:
    """Return {shade_id: account_id} for the shades that are still bound."""
    if not shade_ids:
        return {}
    redis = await get_redis()
    accounts = await redis.mget([_shade_account_key(sid) for sid in shade_ids])
    return {sid: account for sid, account in zip(shade_ids, accounts) if account}


# ---- Blocks ----
# A block lives on the blocker's connection only (see ws.handlers): it is keyed by account so a
# blocked person can't step around it by reconnecting as a new shade, and it is never stored.

async def resolve_block(blocker_account_id: str, shade_id: str) -> tuple[str | None, str | None]:
    """Return (account_id to block, error_message)."""
    account_id = (await get_shade_accounts([shade_id])).get(shade_id)
    if account_id is None:
        return None, "That shade has already drifted away."
    if account_id == blocker_account_id:
        return None, "You can't block yourself."
    # TODO: feed blocks into behaviour scoring (many distinct blockers -> friction / Fog).
    return account_id, None


# ---- Reports ----
REPORT_EXCERPT_MAX_MESSAGES = 10
REPORT_DEDUPE_WINDOW = timedelta(minutes=10)
REPORTS_PER_HOUR = 10


class ReportRejected(Exception):
    """A report that can't be filed. code: not_here, shade_not_found, self_report, too_many_reports."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


async def file_report(
    db: AsyncSession,
    reporter_account_id: str,
    room_id: str,
    shade_id: str,
    reason: str,
    room_messages: list[dict],
    met_on_road: bool | None = None,
) -> tuple[Report, bool]:
    """Record a report about shade_id in room_id. Returns (report, created).

    The reporter must have a shade in the room; the reported shade must be there too or have
    spoken there recently. room_messages is the room's recent buffer; only the reported shade's
    own lines are kept as the excerpt. A repeat report about the same person within
    REPORT_DEDUPE_WINDOW returns the earlier one instead of filing another.

    met_on_road: a report from the road (not a clearing) says whether the reporter met the shade close
    by out there lately. Nothing is said on the road but set greetings, so there's no excerpt.
    """
    if met_on_road is not None:
        if not met_on_road:
            raise ReportRejected("not_here", "You can only report shades you've met on the road just now.")
        reported_account_id = (await get_shade_accounts([shade_id])).get(shade_id)
        excerpt: list[dict] = []
        if reported_account_id is None:
            raise ReportRejected("shade_not_found", "That shade has already drifted away.")
    else:
        present = [p["shade_id"] for p in await presence_service.get_presence(room_id)]
        accounts = await get_shade_accounts(list(dict.fromkeys([*present, shade_id])))
        if not any(accounts.get(sid) == reporter_account_id for sid in present):
            raise ReportRejected("not_here", "You can only report shades in the clearing you're in.")

        reported_account_id = accounts.get(shade_id)
        excerpt = [
            {"text": m["text"], "ts": m["ts"]} for m in room_messages if m.get("shade_id") == shade_id
        ][-REPORT_EXCERPT_MAX_MESSAGES:]
        if reported_account_id is None or (shade_id not in present and not excerpt):
            raise ReportRejected("shade_not_found", "That shade has already drifted away.")
    if reported_account_id == reporter_account_id:
        raise ReportRejected("self_report", "You can't report yourself.")

    now = utc_now()
    earlier = await db.scalar(
        select(Report)
        .where(
            Report.reporter_account_id == reporter_account_id,
            Report.reported_account_id == reported_account_id,
            Report.created_at > now - REPORT_DEDUPE_WINDOW,
        )
        .order_by(Report.created_at.desc())
        .limit(1)
    )
    if earlier is not None:
        return earlier, False

    recent_count = await db.scalar(
        select(func.count())
        .select_from(Report)
        .where(Report.reporter_account_id == reporter_account_id, Report.created_at > now - timedelta(hours=1))
    )
    if recent_count >= REPORTS_PER_HOUR:
        raise ReportRejected("too_many_reports", "You've sent a lot of reports. Please wait a while.")

    report = Report(
        reporter_account_id=reporter_account_id,
        reported_account_id=reported_account_id,
        room_id=room_id,
        reason=reason,
        excerpt=excerpt,
        created_at=now,
    )
    db.add(report)
    await db.flush()
    # TODO: feed reports into behaviour scoring and a review queue.
    return report, True
