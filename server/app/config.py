from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

DEFAULT_PANTRY_STAPLES: list[str] = [
    "小葱",
    "生姜",
    "大蒜",
    "食用油",
    "食盐",
    "白砂糖",
    "鸡粉",
    "生抽",
    "老抽",
    "蚝油",
    "料酒",
    "香醋",
    "香油",
    "复合酱料",
    "香辛干料",
    "淀粉面粉",
]

DEFAULT_QUICK_MISC_ITEMS: list[str] = ["水", "纸", "牛奶", "时蔬"]

DEFAULT_QUICK_FRIDGE_PICKS: dict[str, list[str]] = {
    "冷藏": ["鸡蛋", "番茄", "豆腐", "西兰花", "青椒", "白萝卜", "鲫鱼", "金针菇", "小葱"],
    "冷冻": ["肥牛卷", "牛腩", "鸡中翅", "猪梅花肉", "五花肉", "虾仁", "水饺"],
    "常温": ["土豆", "洋葱", "紫菜", "可乐", "大蒜", "生姜"],
}

FRIDGE_ZONES: tuple[str, ...] = ("冷藏", "冷冻", "常温")


@dataclass(frozen=True)
class Settings:
    host: str = "0.0.0.0"
    port: int = 3001
    db_file: Path = Path("/data/kitchen.db")
    legacy_data_file: Path = Path("/data/kitchen-state.json")
    admin_username: str = "admin"
    admin_password: str = "108155"
    invite_token: str = ""
    max_body_bytes: int = 10 * 1024 * 1024

    @classmethod
    def from_env(cls) -> Settings:
        return cls(
            host=os.getenv("HOST", "0.0.0.0"),
            port=int(os.getenv("PORT", "3001")),
            db_file=Path(os.getenv("DB_FILE", "/data/kitchen.db")).resolve(),
            legacy_data_file=Path(
                os.getenv("LEGACY_DATA_FILE") or os.getenv("DATA_FILE") or "/data/kitchen-state.json"
            ).resolve(),
            admin_username=(os.getenv("ADMIN_USERNAME", "admin").strip() or "admin"),
            admin_password=(os.getenv("ADMIN_PASSWORD", "108155").strip() or "108155"),
            invite_token=os.getenv("INVITE_TOKEN", "").strip(),
        )
