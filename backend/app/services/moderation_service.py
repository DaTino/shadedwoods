"""Minimal Moderation & Trust: trust tier and allow_message. No Fog/scoring in MVP."""
# TODO: behavior scoring, Fog, reports.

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
