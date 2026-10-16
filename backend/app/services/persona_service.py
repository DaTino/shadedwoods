"""Ephemeral shade personas: a fresh evocative name per session, never stored durably."""
import secrets

_ADJECTIVES = [
    "Pale", "Ash", "Dim", "Hollow", "Quiet", "Mossy", "Silver", "Dusky", "Faint",
    "Misty", "Amber", "Umber", "Gloam", "Still", "Wan", "Russet", "Hushed", "Low",
    "Drifting", "Lichen", "Smoke", "Cinder", "Fern", "Thorn", "Rain", "Dew", "Frost",
    "Slate", "Ochre", "Willow", "Murk", "Velvet", "Wild", "Lost", "Old", "Small",
]

_NOUNS = [
    "Moth", "Wren", "Owl", "Fox", "Hare", "Newt", "Heron", "Stag", "Badger", "Vole",
    "Lantern", "Ember", "Acorn", "Bramble", "Thistle", "Sparrow", "Raven", "Crow",
    "Toad", "Beetle", "Spore", "Reed", "Brook", "Stone", "Root", "Bough", "Wisp",
    "Ghost", "Candle", "Pine", "Rook", "Shrike", "Lynx", "Marten", "Finch", "Sedge",
]


def generate_shade_name() -> str:
    """Return a random two-word name, e.g. 'Pale Moth'."""
    return f"{secrets.choice(_ADJECTIVES)} {secrets.choice(_NOUNS)}"
