"""The built frontend, served from the same address as the API, so one service is the whole app."""
import mimetypes
from pathlib import Path

from fastapi import FastAPI
from starlette.exceptions import HTTPException
from starlette.middleware.gzip import GZipMiddleware
from starlette.staticfiles import StaticFiles

FOREVER = "public, max-age=31536000, immutable"

# small images (python:slim) don't know these, and would send them as plain text
for kind, ending in (("audio/ogg", ".ogg"), ("audio/flac", ".flac"), ("image/webp", ".webp")):
    mimetypes.add_type(kind, ending)


class Assets(StaticFiles):
    """Scripts and styles: their names change whenever they do, so browsers may keep them for good."""

    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        response.headers["Cache-Control"] = FOREVER
        return response


class Page(StaticFiles):
    """Everything else in the build. Addresses inside the app (/login) get the page itself, which
    browsers check for a newer version each time; a missing file or API route stays a 404."""

    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope) if path != "." else await self._index(scope)
        except HTTPException as missing:
            parts = Path(path).parts
            if missing.status_code != 404 or Path(path).suffix or parts[0] in ("api", "ws"):
                raise
            return await self._index(scope)

    async def _index(self, scope):
        response = await super().get_response("index.html", scope)
        response.headers["Cache-Control"] = "no-cache"
        return response


def serve_page(app: FastAPI, directory: str) -> None:
    """Call last: it answers whatever no other route did."""
    root = Path(directory)
    app.mount("/assets", GZipMiddleware(Assets(directory=root / "assets"), minimum_size=1000))
    app.mount("/", Page(directory=root))
