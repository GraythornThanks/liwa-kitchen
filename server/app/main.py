from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import Settings
from .database import KitchenDatabase
from .routers import auth, events, health, invite, recipes, space
from .security import LoginRateLimiter


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or Settings.from_env()
    db = KitchenDatabase(cfg)
    limiter = LoginRateLimiter()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        yield
        db.close()

    app = FastAPI(
        title="李娃私厨 API",
        version="2.0.0",
        docs_url="/api/docs",
        redoc_url="/api/redoc",
        openapi_url="/api/openapi.json",
        lifespan=lifespan,
    )
    app.state.settings = cfg
    app.state.db = db
    app.state.rate_limiter = limiter

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
        allow_headers=["Content-Type", "Authorization", "x-client-uid"],
    )

    @app.middleware("http")
    async def api_guards(request: Request, call_next):
        content_len = request.headers.get("content-length")
        if content_len:
            try:
                if int(content_len) > cfg.max_body_bytes:
                    return JSONResponse(
                        status_code=413,
                        content={"ok": False, "message": "请求体过大"},
                    )
            except ValueError:
                pass
        response = await call_next(request)
        if not request.url.path.startswith(("/api/docs", "/api/redoc", "/api/openapi.json")):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_request: Request, exc: HTTPException):
        if isinstance(exc.detail, dict):
            return JSONResponse(status_code=exc.status_code, content=exc.detail)
        return JSONResponse(
            status_code=exc.status_code,
            content={"ok": False, "message": str(exc.detail)},
        )

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(space.router)
    app.include_router(recipes.router)
    app.include_router(events.router)
    app.include_router(invite.router)

    return app
