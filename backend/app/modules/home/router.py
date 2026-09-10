from datetime import date
from typing import Any, Dict

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db as get_async_session
from app.modules.notifications.models import Notification
from app.modules.purchase.models import ImportOperation, OperationNote
from app.modules.sales.margin_engine import is_valid_sale_status as _is_valid_sale_status
from app.modules.sales.models import Sale
from app.modules.tasks.models import Task

router = APIRouter()

@router.get("/hub")
async def get_home_hub(
    request: Request,
    db: AsyncSession = Depends(get_async_session)
) -> Dict[str, Any]:
    """
    Retorna os dados agredados para o dashboard Home 360 (Camadas: Individual e Equipe)
    """
    user_id = getattr(request.state, "user", {}).get("id")
    if not user_id:
        # Dev fallback if no auth
        user_id = "test-user-id"
        
    user_role = getattr(request.state, "user", {}).get("role", "user")
    company_id = request.state.company["id"]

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
    # (ex: '["user_1", "user_2"]'), usar `like` provisório para SQLite
    stmt_mentions = select(OperationNote).where(
        OperationNote.mentions.like(f"%{user_id}%")
    ).order_by(OperationNote.created_at.desc()).limit(5)
    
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
