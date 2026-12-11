from datetime import date as Date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator

from backend.auth import require_api_auth
from backend.capture import phrases, queue
from backend.db import IdempotencyConflict
from backend.diet.models import FoodInput
from backend.http import IdempotencyKey

router = APIRouter(
    prefix="/api/capture", tags=["capture"], dependencies=[Depends(require_api_auth)]
)


class CaptureInput(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    @field_validator("description", "text", check_fields=False)
    @classmethod
    def nonblank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("内容不能为空")
        return value


class CreateResponse(BaseModel):
    id: int
    duplicate: bool


class BatchRecord(CaptureInput):
    include: bool = True
    record_type: Literal["支出", "收入", "迁移", "饮食"]
    date: Date
    time: str | None = ""
    description: str = Field(min_length=1)
    amount: float | None = None
    category: str = ""
    subcategory: str = ""
    meal_type: str | None = None
    foods: list[FoodInput] = Field(default_factory=list)
    notes: str | None = None
    confidence: float = Field(default=0, ge=0, le=1)
    reasoning: str = ""


class CaptureSubmission(CaptureInput):
    text: str = Field(min_length=1)
    default_date: Date


class CaptureItem(BaseModel):
    id: int
    submission_id: int
    source_text: str
    original_text: str
    default_date: Date
    status: Literal["queued", "processing", "review", "failed"]
    record: BatchRecord | None
    reason: str
    created_at: str
    can_retry: bool


class PendingCaptureResponse(BaseModel):
    change_token: str
    items: list[CaptureItem]
    pending_count: int
    processing_count: int


class CaptureRetryResponse(BaseModel):
    id: int


class PhraseInput(CaptureInput):
    text: str = Field(min_length=1, max_length=80)


class CaptureSuggestion(BaseModel):
    text: str
    pinned: bool
    count: int


@router.post("/submissions", response_model=CreateResponse, status_code=202)
def submit_capture(body: CaptureSubmission, idempotency_key: IdempotencyKey) -> dict:
    try:
        return queue.submit(body.text, body.default_date.isoformat(), idempotency_key)
    except IdempotencyConflict as exc:
        raise HTTPException(409, str(exc)) from exc


@router.get("/pending", response_model=PendingCaptureResponse)
def pending_captures() -> dict:
    return queue.pending()


@router.post("/items/{item_id}/confirm", response_model=CreateResponse)
def confirm_capture(item_id: int, body: BatchRecord) -> dict:
    try:
        return queue.confirm(item_id, body.model_dump(mode="json"))
    except queue.CaptureNotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    except queue.CaptureConflict as exc:
        raise HTTPException(409, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.post("/items/{item_id}/retry", response_model=CaptureRetryResponse)
def retry_capture(item_id: int) -> dict:
    try:
        return queue.retry(item_id)
    except queue.CaptureNotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    except queue.CaptureConflict as exc:
        raise HTTPException(409, str(exc)) from exc


@router.post("/items/{item_id}/discard", status_code=204)
def discard_capture(item_id: int) -> None:
    try:
        queue.discard(item_id)
    except queue.CaptureNotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    except queue.CaptureConflict as exc:
        raise HTTPException(409, str(exc)) from exc


@router.get("/suggestions", response_model=list[CaptureSuggestion])
def capture_suggestions() -> list[dict]:
    return phrases.suggestions()


@router.put("/phrases", response_model=list[CaptureSuggestion])
def pin_phrase(body: PhraseInput) -> list[dict]:
    try:
        return phrases.pin(body.text)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.delete("/phrases", response_model=list[CaptureSuggestion])
def unpin_phrase(body: PhraseInput) -> list[dict]:
    return phrases.unpin(body.text)
