"""Application settings loaded from environment."""
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from redis.asyncio.connection import parse_url as parse_redis_url
from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import ArgumentError

DEFAULT_SECRET_KEY = "change-me-in-production"
# Keys that appear in this repository: fine on your own machine, worthless anywhere else.
PUBLIC_SECRET_KEYS = {DEFAULT_SECRET_KEY, "dev-secret-change-in-production"}
MIN_SECRET_KEY_LENGTH = 32
MIN_INVITE_CODE_LENGTH = 8


def _postgres_address(value: str) -> URL | None:
    """The address, if it's one we can use."""
    try:
        url = make_url(value)
    except (ArgumentError, ValueError):
        return None
    return url if url.get_backend_name() in ("postgres", "postgresql") else None


def _is_redis_address(value: str) -> bool:
    try:
        parse_redis_url(value)
    except ValueError:
        return False
    return "://" in value  # without it ("redis:6379"), the library would quietly use localhost


class Settings(BaseSettings):
    """Settings from env (e.g. .env)."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # App
    app_name: str = "Shaded Woods"
    debug: bool = False
    # "production" (set by the root Dockerfile) refuses to start without real settings: see problems().
    app_env: Literal["development", "production"] = "development"
    # The built frontend, to serve alongside the API. Empty: the page is served elsewhere (Vite, in dev).
    static_dir: str = ""

    # Database
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/shaded_woods"

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # Auth
    secret_key: str = DEFAULT_SECRET_KEY
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24  # 24 hours
    # Needed to create an account. Empty: anyone can (the first login with a new email creates it).
    invite_code: str = ""
    # The header the host's proxy puts the visitor's address in (Railway: X-Real-IP). Only set this
    # behind a proxy that always sets it itself, or visitors could claim to be anyone.
    client_ip_header: str = ""

    @field_validator("database_url")
    @classmethod
    def _async_database_url(cls, value: str) -> str:
        """Hosts hand out postgres:// addresses; SQLAlchemy needs to be told to use asyncpg."""
        url = _postgres_address(value)
        if url is None:
            return value  # problems() says so
        if url.drivername in ("postgres", "postgresql"):
            url = url.set(drivername="postgresql+asyncpg")
        query = dict(url.query)
        if "sslmode" in query:  # libpq's name for it; asyncpg calls it ssl
            query["ssl"] = query.pop("sslmode")
        query.pop("channel_binding", None)
        return url.set(query=query).render_as_string(hide_password=False)

    @field_validator("invite_code")
    @classmethod
    def _tidy_invite_code(cls, value: str) -> str:
        return value.strip()

    @property
    def production(self) -> bool:
        return self.app_env == "production"

    @property
    def invite_only(self) -> bool:
        return bool(self.invite_code)

    def problems(self) -> list[str]:
        """What must be put right before this can start (never quoting a value)."""
        out = []
        for name, kind, usable in (
            ("DATABASE_URL", "Postgres", _postgres_address(self.database_url) is not None),
            ("REDIS_URL", "Redis", _is_redis_address(self.redis_url)),
        ):
            if self.production and name.lower() not in self.model_fields_set:
                out.append(f"{name} must be set, to the address of your {kind}")
            elif not usable:
                out.append(
                    f"{name} is empty or isn't a {kind} address (if it points at another service, "
                    "check that the service exists and is called that, then set it again)"
                )
        if not self.production:
            return out
        if self.secret_key in PUBLIC_SECRET_KEYS or len(self.secret_key) < MIN_SECRET_KEY_LENGTH:
            out.append(f"SECRET_KEY must be your own random text, at least {MIN_SECRET_KEY_LENGTH} characters")
        if len(self.invite_code) < MIN_INVITE_CODE_LENGTH:
            out.append(f"INVITE_CODE must be set, at least {MIN_INVITE_CODE_LENGTH} characters")
        return out


def load_settings() -> Settings:
    """Read the settings, or stop with a plain list of what's wrong with them."""
    loaded = Settings()
    if problems := loaded.problems():
        lines = "".join(f"\n  - {problem}" for problem in problems)
        raise SystemExit(f"Shaded Woods can't start until these settings are put right:{lines}\nSee docs/hosting.md.")
    return loaded


settings = load_settings()
