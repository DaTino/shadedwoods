"""Aggregate all v1 API routes."""
from fastapi import APIRouter

from app.api.v1 import auth, games, health, reports

router = APIRouter()
router.include_router(health.router)
router.include_router(auth.router)
router.include_router(reports.router)
router.include_router(games.router)
