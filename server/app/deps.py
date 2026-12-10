from __future__ import annotations

from fastapi import Depends, HTTPException, Request

from .database import AuthContext, KitchenDatabase
from .security import LoginRateLimiter, extract_bearer_token


def get_db(request: Request) -> KitchenDatabase:
    return request.app.state.db


def get_rate_limiter(request: Request) -> LoginRateLimiter:
    return request.app.state.rate_limiter


def get_client_ip(request: Request) -> str:
    real_ip = request.headers.get("x-real-ip")
    if real_ip:
        return real_ip.strip()
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else ""


def get_raw_token(request: Request) -> str:
    return extract_bearer_token(request.headers.get("authorization"))


def get_optional_auth(
    request: Request,
    db: KitchenDatabase = Depends(get_db),
) -> AuthContext | None:
    raw_token = get_raw_token(request)
    if not raw_token:
        return None
    return db.authenticate_token(raw_token)


def require_auth(
    auth: AuthContext | None = Depends(get_optional_auth),
) -> AuthContext:
    if not auth:
        raise HTTPException(
            status_code=401,
            detail={
                "ok": False,
                "code": "UNAUTHORIZED",
                "authenticated": False,
                "role": "guest",
                "message": "请先登录账号",
            },
        )
    return auth
