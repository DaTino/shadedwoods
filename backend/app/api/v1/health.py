"""Health check endpoint."""
from fastapi import APIRouter

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> dict:
    """Simple health check for load balancers and dev."""
    return {"status": "ok"}
