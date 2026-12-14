"""FastAPI app: lifespan, routers, WebSocket.

Run with uvicorn:
  uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
Or from backend dir:
  python -m app.main
"""
import logging
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI

from app.api.v1.router import router as api_v1_router
from app.core.config import DEFAULT_SECRET_KEY, settings
from app.db.init_db import init_db
from app.db.session import async_engine
from app.redis_client.client import close_redis
from app.services import presence_service
from app.web import serve_page
from app.ws import games

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create DB tables and clear stale presence on startup; close DB and Redis on shutdown."""
    if problems := settings.problems():
        raise RuntimeError("Not ready to be hosted: " + "; ".join(problems) + ". See docs/hosting.md.")
    if settings.secret_key == DEFAULT_SECRET_KEY:
        logger.warning("SECRET_KEY is the built-in default; set a real one outside local dev.")
    await init_db()
    await presence_service.reset_all()
    games.reset()
    yield
    await async_engine.dispose()
    await close_redis()


app = FastAPI(
    title=settings.app_name,
    lifespan=lifespan,
    # the interactive API docs are for development
    **({"docs_url": None, "redoc_url": None, "openapi_url": None} if settings.production else {}),
)

app.include_router(api_v1_router, prefix="/api/v1")

from app.ws.gateway import ws_router  # noqa: E402
app.include_router(ws_router, tags=["ws"])

if settings.static_dir:
    serve_page(app, settings.static_dir)


if __name__ == "__main__":
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
    )
