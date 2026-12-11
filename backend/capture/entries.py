import math
from datetime import date

from backend.constants import (
    BATCH_RECORD_TYPES,
    PENDING_CATEGORY,
    TRANSACTION_TYPES,
    TYPE_EXPENSE,
    TYPE_MEAL,
)
from backend.diet.store import insert_meal, optional_meal_time, resolve_meal_type
from backend.ledger.transactions import insert_transaction


def normalize_batch_record(record: dict, config: dict, *, allow_empty_foods: bool = False) -> dict:
    record_type = str(record.get("record_type") or "").strip()
    if record_type not in BATCH_RECORD_TYPES:
        raise ValueError(f"批量记录类型无效：{record_type}")
    record_date = str(record.get("date") or "").strip()
    try:
        date.fromisoformat(record_date)
    except ValueError as exc:
        raise ValueError("批量记录日期必须是 YYYY-MM-DD") from exc
    description = str(record.get("description") or "").strip()
    if not description:
        raise ValueError("批量记录缺少描述")

    confidence = float(record.get("confidence") or 0)
    confidence = confidence if math.isfinite(confidence) else 0.0
    normalized = {
        "record_type": record_type,
        "date": record_date,
        "description": description,
        "notes": str(record.get("notes") or "").strip() or None,
        "confidence": confidence,
    }
    if record_type == TYPE_MEAL:
        normalized["time"] = optional_meal_time(record.get("time"))
        normalized["meal_type"] = resolve_meal_type(record.get("meal_type"), normalized["time"])
        normalized["foods"] = record.get("foods") or []
        has_food = any(str(food.get("food_name") or "").strip() for food in normalized["foods"])
        if not has_food and not allow_empty_foods:
            raise ValueError("批量饮食记录缺少食物清单")
        return normalized

    amount = float(record.get("amount") or 0)
    if not math.isfinite(amount) or amount <= 0:
        raise ValueError("批量账目金额必须大于 0")
    category = str(record.get("category") or "").strip() or None
    subcategory = str(record.get("subcategory") or "").strip() or None
    if record_type == TYPE_EXPENSE and category == PENDING_CATEGORY:
        subcategory = PENDING_CATEGORY
    elif category:
        categories = config.get(record_type, {})
        if category not in categories:
            raise ValueError(f"{record_type}分类不存在：{category}")
        valid_subcategories = categories.get(category) or []
        if valid_subcategories and subcategory not in valid_subcategories:
            raise ValueError(f"{category} 的子类别不存在：{subcategory or '空'}")
        if not valid_subcategories:
            subcategory = None
    normalized.update(
        {
            "amount": amount,
            "category": category,
            "subcategory": subcategory,
            "reviewed": True,
        }
    )
    return normalized


def insert_record(conn, record: dict, *, allow_empty_foods: bool = False) -> int:
    record_type = str(record.get("record_type") or "").strip()
    if record_type == TYPE_MEAL:
        return insert_meal(
            conn,
            date=str(record.get("date") or "").strip(),
            time=str(record.get("time") or "").strip(),
            meal_type=record.get("meal_type"),
            description=str(record.get("description") or "").strip(),
            notes=record.get("notes"),
            confidence=record.get("confidence"),
            foods=record.get("foods") or [],
            allow_empty_foods=allow_empty_foods,
        )
    if record_type not in TRANSACTION_TYPES:
        raise ValueError(f"不支持的批量记录类型：{record_type}")
    return insert_transaction(
        conn,
        record_type,
        str(record.get("description") or "").strip(),
        float(record.get("amount")),
        str(record.get("date") or "").strip(),
        category=record.get("category"),
        subcategory=record.get("subcategory"),
        notes=record.get("notes"),
        confidence=record.get("confidence"),
        reviewed=bool(record.get("reviewed")),
    )
