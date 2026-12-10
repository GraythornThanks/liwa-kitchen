from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    username: str = ""
    password: str = ""
    accessToken: str = ""
    deviceLabel: str = ""


class ChangePasswordRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    currentPassword: str = ""
    newPassword: str = ""
    newPasscode: str = ""


class CreateUserRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    username: str = ""
    password: str = ""


class CreateApiTokenRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = ""
    expiresInDays: float = 0


class BulkRecipesRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    mode: Literal["replace", "append"] = "replace"
    recipes: list[dict[str, Any]] = Field(default_factory=list)


class SaveEventsRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    events: list[dict[str, Any]] | None = None
    activeEventId: str | None = None


class ActiveEventRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    activeEventId: str = ""


class SpaceMetaPatchRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    tags: list[str] | None = None
    friendTaboos: list[str] | None = None
    fridgeItems: list[dict[str, Any]] | None = None
    shoppingItems: list[dict[str, Any]] | None = None
    pantryStaples: list[str] | None = None
    quickMiscItems: list[str] | None = None
    quickFridgePicks: dict[str, list[str]] | None = None
    aisleCategories: list[str] | None = None
    ingredientZoneMap: dict[str, str] | None = None


class InviteOrderRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    inviteToken: str = ""
    eventId: str = ""
    op: Literal["orderOrSecond", "updateNote", "removeDish"] = "orderOrSecond"
    recipeId: str = ""
    orderedBy: str = "好友"
    note: str | None = None
    portions: int | None = None


class InviteTabooRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    inviteToken: str = ""
    eventId: str = ""
    tabooRule: str = ""
