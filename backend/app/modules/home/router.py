import json
import logging
import os
from datetime import date, datetime
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.dependencies import get_tenant_db as get_async_session
from app.core.time import utcnow
from app.modules.home.models import UserDashboardPreference
from app.modules.home.schemas import (
    HomeHubResponse,
    PreferenceUpdateResponse,
    UserDashboardPreferenceResponse,
    UserDashboardPreferenceUpdate,
    WidgetConfigItem,
    get_default_widgets_for_role,
    resolve_role_preset_name,
)
from app.modules.notifications.models import Notification
from app.modules.purchase.models import ImportOperation, OperationNote
from app.modules.sales.margin_engine import is_valid_sale_status as _is_valid_sale_status
from app.modules.sales.models import Sale
from app.modules.tasks.models import Task

logger = logging.getLogger(__name__)

router = APIRouter()


def _extract_auth_context(request: Request) -> tuple[str, str, bool, int]:
    """Extract authoritative user identity, role, and active company ID from request state.

    Enforces strict authentication: missing user identity raises HTTP 401 Unauthorized.
    In development and testing environments, allows fallback to standard dev/testing
    headers (X-User-Id, X-Test-User-Id, X-User-Role, X-Is-Superuser, X-Company-Id) if request.state is not set.
    """
    user = getattr(request.state, "user", None)
    user_id: Optional[str] = None
    user_role = "user"
    is_superuser = False

    if isinstance(user, dict):
        user_id = user.get("id")
        user_role = user.get("role", "user")
        is_superuser = bool(user.get("is_superuser", False))
    elif user is not None:
        user_id = getattr(user, "id", None)
        user_role = getattr(user, "role", "user")
        is_superuser = bool(getattr(user, "is_superuser", False))

    # Dev/testing header fallback only active in development or test runs
    is_dev_or_test = (
        getattr(settings, "ENV", "development") in ("development", "test")
        or os.environ.get("PYTEST_CURRENT_TEST") is not None
    )
    if not user_id and is_dev_or_test:
        headers = getattr(request, "headers", None)
        if headers is not None:
            user_id = headers.get("X-User-Id") or headers.get("X-Test-User-Id")
            if user_id:
                user_role = headers.get("X-User-Role", user_role)
                is_superuser = str(headers.get("X-Is-Superuser", "false")).lower() in ("true", "1")

    # Enforce strict 401 Unauthorized when identity is absent
    if not user_id or not str(user_id).strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuário não autenticado.",
        )

    company = getattr(request.state, "company", None)
    company_id: Optional[int] = None
    if isinstance(company, dict):
        company_id = company.get("id")
    elif company is not None and hasattr(company, "id"):
        company_id = getattr(company, "id")

    # Dev/testing header fallback for company
    if not company_id and is_dev_or_test:
        headers = getattr(request, "headers", None)
        if headers is not None:
            header_cid = headers.get("X-Company-Id")
            if header_cid and str(header_cid).isdigit():
                company_id = int(header_cid)

    if not company_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Contexto de empresa não fornecido.",
        )

    try:
        validated_company_id = int(company_id)
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Contexto de empresa inválido.",
        )

    return str(user_id), str(user_role), bool(is_superuser), validated_company_id


# ============================================================================
# HOME COCKPIT HUB (100% PRESERVED & BACKWARD COMPATIBLE)
# ============================================================================

@router.get("/hub", response_model=HomeHubResponse)
async def get_home_hub(
    request: Request,
    db: AsyncSession = Depends(get_async_session)
) -> Dict[str, Any]:
    """
    Retorna os dados agregados para o dashboard Home 360 (Camadas: Individual e Equipe)
    """
    user_data = getattr(request.state, "user", {}) or {}
    user_id = user_data.get("id")
    if not user_id:
        # Dev fallback if no auth
        user_id = "test-user-id"
        
    user_role = user_data.get("role", "user")
    company_data = getattr(request.state, "company", {}) or {}
    company_id = company_data["id"] if isinstance(company_data, dict) else company_data.id

    # --- CAMADA: INDIVIDUAL ---
    
    # 1. Tarefas Pendentes (atribuídas ao usuário e não concluídas)
    # Assumindo query básica para owner_id ou 'todo'/'in_progress'
    stmt_tasks = select(func.count(Task.id)).where(
        Task.company_id == company_id,
        Task.owner_id == user_id,
        Task.status.in_(["todo", "in_progress"])
    )
    pending_tasks_count = (await db.execute(stmt_tasks)).scalar() or 0
    
    # 2. Próxima tarefa (mais urgente com base no due_date)
    stmt_next_task = select(Task).where(
        Task.company_id == company_id,
        Task.owner_id == user_id,
        Task.status.in_(["todo", "in_progress"]),
        Task.due_date.is_not(None)
    ).order_by(Task.due_date.asc()).limit(1)
    
    next_task_obj = (await db.execute(stmt_next_task)).scalars().first()
    next_task = None
    if next_task_obj:
        next_task = {
            "title": next_task_obj.title,
            "due_date": next_task_obj.due_date.isoformat() if next_task_obj.due_date else None,
            "priority": next_task_obj.priority
        }

    # 3. Notificações Não Lidas
    # Assumo que as notificações não tenham user_id amarrado no model atual,
    # caso precisem, filtraremos. Hoje o Notification_model não tem user_id explicit.
    # Mas como é in-app, podemos pegar as não lidas globalmente, ou assumir 0 se a model mudar.
    try:
        stmt_notif = select(func.count(Notification.id)).where(
            Notification.company_id == company_id,
            Notification.is_read == False,
        )
        unread_notifications = (await db.execute(stmt_notif)).scalar() or 0
    except Exception:
        unread_notifications = 0

    # 4. Menções Recentes (@usuario em notas de operações)
    # Como as menções no OperationNote estão num campo JSON text `mentions` 
    # (ex: '["user_1", "user_2"]'), usar `like` provisório para SQLite.
    # Escopo por empresa via ImportOperation para impedir vazamento entre tenants.
    stmt_mentions = (
        select(OperationNote)
        .join(ImportOperation, ImportOperation.id == OperationNote.operation_id)
        .where(
            ImportOperation.company_id == company_id,
            # mentions is stored as a JSON array of quoted ids, so matching the
            # quoted id avoids substring collisions such as user-1 vs user-10.
            OperationNote.mentions.like(f'%"{user_id}"%'),
        )
        .order_by(OperationNote.created_at.desc())
        .limit(5)
    )
    
    mentions_objs = (await db.execute(stmt_mentions)).scalars().all()
    recent_mentions = []
    for m in mentions_objs:
        recent_mentions.append({
            "id": m.id,
            "operation_id": m.operation_id,
            "author": m.author_name,
            "content": m.content,
            "created_at": m.created_at.isoformat()
        })


    # --- CAMADA: EQUIPE ---
    
    team_data = {
        "active_imports": 0,
        "team_tasks_pending": 0,
        "sales_today": 0,
        "role_context": user_role
    }

    stmt_team_tasks = select(func.count(Task.id)).where(
        Task.company_id == company_id,
        Task.status.in_(["todo", "in_progress"]),
        Task.visibility_scope != "personal",
    )
    team_data["team_tasks_pending"] = (await db.execute(stmt_team_tasks)).scalar() or 0
    
    # Imports ativos (que não são 'completed' nem 'cancelled')
    stmt_imports = select(func.count(ImportOperation.id)).where(
        ImportOperation.company_id == company_id,
        ImportOperation.status.not_in(["concluida", "cancelada", "completed", "cancelled"])
    )
    team_data["active_imports"] = (await db.execute(stmt_imports)).scalar() or 0

    # Vendas de hoje, usando a mesma regra canônica dos demais dashboards.
    stmt_sales_today = select(func.count(Sale.id)).where(
        Sale.company_id == company_id,
        Sale.issue_date == date.today(),
        _is_valid_sale_status(),
    )
    team_data["sales_today"] = (await db.execute(stmt_sales_today)).scalar() or 0
    
    return {
        "my_day": {
            "pending_tasks": pending_tasks_count,
            "next_task": next_task,
            "unread_notifications": unread_notifications,
            "recent_mentions": recent_mentions
        },
        "team": team_data
    }


# ============================================================================
# HOME DASHBOARD PREFERENCES ENDPOINTS
# ============================================================================

@router.get("/preferences", response_model=UserDashboardPreferenceResponse)
async def get_home_preferences(
    request: Request,
    db: AsyncSession = Depends(get_async_session)
) -> UserDashboardPreferenceResponse:
    """
    Retorna as preferências de layout de widgets da Home para o usuário logado no tenant ativo.
    Se o usuário possuir layout salvo, retorna com preset='custom'.
    Se não possuir layout salvo, retorna o preset padrão recomendado para a sua role sem gravar no banco.
    """
    user_id, user_role, is_superuser, company_id = _extract_auth_context(request)

    stmt = select(UserDashboardPreference).where(
        UserDashboardPreference.user_id == user_id,
        UserDashboardPreference.company_id == company_id,
        UserDashboardPreference.dashboard_key == "home"
    )
    result = await db.execute(stmt)
    pref = result.scalars().first()

    if pref and pref.layout:
        try:
            layout_data = json.loads(pref.layout)
            raw_widgets = layout_data.get("widgets", [])
            widgets = [WidgetConfigItem(**item) for item in raw_widgets]
            preset_name = layout_data.get("preset", "custom")
            return UserDashboardPreferenceResponse(
                version=pref.version or 1,
                widgets=widgets,
                preset=preset_name,
                updated_at=pref.updated_at
            )
        except Exception as e:
            logger.warning(
                f"[HomePreferences] Corrupted layout for user={user_id}, company={company_id}: {e}. Falling back to default preset."
            )

    preset_name = resolve_role_preset_name(user_role, is_superuser=is_superuser)
    widgets = get_default_widgets_for_role(user_role, is_superuser=is_superuser)
    return UserDashboardPreferenceResponse(
        version=1,
        widgets=widgets,
        preset=preset_name,
        updated_at=None
    )


def _build_preference_upsert_stmt(
    db: AsyncSession,
    user_id: str,
    company_id: int,
    dashboard_key: str,
    layout_json: str,
    version: int,
    now: datetime,
):
    """Generate a dialect-appropriate atomic upsert statement for user dashboard preferences.

    Supports both SQLite (local/test) and PostgreSQL (production) with identical semantics.
    Eliminates TOCTOU race conditions and StaleDataError by executing an atomic single-statement upsert.
    """
    bind = getattr(db, "bind", None)
    if bind is None and hasattr(db, "get_bind"):
        try:
            bind = db.get_bind()
        except Exception:
            bind = None
    dialect_name = getattr(getattr(bind, "dialect", None), "name", "sqlite").lower()

    values = {
        "user_id": user_id,
        "company_id": company_id,
        "dashboard_key": dashboard_key,
        "layout": layout_json,
        "version": version,
        "created_at": now,
        "updated_at": now,
    }
    update_set = {
        "layout": layout_json,
        "version": version,
        "updated_at": now,
    }
    index_elements = ["user_id", "company_id", "dashboard_key"]

    if "postgres" in dialect_name:
        return pg_insert(UserDashboardPreference).values(**values).on_conflict_do_update(
            index_elements=index_elements,
            set_=update_set,
        )
    return sqlite_insert(UserDashboardPreference).values(**values).on_conflict_do_update(
        index_elements=index_elements,
        set_=update_set,
    )


@router.put("/preferences", response_model=PreferenceUpdateResponse)
async def update_home_preferences(
    payload: UserDashboardPreferenceUpdate,
    request: Request,
    db: AsyncSession = Depends(get_async_session)
) -> PreferenceUpdateResponse:
    """
    Salva ou atualiza a customização de layout de widgets da Home para o usuário no tenant ativo.
    Persiste visibilidade, ordem e tamanho dos widgets em formato JSON.
    Implementa upsert atômico concorrente imune a IntegrityError e StaleDataError.
    """
    if not payload.widgets:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="A lista de widgets não pode ser vazia."
        )

    # Validar unicidade dos IDs dos widgets
    seen_ids = set()
    for widget in payload.widgets:
        if widget.id in seen_ids:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Widget ID duplicado detectado: '{widget.id}'."
            )
        seen_ids.add(widget.id)

    user_id, _, _, company_id = _extract_auth_context(request)

    now = utcnow()
    layout_data = {
        "version": payload.version or 1,
        "preset": payload.preset or "custom",
        "widgets": [w.model_dump() for w in payload.widgets]
    }
    layout_json = json.dumps(layout_data, ensure_ascii=False)

    stmt = _build_preference_upsert_stmt(
        db=db,
        user_id=user_id,
        company_id=company_id,
        dashboard_key="home",
        layout_json=layout_json,
        version=payload.version or 1,
        now=now,
    )

    try:
        await db.execute(stmt)
        await db.commit()
    except Exception:
        await db.rollback()
        raise

    return PreferenceUpdateResponse(
        status="ok",
        updated_at=now
    )


@router.post("/preferences/reset", response_model=UserDashboardPreferenceResponse)
async def reset_home_preferences(
    request: Request,
    db: AsyncSession = Depends(get_async_session)
) -> UserDashboardPreferenceResponse:
    """
    Restaura as preferências da Home para o padrão recomendado pelo sistema (baseado no cargo/role do usuário).
    Remove o registro customizado do usuário atomicamente via SQL DELETE, imune a StaleDataError sob concorrência.
    """
    user_id, user_role, is_superuser, company_id = _extract_auth_context(request)

    stmt = delete(UserDashboardPreference).where(
        UserDashboardPreference.user_id == user_id,
        UserDashboardPreference.company_id == company_id,
        UserDashboardPreference.dashboard_key == "home",
    )
    try:
        await db.execute(stmt)
        await db.commit()
    except Exception:
        await db.rollback()
        raise

    preset_name = resolve_role_preset_name(user_role, is_superuser=is_superuser)
    widgets = get_default_widgets_for_role(user_role, is_superuser=is_superuser)
    return UserDashboardPreferenceResponse(
        version=1,
        widgets=widgets,
        preset=preset_name,
        updated_at=None
    )
