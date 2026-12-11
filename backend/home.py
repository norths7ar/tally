"""Read-only composition of summaries owned by the individual domains."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from backend.auth import require_api_auth
from backend.jobs.store import application_counts
from backend.ledger.analysis import get_cash_expense_summary

router = APIRouter(prefix="/api/home", tags=["home"], dependencies=[Depends(require_api_auth)])


class HomeSummary(BaseModel):
    today_expense: float
    month_expense: float
    today_applications: int
    total_applications: int


@router.get("/summary", response_model=HomeSummary)
def home_summary() -> dict:
    return {**get_cash_expense_summary(), **application_counts()}
