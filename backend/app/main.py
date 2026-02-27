"""FastAPI app: lifespan, routers, WebSocket.

Run with uvicorn:
  uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
Or from backend dir:
  python -m app.main
"""
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI

from app.api.v1.router import router as api_v1_router
from app.core.config import settings
from app.db.init_db import init_db
from app.db.session import async_engine
from app.redis_client.client import get_redis, close_redis


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create DB tables and Redis connection on startup; close on shutdown."""
    await init_db()
    yield
    await async_engine.dispose()
    await close_redis()


app = FastAPI(
    title=settings.app_name,
    lifespan=lifespan,
)

app.include_router(api_v1_router, prefix="/api/v1")

from app.ws.gateway import ws_router  # noqa: E402
app.include_router(ws_router, tags=["ws"])


if __name__ == "__main__":
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
    )
