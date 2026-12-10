from __future__ import annotations

from fastapi import APIRouter, Depends

from ..database import AuthContext, KitchenDatabase
from ..deps import get_db, require_auth
from ..schemas import ActiveEventRequest, SaveEventsRequest

router = APIRouter(prefix="/api/events", tags=["events"])


@router.get("")
def list_events(
    _auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    return {
        "ok": True,
        "events": db.list_events(),
        "activeEventId": db.get_kv("activeEventId", ""),
    }


@router.put("")
def save_events(
    body: SaveEventsRequest,
    _auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    db.save_events(events=body.events, active_event_id=body.activeEventId)
    return {"ok": True}


@router.put("/active")
def set_active_event(
    body: ActiveEventRequest,
    _auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    db.save_events(active_event_id=body.activeEventId)
    return {"ok": True}
