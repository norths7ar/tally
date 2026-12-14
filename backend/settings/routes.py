"""Editable application settings, independent from historical business records."""

import secrets

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response

from backend.auth import (
    SESSION_COOKIE,
    create_session_token,
    get_auth_config,
    require_api_auth,
)
from backend.llm import LLMClient, LLMError, auth_headers
from backend.settings.models import (
    AccessSettingsUpdate,
    ModelCatalog,
    ModelDiscovery,
    ModelSettingsUpdate,
    ModelTest,
    ModelTestResult,
    PromptSettingsUpdate,
    RecordSettingsUpdate,
    SettingsResponse,
    StoredSettings,
)
from backend.settings.store import (
    SettingsConflict,
    apply_model_settings,
    connection_secret,
    decrypt_secret,
    encrypt_secret,
    hash_password,
    public_settings,
    read_settings,
    resolve_preset,
    update_settings,
)

router = APIRouter(
    prefix="/api/settings",
    tags=["settings"],
    dependencies=[Depends(require_api_auth)],
)


def save(revision: str, change) -> SettingsResponse:
    try:
        return update_settings(revision, change)
    except SettingsConflict as exc:
        raise HTTPException(409, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.get("", response_model=SettingsResponse)
def settings(response: Response) -> SettingsResponse:
    response.headers["Cache-Control"] = "no-store"
    return public_settings()


@router.put("/model", response_model=SettingsResponse)
def update_model(body: ModelSettingsUpdate) -> SettingsResponse:
    return save(body.revision, lambda settings: apply_model_settings(settings, body))


@router.post("/model/discover")
def discover_models(body: ModelDiscovery) -> ModelCatalog:
    try:
        if body.api_key is None:
            _, settings = read_settings()
            key = decrypt_secret(connection_secret(settings, body.id, body.base_url))
        else:
            key = body.api_key.strip()
        endpoint = body.base_url.removesuffix("/responses") + "/models"
        response = httpx.get(
            endpoint, headers=auth_headers(body.base_url, key), timeout=15, follow_redirects=False
        )
        response.raise_for_status()
        data = response.json()["data"]
        models = sorted(
            {item["id"] for item in data if isinstance(item["id"], str) and item["id"].strip()}
        )
        return ModelCatalog(models=models)
    except LLMError as exc:
        raise HTTPException(422, str(exc)) from exc
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            502, f"读取模型列表失败（HTTP {exc.response.status_code}），可手动填写模型 ID"
        ) from exc
    except (httpx.HTTPError, httpx.InvalidURL, ValueError, TypeError, KeyError) as exc:
        raise HTTPException(502, "无法读取模型列表，请检查地址和密钥，或手动填写模型 ID") from exc


@router.post("/model/test")
def test_model(body: ModelTest) -> ModelTestResult:
    _, settings = read_settings()
    try:
        model = resolve_preset(settings, body.preset)
        with LLMClient(model.llm, model.api_key) as client:
            client.invoke_messages([{"role": "user", "content": "Reply with OK."}])
        return ModelTestResult(ok=True)
    except LLMError as exc:
        raise HTTPException(502, str(exc)) from exc
    except (ValueError, httpx.InvalidURL) as exc:
        raise HTTPException(422, "请检查模型配置和连接地址") from exc


@router.put("/records", response_model=SettingsResponse)
def update_records(body: RecordSettingsUpdate) -> SettingsResponse:
    def change(settings: StoredSettings) -> None:
        settings.records = body.records

    return save(body.revision, change)


@router.put("/access", response_model=SettingsResponse)
def update_access(
    body: AccessSettingsUpdate, request: Request, response: Response
) -> SettingsResponse:
    # A Secure cookie over plain HTTP can lock the user out of this local app.
    if body.enabled and body.cookie_secure and request.url.scheme != "https":
        raise HTTPException(422, "当前通过 HTTP 访问，不能启用仅 HTTPS 登录 Cookie")

    def change(settings: StoredSettings) -> None:
        access = settings.access
        password = access.password_hash
        if body.password is not None:
            password = hash_password(body.password)
        if body.enabled and not password:
            raise ValueError("启用访问密码前请设置密码")
        invalidate = (
            body.reset_sessions
            or body.password is not None
            or access.enabled != body.enabled
            or access.session_seconds != body.session_seconds
            or access.cookie_secure != body.cookie_secure
        )
        access.enabled = body.enabled
        access.password_hash = password
        access.cookie_secure = body.cookie_secure
        access.session_seconds = body.session_seconds
        if invalidate:
            settings.signing_key_encrypted = encrypt_secret(secrets.token_urlsafe(48))

    result = save(body.revision, change)
    config = get_auth_config()
    if config.enabled:
        # Keep the authorizing browser signed in; invalidate other sessions.
        response.set_cookie(
            SESSION_COOKIE,
            create_session_token(config),
            max_age=config.session_seconds,
            httponly=True,
            secure=config.cookie_secure,
            samesite="strict",
            path="/",
        )
    else:
        response.delete_cookie(SESSION_COOKIE, path="/")
    return result


@router.put("/prompts", response_model=SettingsResponse)
def update_prompts(body: PromptSettingsUpdate) -> SettingsResponse:
    def change(settings: StoredSettings) -> None:
        for name in body.prompts.model_fields_set:
            setattr(settings.prompts, name, getattr(body.prompts, name))

    return save(body.revision, change)
