from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse

from ..database import AuthContext, KitchenDatabase, create_auto_friend_event
from ..deps import get_db, get_optional_auth
from ..schemas import InviteOrderRequest, InviteTabooRequest

router = APIRouter(prefix="/api/invite", tags=["invite"])


@router.get("")
def enter_invite(
    token: str = Query(default=""),
    eventId: str = Query(default=""),
    auth: AuthContext | None = Depends(get_optional_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    clean_token = token.strip()
    if not clean_token or clean_token != db.get_invite_token():
        return {
            "ok": False,
            "message": "该聚餐邀约链接已失效，请联系主理人获取最新链接",
        }
    event = db.resolve_ongoing_event(eventId.strip())
    return {
        "ok": True,
        "role": "owner" if auth else "friend",
        "inviteToken": db.get_invite_token(),
        "event": event,
        "events": db.list_events(),
        "recipes": db.list_recipes(exclude_drafts=True),
        "tags": db.get_kv("tags", []),
        "friendTaboos": db.get_kv("friendTaboos", []),
    }


@router.post("/taboos")
def add_invite_taboo(
    body: InviteTabooRequest,
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    clean_token = body.inviteToken.strip()
    if not clean_token or clean_token != db.get_invite_token():
        return {"ok": False, "message": "邀约口令已失效，请向主理人获取最新链接"}
    taboos = db.add_friend_taboo(body.tabooRule)
    event = db.resolve_ongoing_event(body.eventId.strip())
    return {"ok": True, "event": event, "friendTaboos": taboos}


@router.post("/orders")
def mutate_invite_order(
    body: InviteOrderRequest,
    db: KitchenDatabase = Depends(get_db),
) -> JSONResponse:
    clean_token = body.inviteToken.strip()
    if not clean_token or clean_token != db.get_invite_token():
        return JSONResponse(
            status_code=200,
            content={"ok": False, "message": "邀约口令已失效，请向主理人获取最新链接"},
        )

    event = db.resolve_ongoing_event(body.eventId.strip())
    recipe_id = body.recipeId.strip()
    auto_created = False

    if not event and body.op == "orderOrSecond" and recipe_id:
        event = create_auto_friend_event()
        auto_created = True

    if not event:
        return JSONResponse(
            status_code=200,
            content={"ok": False, "message": "未找到对应的聚餐场次"},
        )

    if event.get("status") != "open":
        return JSONResponse(
            status_code=200,
            content={"ok": False, "message": "主理人已截单，暂不可修改菜单", "event": event},
        )

    dishes = list(event.get("orderedDishes") or [])
    diner = (body.orderedBy or "好友").strip() or "好友"

    if body.op == "orderOrSecond" and recipe_id:
        idx = next((i for i, d in enumerate(dishes) if d.get("recipeId") == recipe_id), -1)
        if idx < 0:
            entry: dict = {
                "recipeId": recipe_id,
                "portions": body.portions if (body.portions and body.portions > 0) else 1,
                "orderedBy": diner,
            }
            if body.note and body.note.strip():
                entry["note"] = body.note.strip()
            dishes.append(entry)
        else:
            existing = dict(dishes[idx])
            names = [n.strip() for n in str(existing.get("orderedBy") or "").split("、") if n.strip()]
            if diner in names:
                remaining = [n for n in names if n != diner]
                if not remaining:
                    dishes.pop(idx)
                else:
                    existing["orderedBy"] = "、".join(remaining)
                    dishes[idx] = existing
            else:
                existing["orderedBy"] = "、".join([*names, diner])
                dishes[idx] = existing
        event["orderedDishes"] = dishes
        db.upsert_event_front(event, set_active=auto_created)
        return JSONResponse(status_code=200, content={"ok": True, "event": event})

    if body.op == "updateNote" and recipe_id:
        for i, d in enumerate(dishes):
            if d.get("recipeId") == recipe_id:
                updated = dict(d)
                if body.note is not None:
                    clean_note = body.note.strip()
                    if clean_note:
                        updated["note"] = clean_note
                    else:
                        updated.pop("note", None)
                if body.portions is not None and body.portions > 0:
                    updated["portions"] = body.portions
                dishes[i] = updated
                event["orderedDishes"] = dishes
                db.upsert_event_front(event, set_active=False)
                break
        return JSONResponse(status_code=200, content={"ok": True, "event": event})

    if body.op == "removeDish" and recipe_id:
        event["orderedDishes"] = [d for d in dishes if d.get("recipeId") != recipe_id]
        db.upsert_event_front(event, set_active=False)
        return JSONResponse(status_code=200, content={"ok": True, "event": event})

    return JSONResponse(
        status_code=400,
        content={"ok": False, "message": f"不支持的操作: {body.op}"},
    )
