"""What changes when the woods are hosted: real settings, and the page served beside the API."""
import os
import subprocess
import sys

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.web import serve_page

GOOD = {
    "app_env": "production",
    "secret_key": "k" * 48,
    "invite_code": "follow-the-lanterns",
    "database_url": "postgresql://u:p@db/woods",
    "redis_url": "redis://default:p@redis:6379",
}


def make(**values) -> Settings:
    return Settings(_env_file=None, **values)


def test_local_dev_needs_no_settings():
    assert make(app_env="development", invite_code="").problems() == []


def test_hosting_needs_a_real_key_and_an_invite_code():
    assert make(**GOOD).problems() == []
    for key in ("change-me-in-production", "dev-secret-change-in-production", "too-short"):
        (problem,) = make(**{**GOOD, "secret_key": key}).problems()
        assert "SECRET_KEY" in problem and key not in problem
    (problem,) = make(**{**GOOD, "invite_code": "  "}).problems()
    assert "INVITE_CODE" in problem


# empty is what a host gives for a link to a service that isn't there
@pytest.mark.parametrize("env", ["production", "development"])
@pytest.mark.parametrize(
    "setting, value",
    [
        ("database_url", ""),
        ("database_url", "${{Postgres.DATABASE_URL}}"),
        ("database_url", "mysql://u:hunter2@db/woods"),
        ("database_url", "postgresql://u:hunter2@db:port/woods"),
        ("redis_url", ""),
        ("redis_url", "${{Redis.REDIS_URL}}"),
        ("redis_url", "redis:6379"),
    ],
)
def test_an_unusable_address_is_named_but_not_quoted(env, setting, value):
    (problem,) = make(**{**GOOD, "app_env": env, setting: value}).problems()
    assert problem.startswith(setting.upper())
    assert "hunter2" not in problem and "${{" not in problem


def test_hosting_needs_both_addresses_set(monkeypatch):
    monkeypatch.delenv("DATABASE_URL")
    monkeypatch.delenv("REDIS_URL")
    given = {name: value for name, value in GOOD.items() if not name.endswith("_url")}
    database, redis = make(**given).problems()
    assert database.startswith("DATABASE_URL must be set") and redis.startswith("REDIS_URL must be set")


def test_it_wont_start_until_they_are_right_and_lists_them_all_at_once():
    bad = {"APP_ENV": "production", "SECRET_KEY": "short", "INVITE_CODE": "", "DATABASE_URL": "", "REDIS_URL": ""}
    run = subprocess.run(
        [sys.executable, "-c", "import app.main"], env={**os.environ, **bad}, capture_output=True, text=True
    )
    assert run.returncode == 1
    for name in ("DATABASE_URL", "REDIS_URL", "SECRET_KEY", "INVITE_CODE"):
        assert f"- {name} " in run.stderr
    assert "Traceback" not in run.stderr  # on a host, this is all there is to go on


@pytest.mark.parametrize(
    "given, used",
    [
        ("postgres://u:p%40ss@db.example:5432/woods", "postgresql+asyncpg://u:p%40ss@db.example:5432/woods"),
        ("postgresql://u:p@db/woods?sslmode=require", "postgresql+asyncpg://u:p@db/woods?ssl=require"),
        ("postgresql+asyncpg://u:p@db/woods", "postgresql+asyncpg://u:p@db/woods"),
    ],
)
def test_a_hosts_database_address_works_as_given(given, used):
    assert make(database_url=given).database_url == used


@pytest.fixture
def page(tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<title>Shaded Woods</title>")
    (tmp_path / "assets" / "index-abc123.js").write_text("let woods;" * 500)
    (tmp_path / "favicon.svg").write_text("<svg/>")
    hosted = FastAPI()
    hosted.get("/api/v1/health")(lambda: {"status": "ok"})
    serve_page(hosted, str(tmp_path))
    return TestClient(hosted)


def test_the_page_is_served_at_every_address_inside_it(page):
    for path in ("/", "/login", "/somewhere/else"):
        res = page.get(path)
        assert res.status_code == 200 and "Shaded Woods" in res.text
        assert res.headers["cache-control"] == "no-cache"  # so a new version is picked up


def test_files_and_api_routes_that_are_missing_stay_missing(page):
    assert page.get("/api/v1/health").json() == {"status": "ok"}
    for path in ("/api/v1/nothing", "/assets/index-old999.js", "/sounds/none.mp3", "/../secrets.txt"):
        assert page.get(path).status_code == 404, path


def test_scripts_are_small_to_send_and_kept_for_good(page):
    res = page.get("/assets/index-abc123.js")
    assert res.headers["content-encoding"] == "gzip"
    assert "immutable" in res.headers["cache-control"]
    assert page.get("/favicon.svg").text == "<svg/>"
