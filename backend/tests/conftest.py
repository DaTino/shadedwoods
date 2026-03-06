"""Pytest fixtures (e.g. test client with lifespan, db)."""
import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client():
    """HTTP and WebSocket test client. Lifespan runs for the duration of the context."""
    with TestClient(app) as c:
        yield c
