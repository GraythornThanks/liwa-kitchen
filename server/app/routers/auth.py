from __future__ import annotations

from urllib.parse import parse_qs, urlsplit

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

from ..database import AuthContext, KitchenDatabase
from ..deps import (
    get_client_ip,
    get_db,
    get_optional_auth,
    get_rate_limiter,
    get_raw_token,
    require_auth,
)
from ..schemas import ChangePasswordRequest, CreateApiTokenRequest, CreateUserRequest, LoginRequest
from ..security import LoginRateLimiter, verify_password

router = APIRouter(tags=["auth"])


def _extract_ticket_from_uri(uri: str | None) -> str:
    if not uri:
        return ""
    try:
        query = urlsplit(uri).query
        values = parse_qs(query).get("ticket")
        return values[0].strip() if values and values[0] else ""
    except ValueError:
        return ""


@router.get("/api/auth/session")
def get_session(
    auth: AuthContext | None = Depends(get_optional_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    if auth:
        return {
            "ok": True,
            "authenticated": True,
            "role": "owner",
            "user": auth.user,
            "authType": auth.auth_type,
            "inviteToken": db.get_invite_token(),
            "friendTaboos": db.get_kv("friendTaboos", []),
        }
    return {
        "ok": True,
        "authenticated": False,
        "role": "guest",
    }


@router.post("/api/auth/login")
def login(
    body: LoginRequest,
    client_ip: str = Depends(get_client_ip),
    db: KitchenDatabase = Depends(get_db),
    limiter: LoginRateLimiter = Depends(get_rate_limiter),
) -> JSONResponse:
    allowed, retry_seconds = limiter.check(client_ip)
    if not allowed:
        return JSONResponse(
            status_code=429,
            content={
                "ok": False,
                "message": f"登录尝试过于频繁，请 {retry_seconds} 秒后再试",
            },
        )

    # Mode A: Login directly with an issued API Token (lkt_...)
    token_input = body.accessToken.strip()
    if token_input:
        verified = db.authenticate_token(token_input)
        if not verified:
            limiter.record_failure(client_ip)
            return JSONResponse(
                status_code=401,
                content={"ok": False, "message": "访问令牌无效或已过期"},
            )
        limiter.reset(client_ip)
        payload = db.build_pull_payload(verified)
        payload["token"] = token_input
        return JSONResponse(status_code=200, content=payload)

    # Mode B: Standard Username + Password login
    username = body.username.strip()
    password = body.password
    if not username or not password:
        return JSONResponse(
            status_code=400,
            content={"ok": False, "message": "请输入账号和密码"},
        )

    matched = db.get_user_by_username(username)
    if not matched or not verify_password(password, matched["password_salt"], matched["password_hash"]):
        limiter.record_failure(client_ip)
        return JSONResponse(
            status_code=401,
            content={"ok": False, "message": "账号或密码不正确"},
        )

    limiter.reset(client_ip)
    session_token, session = db.issue_session(matched, body.deviceLabel)
    auth_ctx = AuthContext(
        auth_type="session",
        session_id=session["id"],
        user={
            "id": matched["id"],
            "username": matched["username"],
            "role": matched["role"] or "owner",
        },
    )
    payload = db.build_pull_payload(auth_ctx)
    payload["token"] = session_token
    payload["expiresAt"] = session["expiresAt"]
    return JSONResponse(status_code=200, content=payload)


@router.post("/api/auth/logout")
def logout(
    raw_token: str = Depends(get_raw_token),
    auth: AuthContext | None = Depends(get_optional_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    if raw_token:
        db.revoke_session_by_raw_token(raw_token)
    if auth:
        db.revoke_download_tickets_for_user(auth.user["id"])
    return {"ok": True, "authenticated": False, "role": "guest"}


@router.put("/api/auth/password")
def change_password(
    body: ChangePasswordRequest,
    auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> JSONResponse:
    current_password = body.currentPassword
    new_password = (body.newPasscode or body.newPassword).strip()
    if not current_password:
        return JSONResponse(status_code=400, content={"ok": False, "message": "请输入当前密码"})
    if len(new_password) < 4:
        return JSONResponse(status_code=400, content={"ok": False, "message": "新密码至少需要 4 位字符"})

    user_rec = db.get_user_by_id(auth.user["id"])
    if not user_rec or not verify_password(
        current_password, user_rec["password_salt"], user_rec["password_hash"]
    ):
        return JSONResponse(status_code=400, content={"ok": False, "message": "当前密码不正确"})

    db.update_user_password(user_rec["id"], new_password, keep_session_id=auth.session_id)
    return JSONResponse(status_code=200, content={"ok": True})


@router.get("/api/auth/users")
def list_users(
    _auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    return {"ok": True, "users": db.list_users_sanitized()}


@router.post("/api/auth/users")
def create_user(
    body: CreateUserRequest,
    _auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> JSONResponse:
    username = body.username.strip()
    password = body.password.strip()
    if len(username) < 2 or len(username) > 32:
        return JSONResponse(status_code=400, content={"ok": False, "message": "账号名需为 2–32 个字符"})
    if len(password) < 4:
        return JSONResponse(status_code=400, content={"ok": False, "message": "密码至少需要 4 位字符"})
    if db.get_user_by_username(username):
        return JSONResponse(status_code=400, content={"ok": False, "message": "该账号名已存在"})
    users = db.create_user(username, password)
    return JSONResponse(status_code=200, content={"ok": True, "users": users})


@router.delete("/api/auth/users/{user_id}")
def delete_user(
    user_id: str,
    auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> JSONResponse:
    target_id = user_id.strip()
    if not target_id:
        return JSONResponse(status_code=400, content={"ok": False, "message": "缺少账号 ID"})
    if target_id == auth.user["id"]:
        return JSONResponse(status_code=400, content={"ok": False, "message": "不能删除当前正在登录的账号"})
    if len(db.list_users_sanitized()) <= 1:
        return JSONResponse(status_code=400, content={"ok": False, "message": "至少需要保留一个账号"})
    users = db.delete_user(target_id)
    return JSONResponse(status_code=200, content={"ok": True, "users": users})


@router.get("/api/auth/tokens")
def list_tokens(
    _auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    return {"ok": True, "apiTokens": db.list_api_tokens_sanitized()}


@router.post("/api/auth/tokens")
def create_token(
    body: CreateApiTokenRequest,
    auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> JSONResponse:
    name = body.name.strip()[:40]
    if not name:
        return JSONResponse(status_code=400, content={"ok": False, "message": "请填写令牌用途名称"})
    raw_token, token_info, all_tokens = db.create_api_token(auth, name, body.expiresInDays)
    return JSONResponse(
        status_code=200,
        content={
            "ok": True,
            "rawToken": raw_token,
            "tokenInfo": token_info,
            "apiTokens": all_tokens,
        },
    )


@router.delete("/api/auth/tokens/{token_id}")
def revoke_token(
    token_id: str,
    _auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> JSONResponse:
    clean_id = token_id.strip()
    if not clean_id:
        return JSONResponse(status_code=400, content={"ok": False, "message": "缺少令牌 ID"})
    tokens = db.revoke_api_token(clean_id)
    return JSONResponse(status_code=200, content={"ok": True, "apiTokens": tokens})


@router.post("/api/auth/download-ticket")
def issue_download_ticket(
    auth: AuthContext = Depends(require_auth),
    db: KitchenDatabase = Depends(get_db),
) -> dict:
    return db.issue_download_ticket(auth)


@router.api_route("/api/auth/verify-download", methods=["GET", "HEAD"])
@router.api_route("/auth/verify-download", methods=["GET", "HEAD"])
def verify_download(
    request: Request,
    raw_token: str = Depends(get_raw_token),
    db: KitchenDatabase = Depends(get_db),
) -> JSONResponse:
    ticket = (
        request.query_params.get("ticket", "").strip()
        or _extract_ticket_from_uri(request.headers.get("x-original-uri"))
    )
    check = db.verify_download_access(raw_token=raw_token, ticket=ticket)
    if check.get("ok"):
        return JSONResponse(status_code=200, content=check)
    return JSONResponse(
        status_code=401,
        content={
            "ok": False,
            "code": "UNAUTHORIZED",
            "message": "请先登录账号后再下载客户端安装包",
        },
    )
