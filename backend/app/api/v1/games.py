"""The woods' small games: tonight's best at each place, and tonight's tallies and traces (all anonymous)."""
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.api.v1.auth import get_current_account
from app.models.account import Account
from app.services import games_service, traces_service

router = APIRouter(prefix="/games", tags=["games"])

_STATUS = {"unknown_game": 404, "unknown_place": 400, "unbelievable": 422, "too_fast": 429}


class Best(BaseModel):
    game: str
    place: str
    best: int | None


class ScoreIn(BaseModel):
    game: str = Field(min_length=1, max_length=20)
    place: str = Field(min_length=1, max_length=40)
    score: int


@router.get("/best", response_model=Best)
async def tonights_best(
    game: str = Query(min_length=1, max_length=20),
    place: str = Query(min_length=1, max_length=40),
    account: Account = Depends(get_current_account),
):
    if game not in games_service.ALL_GAMES:
        raise HTTPException(status_code=404, detail="There's no such game here.")
    if not games_service.valid_place(place):
        raise HTTPException(status_code=400, detail="There's no such place.")
    return Best(game=game, place=place, best=await games_service.get_best(game, place))


@router.post("/score", response_model=Best)
async def submit_score(body: ScoreIn, account: Account = Depends(get_current_account)):
    try:
        best = await games_service.submit(str(account.id), body.game, body.place, body.score)
    except games_service.ScoreRejected as rejected:
        raise HTTPException(status_code=_STATUS[rejected.code], detail=rejected.message)
    return Best(game=body.game, place=body.place, best=best)


# ---------------------------------------------------------------- tallies and traces

_TRACE_STATUS = {"unknown_game": 404, "unknown_place": 400, "unbelievable": 422, "too_fast": 429}


class Tally(BaseModel):
    game: str
    place: str
    count: int


class TallyIn(BaseModel):
    game: str = Field(min_length=1, max_length=20)
    place: str = Field(min_length=1, max_length=40)
    amount: int


class TraceOut(BaseModel):
    data: dict
    mine: bool


class Traces(BaseModel):
    game: str
    place: str
    traces: list[TraceOut]


class TraceIn(BaseModel):
    game: str = Field(min_length=1, max_length=20)
    place: str = Field(min_length=1, max_length=40)
    data: dict


def _refused(rejected: traces_service.TraceRejected) -> HTTPException:
    return HTTPException(status_code=_TRACE_STATUS[rejected.code], detail=rejected.message)


@router.get("/tally", response_model=Tally)
async def tonights_tally(
    game: str = Query(min_length=1, max_length=20),
    place: str = Query(min_length=1, max_length=40),
    account: Account = Depends(get_current_account),
):
    try:
        return Tally(game=game, place=place, count=await traces_service.get_tally(game, place))
    except traces_service.TraceRejected as rejected:
        raise _refused(rejected)


@router.post("/tally", response_model=Tally)
async def add_to_tally(body: TallyIn, account: Account = Depends(get_current_account)):
    try:
        count = await traces_service.add_tally(str(account.id), body.game, body.place, body.amount)
    except traces_service.TraceRejected as rejected:
        raise _refused(rejected)
    return Tally(game=body.game, place=body.place, count=count)


@router.get("/traces", response_model=Traces)
async def tonights_traces(
    game: str = Query(min_length=1, max_length=20),
    place: str = Query(min_length=1, max_length=40),
    account: Account = Depends(get_current_account),
):
    try:
        found = await traces_service.traces(str(account.id), game, place)
    except traces_service.TraceRejected as rejected:
        raise _refused(rejected)
    return Traces(game=game, place=place, traces=[TraceOut(**t) for t in found])


@router.post("/traces")
async def leave_a_trace(body: TraceIn, account: Account = Depends(get_current_account)):
    try:
        await traces_service.leave(str(account.id), body.game, body.place, body.data)
    except traces_service.TraceRejected as rejected:
        raise _refused(rejected)
    return {"ok": True}
