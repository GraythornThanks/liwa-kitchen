from __future__ import annotations

import json
import secrets
import sqlite3
import threading
import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

from .config import (
    DEFAULT_PANTRY_STAPLES,
    DEFAULT_QUICK_FRIDGE_PICKS,
    DEFAULT_QUICK_MISC_ITEMS,
    FRIDGE_ZONES,
    Settings,
)
from .security import (
    DOWNLOAD_TICKET_TTL_SECONDS,
    SESSION_TTL_DAYS,
    generate_api_token,
    generate_download_ticket,
    generate_invite_token,
    generate_session_token,
    hash_password,
    hash_token,
    is_expired,
    iso_after_days,
    iso_now,
)


def normalize_string_list(items: Any) -> list[str]:
    if not isinstance(items, list):
        return []
    seen: set[str] = set()
    out: list[str] = []
    for item in items:
        clean = str("" if item is None else item).strip()
        if not clean or clean in seen:
            continue
        seen.add(clean)
        out.append(clean)
    return out


def normalize_fridge_picks(raw: Any) -> dict[str, list[str]]:
    src = raw if isinstance(raw, dict) else {}
    return {
        z: normalize_string_list(src[z]) if isinstance(src.get(z), list) else list(DEFAULT_QUICK_FRIDGE_PICKS[z])
        for z in FRIDGE_ZONES
    }


def normalize_inventory_items(raw: Any) -> list[dict[str, Any]]:
    if not isinstance(raw, list):
        return []
    seen: set[str] = set()
    out: list[dict[str, Any]] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        item_id = str(item.get("id") or "").strip()
        std_name = str(item.get("standardName") or "").strip()
        if not item_id or not std_name or item_id in seen:
            continue
        seen.add(item_id)
        out.append({**item, "id": item_id, "standardName": std_name})
    return out


def format_today_iso() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def create_auto_friend_event() -> dict[str, Any]:
    today = format_today_iso()
    return {
        "id": f"evt-{int(time.time() * 1000):x}-{secrets.token_hex(2)}",
        "eventType": "gathering",
        "title": "好友点菜",
        "mealDate": today,
        "mealSlot": "晚餐",
        "headcount": 4,
        "status": "open",
        "orderedDishes": [],
        "createdAt": today,
    }


@dataclass
class AuthContext:
    auth_type: str  # "session" | "api_token"
    user: dict[str, str]
    session_id: str | None = None
    token_id: str | None = None
    token_name: str | None = None


@dataclass
class DownloadTicket:
    user_id: str
    username: str
    expires_at: float


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    role TEXT NOT NULL DEFAULT 'owner',
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '默认设备',
    token_prefix TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    last_used_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS api_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    name TEXT NOT NULL,
    token_prefix TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    last_used_at TEXT,
    expires_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS recipes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    is_draft INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    meal_date TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    sort_order INTEGER NOT NULL DEFAULT 0,
    data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS space_kv (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""


class KitchenDatabase:
    """SQLite-backed kitchen state store with automatic legacy JSON migration."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.db_path: Path = settings.db_file
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._download_tickets: dict[str, DownloadTicket] = {}

        self._conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA journal_mode=WAL;")
        self._conn.execute("PRAGMA foreign_keys=ON;")
        self._conn.execute("PRAGMA busy_timeout=5000;")

        self._init_schema()
        self._maybe_migrate_legacy_json()
        self._ensure_defaults()

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def _init_schema(self) -> None:
        with self._lock, self._conn:
            self._conn.executescript(SCHEMA_SQL)

    # ------------------------------------------------------------------
    # Low-level space_kv helpers
    # ------------------------------------------------------------------
    def get_kv(self, key: str, default: Any = None) -> Any:
        row = self._conn.execute(
            "SELECT value_json FROM space_kv WHERE key = ?", (key,)
        ).fetchone()
        if not row:
            return default
        try:
            return json.loads(row["value_json"])
        except json.JSONDecodeError:
            return default

    def has_kv(self, key: str) -> bool:
        row = self._conn.execute("SELECT 1 FROM space_kv WHERE key = ?", (key,)).fetchone()
        return row is not None

    def set_kv(self, key: str, value: Any) -> None:
        self._conn.execute(
            """
            INSERT INTO space_kv (key, value_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
            """,
            (key, json.dumps(value, ensure_ascii=False), iso_now()),
        )

    # ------------------------------------------------------------------
    # Initialization & Legacy JSON auto-migration
    # ------------------------------------------------------------------
    def _maybe_migrate_legacy_json(self) -> None:
        legacy = self.settings.legacy_data_file
        if not legacy.exists() or not legacy.is_file():
            return
        with self._lock:
            if self.has_kv("_initialized"):
                return
            user_count = self._conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
            recipe_count = self._conn.execute("SELECT COUNT(*) AS c FROM recipes").fetchone()["c"]
            if user_count > 0 or recipe_count > 0:
                with self._conn:
                    self.set_kv("_initialized", True)
                return

            try:
                raw = json.loads(legacy.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                return
            if not isinstance(raw, dict):
                return

            self.import_state_dict(raw, overwrite_users=True)

    def import_state_dict(self, raw: dict[str, Any], *, overwrite_users: bool = False) -> None:
        """Import a legacy kitchen-state.json or backup dict into SQLite atomically."""
        now = iso_now()
        with self._lock, self._conn:
            if overwrite_users and isinstance(raw.get("users"), list):
                for u in raw["users"]:
                    if not isinstance(u, dict) or not u.get("id") or not u.get("username"):
                        continue
                    self._conn.execute(
                        """
                        INSERT OR REPLACE INTO users
                            (id, username, role, password_salt, password_hash, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            str(u["id"]),
                            str(u["username"]),
                            str(u.get("role") or "owner"),
                            str(u.get("passwordSalt") or ""),
                            str(u.get("passwordHash") or ""),
                            str(u.get("createdAt") or now),
                            str(u.get("updatedAt") or now),
                        ),
                    )
                if isinstance(raw.get("sessions"), list):
                    for s in raw["sessions"]:
                        if not isinstance(s, dict) or not s.get("id") or not s.get("tokenHash"):
                            continue
                        if is_expired(s.get("expiresAt")):
                            continue
                        user_exists = self._conn.execute(
                            "SELECT 1 FROM users WHERE id = ?", (str(s.get("userId") or ""),)
                        ).fetchone()
                        if not user_exists:
                            continue
                        self._conn.execute(
                            """
                            INSERT OR REPLACE INTO sessions
                                (id, user_id, username, label, token_prefix, token_hash, created_at, last_used_at, expires_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                            """,
                            (
                                str(s["id"]),
                                str(s["userId"]),
                                str(s.get("username") or "admin"),
                                str(s.get("label") or "默认设备"),
                                str(s.get("tokenPrefix") or ""),
                                str(s["tokenHash"]),
                                str(s.get("createdAt") or now),
                                str(s.get("lastUsedAt") or now),
                                str(s.get("expiresAt") or iso_after_days(SESSION_TTL_DAYS)),
                            ),
                        )
                if isinstance(raw.get("apiTokens"), list):
                    for t in raw["apiTokens"]:
                        if not isinstance(t, dict) or not t.get("id") or not t.get("tokenHash"):
                            continue
                        user_exists = self._conn.execute(
                            "SELECT 1 FROM users WHERE id = ?", (str(t.get("userId") or ""),)
                        ).fetchone()
                        if not user_exists:
                            continue
                        self._conn.execute(
                            """
                            INSERT OR REPLACE INTO api_tokens
                                (id, user_id, username, name, token_prefix, token_hash, created_at, last_used_at, expires_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                            """,
                            (
                                str(t["id"]),
                                str(t["userId"]),
                                str(t.get("username") or "admin"),
                                str(t.get("name") or "API Token"),
                                str(t.get("tokenPrefix") or ""),
                                str(t["tokenHash"]),
                                str(t.get("createdAt") or now),
                                t.get("lastUsedAt"),
                                t.get("expiresAt"),
                            ),
                        )

            if isinstance(raw.get("recipes"), list):
                self._replace_recipes_locked(raw["recipes"])
            if isinstance(raw.get("events"), list):
                self._replace_events_locked(raw["events"])

            if isinstance(raw.get("inviteToken"), str) and raw["inviteToken"].strip():
                self.set_kv("inviteToken", raw["inviteToken"].strip())
            if isinstance(raw.get("activeEventId"), str):
                self.set_kv("activeEventId", raw["activeEventId"])
            if isinstance(raw.get("tags"), list):
                self.set_kv("tags", raw["tags"])
            if isinstance(raw.get("friendTaboos"), list):
                self.set_kv("friendTaboos", raw["friendTaboos"])
            if isinstance(raw.get("pantryStaples"), list):
                self.set_kv("pantryStaples", normalize_string_list(raw["pantryStaples"]))
            if isinstance(raw.get("quickMiscItems"), list):
                self.set_kv("quickMiscItems", normalize_string_list(raw["quickMiscItems"]))
            if isinstance(raw.get("quickFridgePicks"), dict):
                self.set_kv("quickFridgePicks", normalize_fridge_picks(raw["quickFridgePicks"]))
            if isinstance(raw.get("aisleCategories"), list) and len(raw["aisleCategories"]) > 0:
                self.set_kv("aisleCategories", raw["aisleCategories"])
            if isinstance(raw.get("ingredientZoneMap"), dict):
                self.set_kv("ingredientZoneMap", raw["ingredientZoneMap"])
            if isinstance(raw.get("fridgeItems"), list):
                self.set_kv("fridgeItems", normalize_inventory_items(raw["fridgeItems"]))
            if isinstance(raw.get("shoppingItems"), list):
                self.set_kv("shoppingItems", normalize_inventory_items(raw["shoppingItems"]))

            self.set_kv("_initialized", True)

    def _ensure_defaults(self) -> None:
        now = iso_now()
        with self._lock, self._conn:
            # Ensure default admin exists
            admin_name = self.settings.admin_username
            exists = self._conn.execute(
                "SELECT 1 FROM users WHERE LOWER(username) = LOWER(?)", (admin_name,)
            ).fetchone()
            if not exists:
                salt, digest = hash_password(self.settings.admin_password)
                self._conn.execute(
                    """
                    INSERT INTO users (id, username, role, password_salt, password_hash, created_at, updated_at)
                    VALUES (?, ?, 'owner', ?, ?, ?, ?)
                    """,
                    (f"usr-{admin_name.lower()}", admin_name, salt, digest, now, now),
                )

            if self.settings.invite_token:
                self.set_kv("inviteToken", self.settings.invite_token)
            elif not self.has_kv("inviteToken"):
                self.set_kv("inviteToken", generate_invite_token())

            if not self.has_kv("activeEventId"):
                self.set_kv("activeEventId", "")
            if not self.has_kv("tags"):
                self.set_kv("tags", [])
            if not self.has_kv("friendTaboos"):
                self.set_kv("friendTaboos", [])
            if not self.has_kv("pantryStaples"):
                self.set_kv("pantryStaples", list(DEFAULT_PANTRY_STAPLES))
            if not self.has_kv("quickMiscItems"):
                self.set_kv("quickMiscItems", list(DEFAULT_QUICK_MISC_ITEMS))
            if not self.has_kv("quickFridgePicks"):
                self.set_kv("quickFridgePicks", normalize_fridge_picks(None))
            if not self.has_kv("_initialized"):
                self.set_kv("_initialized", True)

    # ------------------------------------------------------------------
    # Users, Sessions & API Tokens
    # ------------------------------------------------------------------
    def list_users_sanitized(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT id, username, role, created_at, updated_at FROM users ORDER BY rowid ASC"
            ).fetchall()
        return [
            {
                "id": r["id"],
                "username": r["username"],
                "role": r["role"] or "owner",
                "createdAt": r["created_at"],
                "updatedAt": r["updated_at"],
            }
            for r in rows
        ]

    def get_user_by_username(self, username: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM users WHERE LOWER(username) = LOWER(?)", (username,)
            ).fetchone()
        return dict(row) if row else None

    def get_user_by_id(self, user_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None

    def create_user(self, username: str, password: str) -> list[dict[str, Any]]:
        salt, digest = hash_password(password)
        now = iso_now()
        user_id = f"usr-{secrets.token_hex(5)}"
        with self._lock, self._conn:
            self._conn.execute(
                """
                INSERT INTO users (id, username, role, password_salt, password_hash, created_at, updated_at)
                VALUES (?, ?, 'owner', ?, ?, ?, ?)
                """,
                (user_id, username, salt, digest, now, now),
            )
        return self.list_users_sanitized()

    def update_user_password(
        self, user_id: str, new_password: str, keep_session_id: str | None = None
    ) -> None:
        salt, digest = hash_password(new_password)
        now = iso_now()
        with self._lock, self._conn:
            self._conn.execute(
                "UPDATE users SET password_salt = ?, password_hash = ?, updated_at = ? WHERE id = ?",
                (salt, digest, now, user_id),
            )
            if keep_session_id:
                self._conn.execute(
                    "DELETE FROM sessions WHERE user_id = ? AND id != ?",
                    (user_id, keep_session_id),
                )

    def delete_user(self, user_id: str) -> list[dict[str, Any]]:
        with self._lock, self._conn:
            self._conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        self.revoke_download_tickets_for_user(user_id)
        return self.list_users_sanitized()

    def issue_session(self, user: dict[str, Any], device_label: str = "") -> tuple[str, dict[str, Any]]:
        raw_token = generate_session_token()
        now = iso_now()
        expires_at = iso_after_days(SESSION_TTL_DAYS)
        session = {
            "id": f"ses-{secrets.token_hex(6)}",
            "userId": user["id"],
            "username": user["username"],
            "label": (device_label or "").strip()[:40] or "默认设备",
            "tokenPrefix": f"{raw_token[:10]}…",
            "tokenHash": hash_token(raw_token),
            "createdAt": now,
            "lastUsedAt": now,
            "expiresAt": expires_at,
        }
        with self._lock, self._conn:
            self._conn.execute(
                """
                INSERT INTO sessions
                    (id, user_id, username, label, token_prefix, token_hash, created_at, last_used_at, expires_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    session["id"],
                    session["userId"],
                    session["username"],
                    session["label"],
                    session["tokenPrefix"],
                    session["tokenHash"],
                    session["createdAt"],
                    session["lastUsedAt"],
                    session["expiresAt"],
                ),
            )
            # Keep at most 30 recent sessions per user
            rows = self._conn.execute(
                "SELECT id FROM sessions WHERE user_id = ? ORDER BY rowid ASC",
                (user["id"],),
            ).fetchall()
            if len(rows) > 30:
                to_drop = [r["id"] for r in rows[: len(rows) - 30]]
                self._conn.executemany("DELETE FROM sessions WHERE id = ?", [(sid,) for sid in to_drop])
        return raw_token, session

    def revoke_session_by_raw_token(self, raw_token: str) -> None:
        if not raw_token:
            return
        digest = hash_token(raw_token)
        with self._lock, self._conn:
            self._conn.execute("DELETE FROM sessions WHERE token_hash = ?", (digest,))

    def list_api_tokens_sanitized(self) -> list[dict[str, Any]]:
        now_ts = time.time()
        with self._lock:
            rows = self._conn.execute(
                "SELECT id, name, username, token_prefix, created_at, last_used_at, expires_at FROM api_tokens ORDER BY rowid DESC"
            ).fetchall()
        return [
            {
                "id": r["id"],
                "name": r["name"],
                "username": r["username"],
                "tokenPrefix": r["token_prefix"],
                "createdAt": r["created_at"],
                "lastUsedAt": r["last_used_at"],
                "expiresAt": r["expires_at"],
                "expired": is_expired(r["expires_at"], now_ts),
            }
            for r in rows
        ]

    def create_api_token(
        self, auth: AuthContext, name: str, expires_in_days: float = 0
    ) -> tuple[str, dict[str, Any], list[dict[str, Any]]]:
        raw_token = generate_api_token()
        now = iso_now()
        expires_at = iso_after_days(expires_in_days) if expires_in_days > 0 else None
        token_id = f"tok-{secrets.token_hex(6)}"
        prefix = f"{raw_token[:10]}…{raw_token[-4:]}"
        with self._lock, self._conn:
            self._conn.execute(
                """
                INSERT INTO api_tokens
                    (id, user_id, username, name, token_prefix, token_hash, created_at, last_used_at, expires_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)
                """,
                (
                    token_id,
                    auth.user["id"],
                    auth.user["username"],
                    name,
                    prefix,
                    hash_token(raw_token),
                    now,
                    expires_at,
                ),
            )
        token_info = {
            "id": token_id,
            "name": name,
            "username": auth.user["username"],
            "tokenPrefix": prefix,
            "createdAt": now,
            "lastUsedAt": None,
            "expiresAt": expires_at,
            "expired": False,
        }
        return raw_token, token_info, self.list_api_tokens_sanitized()

    def revoke_api_token(self, token_id: str) -> list[dict[str, Any]]:
        with self._lock, self._conn:
            self._conn.execute("DELETE FROM api_tokens WHERE id = ?", (token_id,))
        return self.list_api_tokens_sanitized()

    def authenticate_token(self, raw_token: str) -> AuthContext | None:
        if not raw_token:
            return None
        digest = hash_token(raw_token)
        now_ts = time.time()
        now_iso = iso_now()

        with self._lock, self._conn:
            # 1. Check login session
            sess = self._conn.execute(
                "SELECT * FROM sessions WHERE token_hash = ?", (digest,)
            ).fetchone()
            if sess:
                if is_expired(sess["expires_at"], now_ts):
                    self._conn.execute("DELETE FROM sessions WHERE id = ?", (sess["id"],))
                    return None
                user_row = self._conn.execute(
                    "SELECT id, username, role FROM users WHERE id = ?", (sess["user_id"],)
                ).fetchone()
                new_exp = iso_after_days(SESSION_TTL_DAYS)
                self._conn.execute(
                    "UPDATE sessions SET last_used_at = ?, expires_at = ? WHERE id = ?",
                    (now_iso, new_exp, sess["id"]),
                )
                user = (
                    {"id": user_row["id"], "username": user_row["username"], "role": user_row["role"] or "owner"}
                    if user_row
                    else {"id": sess["user_id"], "username": sess["username"], "role": "owner"}
                )
                return AuthContext(auth_type="session", session_id=sess["id"], user=user)

            # 2. Check API token
            tok = self._conn.execute(
                "SELECT * FROM api_tokens WHERE token_hash = ?", (digest,)
            ).fetchone()
            if tok:
                if is_expired(tok["expires_at"], now_ts):
                    return None
                user_row = self._conn.execute(
                    "SELECT id, username, role FROM users WHERE id = ?", (tok["user_id"],)
                ).fetchone()
                self._conn.execute(
                    "UPDATE api_tokens SET last_used_at = ? WHERE id = ?", (now_iso, tok["id"])
                )
                user = (
                    {"id": user_row["id"], "username": user_row["username"], "role": user_row["role"] or "owner"}
                    if user_row
                    else {"id": tok["user_id"], "username": tok["username"], "role": "owner"}
                )
                return AuthContext(
                    auth_type="api_token",
                    token_id=tok["id"],
                    token_name=tok["name"],
                    user=user,
                )

        return None

    # ------------------------------------------------------------------
    # Download Tickets (short-lived in-memory tickets for APK downloads)
    # ------------------------------------------------------------------
    def _prune_download_tickets(self) -> None:
        now = time.time()
        expired = [k for k, rec in self._download_tickets.items() if rec.expires_at <= now]
        for k in expired:
            self._download_tickets.pop(k, None)

    def issue_download_ticket(self, auth: AuthContext) -> dict[str, Any]:
        with self._lock:
            self._prune_download_tickets()
            ticket = generate_download_ticket()
            exp_ts = time.time() + DOWNLOAD_TICKET_TTL_SECONDS
            self._download_tickets[ticket] = DownloadTicket(
                user_id=auth.user["id"],
                username=auth.user["username"],
                expires_at=exp_ts,
            )
            exp_iso = datetime.fromtimestamp(exp_ts, tz=datetime.now().astimezone().tzinfo).astimezone(
                tz=None
            )
            _ = exp_iso
            exp_utc = iso_after_days(DOWNLOAD_TICKET_TTL_SECONDS / 86400.0)
            return {
                "ok": True,
                "ticket": ticket,
                "expiresAt": exp_utc,
                "expiresInSeconds": DOWNLOAD_TICKET_TTL_SECONDS,
            }

    def revoke_download_tickets_for_user(self, user_id: str) -> None:
        with self._lock:
            drop = [k for k, rec in self._download_tickets.items() if rec.user_id == user_id]
            for k in drop:
                self._download_tickets.pop(k, None)

    def verify_download_access(self, raw_token: str = "", ticket: str = "") -> dict[str, Any]:
        if raw_token:
            auth = self.authenticate_token(raw_token)
            if auth:
                return {"ok": True, "username": auth.user["username"], "via": auth.auth_type}
        clean_ticket = ticket.strip()
        if clean_ticket:
            with self._lock:
                self._prune_download_tickets()
                rec = self._download_tickets.get(clean_ticket)
                if rec and rec.expires_at > time.time():
                    if self.get_user_by_id(rec.user_id):
                        return {"ok": True, "username": rec.username, "via": "download_ticket"}
                self._download_tickets.pop(clean_ticket, None)
        return {"ok": False}

    # ------------------------------------------------------------------
    # Recipes
    # ------------------------------------------------------------------
    def list_recipes(self, *, exclude_drafts: bool = False) -> list[dict[str, Any]]:
        sql = "SELECT data_json FROM recipes"
        if exclude_drafts:
            sql += " WHERE is_draft = 0"
        sql += " ORDER BY sort_order ASC, rowid ASC"
        with self._lock:
            rows = self._conn.execute(sql).fetchall()
        return [json.loads(r["data_json"]) for r in rows]

    def upsert_recipe(self, recipe: dict[str, Any]) -> None:
        rid = str(recipe["id"])
        title = str(recipe.get("title") or "")
        is_draft = 1 if recipe.get("isDraft") else 0
        updated_at = str(recipe.get("updatedAt") or format_today_iso())
        data_json = json.dumps(recipe, ensure_ascii=False)
        with self._lock, self._conn:
            existing = self._conn.execute(
                "SELECT sort_order FROM recipes WHERE id = ?", (rid,)
            ).fetchone()
            if existing:
                sort_order = existing["sort_order"]
            else:
                min_row = self._conn.execute("SELECT MIN(sort_order) AS m FROM recipes").fetchone()
                sort_order = (min_row["m"] - 1) if (min_row and min_row["m"] is not None) else 0
            self._conn.execute(
                """
                INSERT INTO recipes (id, title, is_draft, sort_order, updated_at, data_json)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    title = excluded.title,
                    is_draft = excluded.is_draft,
                    updated_at = excluded.updated_at,
                    data_json = excluded.data_json
                """,
                (rid, title, is_draft, sort_order, updated_at, data_json),
            )

    def delete_recipe(self, recipe_id: str) -> None:
        with self._lock, self._conn:
            self._conn.execute("DELETE FROM recipes WHERE id = ?", (recipe_id,))

    def _replace_recipes_locked(self, recipes: list[dict[str, Any]]) -> int:
        self._conn.execute("DELETE FROM recipes")
        count = 0
        seen: set[str] = set()
        for idx, r in enumerate(recipes):
            if not isinstance(r, dict) or not r.get("id"):
                continue
            rid = str(r["id"])
            if rid in seen:
                continue
            seen.add(rid)
            self._conn.execute(
                """
                INSERT INTO recipes (id, title, is_draft, sort_order, updated_at, data_json)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    rid,
                    str(r.get("title") or ""),
                    1 if r.get("isDraft") else 0,
                    idx,
                    str(r.get("updatedAt") or format_today_iso()),
                    json.dumps(r, ensure_ascii=False),
                ),
            )
            count += 1
        return count

    def bulk_save_recipes(self, recipes: list[dict[str, Any]], mode: str = "replace") -> int:
        with self._lock, self._conn:
            if mode == "append":
                max_row = self._conn.execute("SELECT MAX(sort_order) AS m FROM recipes").fetchone()
                next_order = (max_row["m"] + 1) if (max_row and max_row["m"] is not None) else 0
                for r in recipes:
                    if not isinstance(r, dict) or not r.get("id"):
                        continue
                    rid = str(r["id"])
                    existing = self._conn.execute(
                        "SELECT sort_order FROM recipes WHERE id = ?", (rid,)
                    ).fetchone()
                    order = existing["sort_order"] if existing else next_order
                    if not existing:
                        next_order += 1
                    self._conn.execute(
                        """
                        INSERT INTO recipes (id, title, is_draft, sort_order, updated_at, data_json)
                        VALUES (?, ?, ?, ?, ?, ?)
                        ON CONFLICT(id) DO UPDATE SET
                            title = excluded.title,
                            is_draft = excluded.is_draft,
                            updated_at = excluded.updated_at,
                            data_json = excluded.data_json
                        """,
                        (
                            rid,
                            str(r.get("title") or ""),
                            1 if r.get("isDraft") else 0,
                            order,
                            str(r.get("updatedAt") or format_today_iso()),
                            json.dumps(r, ensure_ascii=False),
                        ),
                    )
                row = self._conn.execute("SELECT COUNT(*) AS c FROM recipes").fetchone()
                return int(row["c"])
            return self._replace_recipes_locked(recipes)

    # ------------------------------------------------------------------
    # Events
    # ------------------------------------------------------------------
    def list_events(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT data_json FROM events ORDER BY sort_order ASC, rowid ASC"
            ).fetchall()
        return [json.loads(r["data_json"]) for r in rows]

    def _replace_events_locked(self, events: list[dict[str, Any]]) -> None:
        self._conn.execute("DELETE FROM events")
        seen: set[str] = set()
        for idx, evt in enumerate(events):
            if not isinstance(evt, dict) or not evt.get("id"):
                continue
            eid = str(evt["id"])
            if eid in seen:
                continue
            seen.add(eid)
            self._conn.execute(
                """
                INSERT INTO events (id, title, meal_date, status, sort_order, data_json)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    eid,
                    str(evt.get("title") or ""),
                    str(evt.get("mealDate") or ""),
                    str(evt.get("status") or "open"),
                    idx,
                    json.dumps(evt, ensure_ascii=False),
                ),
            )

    def save_events(
        self, events: list[dict[str, Any]] | None = None, active_event_id: str | None = None
    ) -> None:
        with self._lock, self._conn:
            if events is not None:
                self._replace_events_locked(events)
            if active_event_id is not None:
                self.set_kv("activeEventId", active_event_id)

    def upsert_event_front(self, event: dict[str, Any], set_active: bool = False) -> None:
        eid = str(event["id"])
        with self._lock, self._conn:
            existing = self._conn.execute(
                "SELECT sort_order FROM events WHERE id = ?", (eid,)
            ).fetchone()
            if existing:
                sort_order = existing["sort_order"]
            else:
                min_row = self._conn.execute("SELECT MIN(sort_order) AS m FROM events").fetchone()
                sort_order = (min_row["m"] - 1) if (min_row and min_row["m"] is not None) else 0
            self._conn.execute(
                """
                INSERT INTO events (id, title, meal_date, status, sort_order, data_json)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    title = excluded.title,
                    meal_date = excluded.meal_date,
                    status = excluded.status,
                    data_json = excluded.data_json
                """,
                (
                    eid,
                    str(event.get("title") or ""),
                    str(event.get("mealDate") or ""),
                    str(event.get("status") or "open"),
                    sort_order,
                    json.dumps(event, ensure_ascii=False),
                ),
            )
            if set_active:
                self.set_kv("activeEventId", eid)

    def resolve_ongoing_event(self, requested_event_id: str = "") -> dict[str, Any] | None:
        events = self.list_events()
        if requested_event_id:
            for e in events:
                if e.get("id") == requested_event_id:
                    return e
        active_id = str(self.get_kv("activeEventId", "") or "")
        if active_id:
            for e in events:
                if e.get("id") == active_id and e.get("status") != "done":
                    return e
        for e in events:
            if e.get("status") != "done":
                return e
        return None

    # ------------------------------------------------------------------
    # Space Metadata & Full Snapshot
    # ------------------------------------------------------------------
    def get_invite_token(self) -> str:
        return str(self.get_kv("inviteToken", "") or "")

    def rotate_invite_token(self) -> str:
        token = generate_invite_token()
        with self._lock, self._conn:
            self.set_kv("inviteToken", token)
        return token

    def patch_space_meta(self, patch: dict[str, Any]) -> None:
        with self._lock, self._conn:
            if isinstance(patch.get("tags"), list):
                self.set_kv("tags", patch["tags"])
            if isinstance(patch.get("friendTaboos"), list):
                self.set_kv("friendTaboos", patch["friendTaboos"])
            if isinstance(patch.get("fridgeItems"), list):
                self.set_kv("fridgeItems", normalize_inventory_items(patch["fridgeItems"]))
            if isinstance(patch.get("shoppingItems"), list):
                self.set_kv("shoppingItems", normalize_inventory_items(patch["shoppingItems"]))
            if isinstance(patch.get("pantryStaples"), list):
                self.set_kv("pantryStaples", normalize_string_list(patch["pantryStaples"]))
            if isinstance(patch.get("quickMiscItems"), list):
                self.set_kv("quickMiscItems", normalize_string_list(patch["quickMiscItems"]))
            if isinstance(patch.get("quickFridgePicks"), dict):
                self.set_kv("quickFridgePicks", normalize_fridge_picks(patch["quickFridgePicks"]))
            if isinstance(patch.get("aisleCategories"), list):
                self.set_kv("aisleCategories", patch["aisleCategories"])
            if isinstance(patch.get("ingredientZoneMap"), dict):
                self.set_kv("ingredientZoneMap", patch["ingredientZoneMap"])

    def add_friend_taboo(self, rule: str) -> list[str]:
        clean = rule.strip()[:60]
        with self._lock, self._conn:
            current = list(self.get_kv("friendTaboos", []) or [])
            if clean and clean not in current:
                current.append(clean)
                self.set_kv("friendTaboos", current)
            return current

    def build_pull_payload(self, auth: AuthContext) -> dict[str, Any]:
        with self._lock:
            payload: dict[str, Any] = {
                "ok": True,
                "authenticated": True,
                "role": "owner",
                "user": auth.user,
                "authType": auth.auth_type,
                "inviteToken": self.get_invite_token(),
                "recipes": self.list_recipes(),
                "tags": self.get_kv("tags", []),
                "events": self.list_events(),
                "activeEventId": self.get_kv("activeEventId", ""),
                "friendTaboos": self.get_kv("friendTaboos", []),
                "pantryStaples": self.get_kv("pantryStaples", list(DEFAULT_PANTRY_STAPLES)),
                "quickMiscItems": self.get_kv("quickMiscItems", list(DEFAULT_QUICK_MISC_ITEMS)),
                "quickFridgePicks": self.get_kv("quickFridgePicks", normalize_fridge_picks(None)),
                "apiTokens": self.list_api_tokens_sanitized(),
                "users": self.list_users_sanitized(),
            }
            if self.has_kv("fridgeItems"):
                payload["fridgeItems"] = self.get_kv("fridgeItems", [])
            if self.has_kv("shoppingItems"):
                payload["shoppingItems"] = self.get_kv("shoppingItems", [])
            aisles = self.get_kv("aisleCategories")
            if isinstance(aisles, list) and len(aisles) > 0:
                payload["aisleCategories"] = aisles
            zone_map = self.get_kv("ingredientZoneMap")
            if isinstance(zone_map, dict):
                payload["ingredientZoneMap"] = zone_map
            return payload

    def health_stats(self) -> dict[str, Any]:
        with self._lock:
            users_count = self._conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
            recipes_count = self._conn.execute("SELECT COUNT(*) AS c FROM recipes").fetchone()["c"]
            events_count = self._conn.execute("SELECT COUNT(*) AS c FROM events").fetchone()["c"]
            tags = self.get_kv("tags", [])
            taboos = self.get_kv("friendTaboos", [])
        return {
            "ok": True,
            "authEnabled": True,
            "storage": "sqlite",
            "usersCount": int(users_count),
            "recipesCount": int(recipes_count),
            "tagsCount": len(tags) if isinstance(tags, list) else 0,
            "eventsCount": int(events_count),
            "friendTaboosCount": len(taboos) if isinstance(taboos, list) else 0,
        }
