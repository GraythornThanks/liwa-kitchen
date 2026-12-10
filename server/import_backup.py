#!/usr/bin/env python3
"""Import a backup .zip or .json file into the SQLite kitchen database."""

from __future__ import annotations

import json
import sys
import zipfile
from pathlib import Path

from app.config import Settings
from app.database import KitchenDatabase


def read_backup_json(file_path: Path) -> dict:
    if not file_path.exists():
        raise FileNotFoundError(f"Backup file not found: {file_path}")
    if file_path.suffix.lower() == ".zip":
        with zipfile.ZipFile(file_path, "r") as zf:
            json_names = [n for n in zf.namelist() if n.lower().endswith(".json")]
            if not json_names:
                raise ValueError(f"No .json file found inside zip: {file_path}")
            return json.loads(zf.read(json_names[0]).decode("utf-8"))
    return json.loads(file_path.read_text(encoding="utf-8"))


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: python import_backup.py <backup.zip|backup.json> [target-kitchen.db]", file=sys.stderr)
        return 1

    input_path = Path(sys.argv[1]).resolve()
    base_settings = Settings.from_env()
    target_db = Path(sys.argv[2]).resolve() if len(sys.argv) >= 3 else base_settings.db_file

    backup = read_backup_json(input_path)
    if not isinstance(backup, dict) or not isinstance(backup.get("recipes"), list):
        raise ValueError("Invalid backup JSON: missing recipes array")

    settings = Settings(
        host=base_settings.host,
        port=base_settings.port,
        db_file=target_db,
        legacy_data_file=Path("/nonexistent-legacy-skip.json"),
        admin_username=base_settings.admin_username,
        admin_password=base_settings.admin_password,
        invite_token=base_settings.invite_token,
    )
    db = KitchenDatabase(settings)
    try:
        db.import_state_dict(backup, overwrite_users=False)
        stats = db.health_stats()
        print(
            json.dumps(
                {
                    "ok": True,
                    "dbFile": str(target_db),
                    "users": [u["username"] for u in db.list_users_sanitized()],
                    "recipes": stats["recipesCount"],
                    "tags": stats["tagsCount"],
                    "events": stats["eventsCount"],
                    "friendTaboos": stats["friendTaboosCount"],
                    "activeEventId": db.get_kv("activeEventId", ""),
                    "inviteToken": db.get_invite_token(),
                },
                ensure_ascii=False,
                indent=2,
            )
        )
    finally:
        db.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
