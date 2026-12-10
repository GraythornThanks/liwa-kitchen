from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Body, Depends
from fastapi.responses import JSONResponse

from ..database import AuthContext, KitchenDatabase
from ..deps import get_db, require_auth
from ..schemas import BulkRecipesRequest

router = APIRouter(prefix="/api/recipes", tags=["recipes"])


@router.get("")
def list_recipes(
    _auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    return {"ok": True, "recipes": db.list_recipes()}


@router.put("/{recipe_id}")
def upsert_recipe(
    recipe_id: str,
    recipe: dict[str, Any] = Body(...),
    _auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> JSONResponse:
    rid = (recipe_id or str(recipe.get("id") or "")).strip()
    if not rid:
        return JSONResponse(status_code=400, content={"ok": False, "message": "无效的菜谱数据"})
    payload = {**recipe, "id": rid}
    db.upsert_recipe(payload)
    return JSONResponse(status_code=200, content={"ok": True})


@router.delete("/{recipe_id}")
def delete_recipe(
    recipe_id: str,
    _auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    db.delete_recipe(recipe_id)
    return {"ok": True}


@router.post("/bulk")
def bulk_recipes(
    body: BulkRecipesRequest,
    _auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    count = db.bulk_save_recipes(body.recipes, mode=body.mode)
    return {"ok": True, "count": count}
