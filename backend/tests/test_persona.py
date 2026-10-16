"""Persona name generator."""
from app.services.persona_service import generate_shade_name


def test_generate_shade_name_is_two_capitalized_words():
    for _ in range(50):
        words = generate_shade_name().split(" ")
        assert len(words) == 2
        assert all(w[:1].isupper() for w in words)


def test_generate_shade_name_varies():
    assert len({generate_shade_name() for _ in range(50)}) > 10
