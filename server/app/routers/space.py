from __future__ import annotations

from fastapi import APIRouter, Depends

from ..database import AuthContext, KitchenDatabase
from ..deps import get_db, require_auth
from ..schemas import SpaceMetaPatchRequest

router = APIRouter(prefix="/api/space", tags=["space"])


@router.get("/snapshot")
def get_snapshot(
    auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    return db.build_pull_payload(auth)


@router.patch("/meta")
def patch_meta(
    body: SpaceMetaPatchRequest,
    _auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    db.patch_space_meta(body.model_dump(exclude_none=True))
    return {"ok": True}


@router.post("/invite-token/rotate")
def rotate_invite_token(
    _auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    return {"ok": True, "inviteToken": db.rotate_invite_token()}
