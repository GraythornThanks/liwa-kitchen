from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def make_client(tmp_path: Path, legacy_payload: dict | None = None) -> TestClient:
    legacy_file = tmp_path / "kitchen-state.json"
    if legacy_payload is not None:
        legacy_file.write_text(json.dumps(legacy_payload, ensure_ascii=False), encoding="utf-8")
    settings = Settings(
        db_file=tmp_path / "kitchen.db",
        legacy_data_file=legacy_file,
        admin_username="admin",
        admin_password="108155",
        invite_token="inv-test-room" if legacy_payload is None else "",
    )
    app = create_app(settings)
    return TestClient(app)


def login_admin(client: TestClient) -> tuple[dict[str, str], dict]:
    res = client.post("/api/auth/login", json={"username": "admin", "password": "108155"})
    assert res.status_code == 200
    body = res.json()
    return {"Authorization": f"Bearer {body['token']}"}, body


def test_default_admin_blocks_unauthenticated_and_supports_login_logout(tmp_path: Path):
    with make_client(tmp_path) as client:
        # Health works without auth
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["storage"] == "sqlite"

        # Session check as guest
        sess = client.get("/api/auth/session")
        assert sess.status_code == 200
        assert sess.json() == {"ok": True, "authenticated": False, "role": "guest"}

        # Protected endpoints reject unauthenticated access
        assert client.get("/api/space/snapshot").status_code == 401
        assert client.put("/api/recipes/r-x", json={"id": "r-x", "title": "hack"}).status_code == 401

        # Wrong password -> 401
        bad = client.post("/api/auth/login", json={"username": "admin", "password": "wrong"})
        assert bad.status_code == 401

        # Correct login -> session token + snapshot
        headers, body = login_admin(client)
        assert body["ok"] is True
        assert re.match(r"^lks_[0-9a-f]{48}$", body["token"])
        assert body["user"]["username"] == "admin"

        # Snapshot succeeds with Bearer token
        snap = client.get("/api/space/snapshot", headers=headers)
        assert snap.status_code == 200
        assert snap.json()["authenticated"] is True

        # Logout invalidates session immediately
        out = client.post("/api/auth/logout", headers=headers)
        assert out.status_code == 200
        assert client.get("/api/space/snapshot", headers=headers).status_code == 401


def test_legacy_json_auto_migration_and_node_scrypt_compatibility(tmp_path: Path):
    # Exact scrypt hex produced by Node's crypto.scryptSync('108155', '0123456789abcdef0123456789abcdef', 64)
    node_salt = "0123456789abcdef0123456789abcdef"
    node_hash = (
        "c771d7ee1d5d127ba30095f2b5c00c2937e435aa7d89bf7159280c4339012847"
        "ca9908d5afc0a52337009a735e5f54ca5b356ab7f46faf990fabbafc89d305be"
    )
    raw_api_tok = "lkt_" + "ab" * 24
    tok_hash = hashlib.sha256(raw_api_tok.encode()).hexdigest()

    legacy = {
        "inviteToken": "inv-legacy-999",
        "users": [
            {
                "id": "usr-admin",
                "username": "admin",
                "role": "owner",
                "passwordSalt": node_salt,
                "passwordHash": node_hash,
                "createdAt": "2026-12-01T00:00:00Z",
                "updatedAt": "2026-12-01T00:00:00Z",
            }
        ],
        "sessions": [],
        "apiTokens": [
            {
                "id": "tok-legacy",
                "userId": "usr-admin",
                "username": "admin",
                "name": "旧设备令牌",
                "tokenPrefix": "lkt_ababab…abab",
                "tokenHash": tok_hash,
                "createdAt": "2026-12-01T00:00:00Z",
                "lastUsedAt": None,
                "expiresAt": None,
            }
        ],
        "tags": ["🐷 猪肉", "🥬 素菜"],
        "recipes": [
            {
                "id": "r-1",
                "title": "农家辣椒炒肉",
                "isPublicDemo": False,
                "isSignature": True,
                "tags": ["🐷 猪肉"],
                "ingredientBowls": [{"id": "b1", "name": "碗 1", "items": ["五花肉"]}],
                "ingredients": [],
                "steps": [{"stepNo": 1, "text": "大火爆炒"}],
                "updatedAt": "2026-12-08",
            }
        ],
        "events": [],
        "activeEventId": "",
        "friendTaboos": ["李娃：木姜子油"],
        "pantryStaples": ["小葱", "生姜", "花椒油"],
        "quickMiscItems": ["水", "大葱"],
        "quickFridgePicks": {"冷藏": ["鸡蛋"], "冷冻": ["牛腩"], "常温": ["土豆"]},
    }

    with make_client(tmp_path, legacy_payload=legacy) as client:
        # 1. Existing Node scrypt password works out of the box
        headers, body = login_admin(client)
        assert body["inviteToken"] == "inv-legacy-999"
        assert len(body["recipes"]) == 1
        assert body["recipes"][0]["title"] == "农家辣椒炒肉"
        assert body["pantryStaples"] == ["小葱", "生姜", "花椒油"]
        assert body["quickMiscItems"] == ["水", "大葱"]
        assert body["friendTaboos"] == ["李娃：木姜子油"]

        # 2. Existing Node SHA-256 API token works out of the box
        api_snap = client.get(
            "/api/space/snapshot",
            headers={"Authorization": f"Bearer {raw_api_tok}"},
        )
        assert api_snap.status_code == 200
        assert api_snap.json()["authType"] == "api_token"
        assert headers["Authorization"].startswith("Bearer lks_")


def test_api_tokens_users_password_and_rate_limiting(tmp_path: Path):
    with make_client(tmp_path) as client:
        headers, _ = login_admin(client)

        # Create API token
        created = client.post(
            "/api/auth/tokens",
            json={"name": "自动化同步令牌", "expiresInDays": 30},
            headers=headers,
        )
        assert created.status_code == 200
        raw_tok = created.json()["rawToken"]
        tok_id = created.json()["tokenInfo"]["id"]
        assert re.match(r"^lkt_[0-9a-f]{48}$", raw_tok)

        # Authenticate with API token directly & via login screen
        assert (
            client.get("/api/space/snapshot", headers={"Authorization": f"Bearer {raw_tok}"}).json()[
                "authType"
            ]
            == "api_token"
        )
        tok_login = client.post("/api/auth/login", json={"accessToken": raw_tok})
        assert tok_login.status_code == 200
        assert tok_login.json()["user"]["username"] == "admin"

        # Revoke API token -> immediate 401
        assert client.delete(f"/api/auth/tokens/{tok_id}", headers=headers).status_code == 200
        assert (
            client.get("/api/space/snapshot", headers={"Authorization": f"Bearer {raw_tok}"}).status_code
            == 401
        )

        # User CRUD
        u_res = client.post(
            "/api/auth/users",
            json={"username": "family", "password": "secret99"},
            headers=headers,
        )
        assert u_res.status_code == 200
        users = u_res.json()["users"]
        assert len(users) == 2
        fam_id = next(u["id"] for u in users if u["username"] == "family")
        # Cannot delete self
        admin_id = next(u["id"] for u in users if u["username"] == "admin")
        assert client.delete(f"/api/auth/users/{admin_id}", headers=headers).status_code == 400
        # Can delete other user
        assert client.delete(f"/api/auth/users/{fam_id}", headers=headers).status_code == 200

        # Change password
        ch = client.put(
            "/api/auth/password",
            json={"currentPassword": "108155", "newPassword": "new-secret-88"},
            headers=headers,
        )
        assert ch.status_code == 200
        assert client.post("/api/auth/login", json={"username": "admin", "password": "108155"}).status_code == 401
        assert client.post("/api/auth/login", json={"username": "admin", "password": "new-secret-88"}).status_code == 200

        # Rate-limit brute force after 10 failures from same IP
        ip_hdr = {"X-Real-IP": "10.0.0.9"}
        for _ in range(10):
            client.post("/api/auth/login", json={"username": "admin", "password": "bad"}, headers=ip_hdr)
        throttled = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "new-secret-88"},
            headers=ip_hdr,
        )
        assert throttled.status_code == 429


def test_download_verification_for_bearer_and_tickets(tmp_path: Path):
    with make_client(tmp_path) as client:
        assert client.get("/api/auth/verify-download").status_code == 401
        assert client.get("/auth/verify-download", headers={"Authorization": "Bearer fake"}).status_code == 401
        assert client.post("/api/auth/download-ticket").status_code == 401

        headers, _ = login_admin(client)

        # Direct Bearer (Android AppUpdater)
        v1 = client.get("/api/auth/verify-download", headers=headers)
        assert v1.status_code == 200
        assert v1.json()["via"] == "session"

        # Short-lived ticket via query string & Nginx X-Original-URI
        t_res = client.post("/api/auth/download-ticket", headers=headers)
        assert t_res.status_code == 200
        ticket = t_res.json()["ticket"]
        assert re.match(r"^dl_[0-9a-f]{40}$", ticket)

        v2 = client.get(f"/api/auth/verify-download?ticket={ticket}")
        assert v2.status_code == 200
        assert v2.json()["via"] == "download_ticket"

        v3 = client.head(
            "/auth/verify-download",
            headers={"X-Original-URI": f"/downloads/liwa-kitchen.apk?ticket={ticket}"},
        )
        assert v3.status_code == 200

        # Logout invalidates both Bearer and tickets
        client.post("/api/auth/logout", headers=headers)
        assert client.get("/api/auth/verify-download", headers=headers).status_code == 401
        assert client.get(f"/api/auth/verify-download?ticket={ticket}").status_code == 401


def test_recipes_events_space_meta_and_inventory_sync(tmp_path: Path):
    with make_client(tmp_path) as client:
        headers, body = login_admin(client)
        assert "fridgeItems" not in body
        assert "shoppingItems" not in body

        # Upsert & delete recipes
        r1 = {"id": "r-1", "title": "番茄炒蛋", "tags": ["🥬 素菜"], "steps": [{"stepNo": 1, "text": "炒"}]}
        r2 = {"id": "r-2", "title": "辣椒炒肉", "tags": ["🐷 猪肉"], "steps": [{"stepNo": 1, "text": "爆炒"}]}
        assert client.put("/api/recipes/r-1", json=r1, headers=headers).status_code == 200
        assert client.post("/api/recipes/bulk", json={"mode": "append", "recipes": [r2]}, headers=headers).json()["count"] == 2
        assert client.delete("/api/recipes/r-1", headers=headers).status_code == 200

        # Patch options + fridge + shopping
        fridge = [{"id": "fr-1", "standardName": "鸡蛋", "category": "肉禽蛋", "zone": "冷藏"}]
        shopping = [{"id": "sh-1", "standardName": "五花肉", "category": "肉禽蛋", "checked": True}]
        patch = client.patch(
            "/api/space/meta",
            json={
                "quickMiscItems": ["水", "大葱", "大葱"],
                "quickFridgePicks": {"冷藏": ["鸡蛋"], "冷冻": [], "常温": ["土豆"]},
                "pantryStaples": ["小葱", "花椒油"],
                "fridgeItems": fridge,
                "shoppingItems": shopping,
            },
            headers=headers,
        )
        assert patch.status_code == 200

        snap = client.get("/api/space/snapshot", headers=headers).json()
        assert len(snap["recipes"]) == 1
        assert snap["quickMiscItems"] == ["水", "大葱"]
        assert snap["quickFridgePicks"] == {"冷藏": ["鸡蛋"], "冷冻": [], "常温": ["土豆"]}
        assert snap["pantryStaples"] == ["小葱", "花椒油"]
        assert snap["fridgeItems"] == fridge
        assert snap["shoppingItems"] == shopping

        # Explicit clear to [] stays explicit []
        client.patch("/api/space/meta", json={"fridgeItems": [], "shoppingItems": []}, headers=headers)
        snap2 = client.get("/api/space/snapshot", headers=headers).json()
        assert snap2["fridgeItems"] == []
        assert snap2["shoppingItems"] == []


def test_friend_invite_auto_creates_event_and_merges_orders(tmp_path: Path):
    with make_client(tmp_path) as client:
        headers, _ = login_admin(client)
        r1 = {"id": "r-1", "title": "农家小炒肉", "tags": ["🐷 猪肉"], "steps": [{"stepNo": 1, "text": "炒"}]}
        client.put("/api/recipes/r-1", json=r1, headers=headers)

        # Invalid token rejected
        bad = client.get("/api/invite?token=wrong")
        assert bad.json()["ok"] is False

        # Valid token with zero events yet
        enter = client.get("/api/invite?token=inv-test-room")
        assert enter.status_code == 200
        assert enter.json()["ok"] is True
        assert enter.json()["event"] is None
        assert len(enter.json()["recipes"]) == 1

        # Taboo before any event does not create a ghost event
        taboo = client.post(
            "/api/invite/taboos",
            json={"inviteToken": "inv-test-room", "tabooRule": "阿强：不吃香菜"},
        )
        assert taboo.json()["ok"] is True
        assert "阿强：不吃香菜" in taboo.json()["friendTaboos"]
        assert client.get("/api/events", headers=headers).json()["events"] == []

        # First friend orders -> auto-creates open event
        o1 = client.post(
            "/api/invite/orders",
            json={
                "inviteToken": "inv-test-room",
                "eventId": "",
                "op": "orderOrSecond",
                "recipeId": "r-1",
                "orderedBy": "阿强",
            },
        )
        assert o1.json()["ok"] is True
        evt = o1.json()["event"]
        assert evt["status"] == "open"
        assert evt["orderedDishes"] == [{"recipeId": "r-1", "portions": 1, "orderedBy": "阿强"}]

        # Second friend with empty eventId joins the SAME event (no duplicate)
        o2 = client.post(
            "/api/invite/orders",
            json={
                "inviteToken": "inv-test-room",
                "eventId": "",
                "op": "orderOrSecond",
                "recipeId": "r-1",
                "orderedBy": "小红",
            },
        )
        assert o2.json()["ok"] is True
        assert o2.json()["event"]["id"] == evt["id"]
        assert o2.json()["event"]["orderedDishes"][0]["orderedBy"] == "阿强、小红"

        evts = client.get("/api/events", headers=headers).json()
        assert len(evts["events"]) == 1
        assert evts["activeEventId"] == evt["id"]

        # Rotate invite token invalidates old token
        rot = client.post("/api/space/invite-token/rotate", headers=headers).json()
        assert rot["inviteToken"] != "inv-test-room"
        assert client.get("/api/invite?token=inv-test-room").json()["ok"] is False
