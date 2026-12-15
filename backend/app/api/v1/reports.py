"""Report a shade's conduct. Blocking is realtime and lives on the WebSocket (see ws.handlers)."""
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.auth import get_current_account
from app.db.session import get_db
from app.models.account import Account
from app.schemas.report import ReportCreate, ReportReceipt
from app.services import moderation_service
from app.services.chat_service import get_recent_messages
from app.ws import road

router = APIRouter(prefix="/reports", tags=["reports"])

_REJECTION_STATUS = {
    "not_here": 409,
    "shade_not_found": 404,
    "self_report": 400,
    "too_many_reports": 429,
}


@router.post("", response_model=ReportReceipt, status_code=201)
async def submit_report(
    body: ReportCreate,
    response: Response,
    account: Account = Depends(get_current_account),
    db: AsyncSession = Depends(get_db),
):
    """File a report about a shade in the reporter's clearing, or one met on the road (room_id "road").
    200 if it repeats a recent one."""
    on_road = body.room_id == road.ROAD_ROOM_ID
    try:
        report, created = await moderation_service.file_report(
            db,
            reporter_account_id=account.id,
            room_id=body.room_id,
            shade_id=body.shade_id,
            reason=body.reason,
            room_messages=[] if on_road else await get_recent_messages(body.room_id),
            met_on_road=road.met_recently(account.id, body.shade_id) if on_road else None,
        )
    except moderation_service.ReportRejected as rejected:
        raise HTTPException(status_code=_REJECTION_STATUS[rejected.code], detail=rejected.message)
    # get_db would only commit after the response is sent; make sure the report is stored first.
    await db.commit()
    if not created:
        response.status_code = 200
    return ReportReceipt(id=report.id, created_at=report.created_at)
