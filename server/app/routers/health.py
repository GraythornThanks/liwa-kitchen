from __future__ import annotations

from fastapi import APIRouter, Depends

from ..database import KitchenDatabase
from ..deps import get_db

router = APIRouter(tags=["health"])


@router.get("/health")
@router.get("/api/health")
def health(db: KitchenDatabase = Depends(get_db)) -> dict:
    return db.health_stats()
