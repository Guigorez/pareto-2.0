"""Canonical capability catalog used by the access-management UI."""

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.modules.organization.models import AccessCapability


DEFAULT_CAPABILITIES: tuple[dict[str, object], ...] = (
    {"key": "tasks.view_own", "resource": "tasks", "action": "view_own", "description": "Visualizar tarefas próprias"},
    {"key": "tasks.view_team", "resource": "tasks", "action": "view_team", "description": "Visualizar tarefas da equipe"},
    {"key": "tasks.view_company", "resource": "tasks", "action": "view_company", "description": "Visualizar tarefas da empresa"},
    {"key": "tasks.create", "resource": "tasks", "action": "create", "description": "Criar tarefas"},
    {"key": "tasks.edit", "resource": "tasks", "action": "edit", "description": "Editar tarefas"},
    {"key": "tasks.assign", "resource": "tasks", "action": "assign", "description": "Atribuir tarefas"},
    {"key": "tasks.change_priority", "resource": "tasks", "action": "change_priority", "description": "Alterar prioridade"},
    {"key": "tasks.approve", "resource": "tasks", "action": "approve", "description": "Aprovar entregas"},
    {"key": "tasks.cancel", "resource": "tasks", "action": "cancel", "description": "Cancelar tarefas"},
    {"key": "tasks.audit", "resource": "tasks", "action": "audit", "description": "Auditar tarefas"},
    {"key": "tasks.boards_manage", "resource": "tasks", "action": "boards_manage", "description": "Gerenciar quadros"},
    {"key": "tasks.columns_manage", "resource": "tasks", "action": "columns_manage", "description": "Gerenciar colunas do Kanban"},
    {"key": "tasks.tags_manage", "resource": "tasks", "action": "tags_manage", "description": "Gerenciar etiquetas"},
    {"key": "tasks.calendar_manage", "resource": "tasks", "action": "calendar_manage", "description": "Gerenciar calendário"},
    {"key": "tasks.activity_view", "resource": "tasks", "action": "activity_view", "description": "Consultar histórico de tarefas"},
    {"key": "tasks.focus_ai_suggest", "resource": "tasks", "action": "focus_ai_suggest", "description": "Executar sugestão de foco"},
    {"key": "tasks.block_manage", "resource": "tasks", "action": "block_manage", "description": "Gerenciar bloqueios de tarefas"},
    {"key": "teams.view", "resource": "teams", "action": "view", "description": "Visualizar equipes"},
    {"key": "teams.manage_members", "resource": "teams", "action": "manage_members", "description": "Gerenciar membros de equipes"},
    {"key": "sales.view", "resource": "sales", "action": "view", "description": "Visualizar vendas"},
    {"key": "sales.manage", "resource": "sales", "action": "manage", "description": "Gerenciar fluxo de vendas"},
    {"key": "sales.sync", "resource": "sales", "action": "sync", "description": "Sincronizar vendas", "is_sensitive": True},
    {"key": "sales.goals_manage", "resource": "sales", "action": "goals_manage", "description": "Gerenciar metas de vendas"},
    {"key": "sales.goals_activity", "resource": "sales", "action": "goals_activity", "description": "Registrar acompanhamento de metas"},
    {"key": "sales.sop_manage", "resource": "sales", "action": "sop_manage", "description": "Gerenciar planejamento S&OP"},
    {"key": "sales.sop_export", "resource": "sales", "action": "sop_export", "description": "Exportar compras planejadas"},
    {"key": "sales.margin_view", "resource": "sales", "action": "margin_view", "description": "Consultar análise de margem"},
    {"key": "marketing.view", "resource": "marketing", "action": "view", "description": "Visualizar marketing"},
    {"key": "marketing.manage", "resource": "marketing", "action": "manage", "description": "Gerenciar marketing"},
    {"key": "marketing.ads_groups_manage", "resource": "marketing", "action": "ads_groups_manage", "description": "Gerenciar grupos de anúncios"},
    {"key": "marketing.ads_spend_manage", "resource": "marketing", "action": "ads_spend_manage", "description": "Gerenciar gastos de anúncios"},
    {"key": "marketing.ads_import", "resource": "marketing", "action": "ads_import", "description": "Importar gastos de anúncios"},
    {"key": "marketing.ads_reprocess", "resource": "marketing", "action": "ads_reprocess", "description": "Reprocessar histórico de anúncios", "is_sensitive": True},
    {"key": "marketing.ads_safety_manage", "resource": "marketing", "action": "ads_safety_manage", "description": "Gerenciar perfil de segurança ADS", "is_sensitive": True},
    {"key": "operations.view", "resource": "operations", "action": "view", "description": "Visualizar operação"},
    {"key": "operations.manage", "resource": "operations", "action": "manage", "description": "Gerenciar operação"},
    {"key": "operations.manage_labels", "resource": "operations", "action": "manage_labels", "description": "Gerenciar etiquetas logísticas"},
    {"key": "inventory.view", "resource": "inventory", "action": "view", "description": "Visualizar inventário"},
    {"key": "inventory.update", "resource": "inventory", "action": "update", "description": "Atualizar inventário"},
    {"key": "inventory.manage_visibility", "resource": "inventory", "action": "manage_visibility", "description": "Gerenciar visibilidade de produtos"},
    {"key": "inventory.groups_manage", "resource": "inventory", "action": "groups_manage", "description": "Gerenciar grupos de produtos"},
    {"key": "inventory.sync", "resource": "inventory", "action": "sync", "description": "Sincronizar inventário", "is_sensitive": True},
    {"key": "procurement.view", "resource": "procurement", "action": "view", "description": "Visualizar procurement e importação"},
    {"key": "procurement.manage_supplier", "resource": "procurement", "action": "manage_supplier", "description": "Gerenciar fornecedores"},
    {"key": "procurement.approve", "resource": "procurement", "action": "approve", "description": "Aprovar compras e importações", "is_sensitive": True},
    {"key": "procurement.orders_manage", "resource": "procurement", "action": "orders_manage", "description": "Gerenciar pedidos de compra"},
    {"key": "procurement.operations_manage", "resource": "procurement", "action": "operations_manage", "description": "Gerenciar operações de importação"},
    {"key": "procurement.documents_manage", "resource": "procurement", "action": "documents_manage", "description": "Gerenciar documentos de importação"},
    {"key": "procurement.notes_manage", "resource": "procurement", "action": "notes_manage", "description": "Gerenciar notas da operação"},
    {"key": "procurement.factories_manage", "resource": "procurement", "action": "factories_manage", "description": "Gerenciar fábricas"},
    {"key": "procurement.catalog_manage", "resource": "procurement", "action": "catalog_manage", "description": "Gerenciar catálogo de compras"},
    {"key": "procurement.taxes_manage", "resource": "procurement", "action": "taxes_manage", "description": "Gerenciar NCM, custos e taxas", "is_sensitive": True},
    {"key": "procurement.simulate", "resource": "procurement", "action": "simulate", "description": "Simular importação"},
    {"key": "procurement.reports_export", "resource": "procurement", "action": "reports_export", "description": "Exportar relatórios de importação"},
    {"key": "procurement.labels_export", "resource": "procurement", "action": "labels_export", "description": "Exportar etiquetas logísticas"},
    {"key": "procurement.sync_sop", "resource": "procurement", "action": "sync_sop", "description": "Sincronizar compras com S&OP", "is_sensitive": True},
    {"key": "finance.view", "resource": "finance", "action": "view", "description": "Visualizar financeiro"},
    {"key": "finance.manage", "resource": "finance", "action": "manage", "description": "Gerenciar lançamentos financeiros"},
    {"key": "finance.approve", "resource": "finance", "action": "approve", "description": "Aprovar lançamentos financeiros", "is_sensitive": True},
    {"key": "finance.recurring_manage", "resource": "finance", "action": "recurring_manage", "description": "Gerenciar recorrências"},
    {"key": "finance.categories_manage", "resource": "finance", "action": "categories_manage", "description": "Gerenciar categorias financeiras"},
    {"key": "finance.dre_manage", "resource": "finance", "action": "dre_manage", "description": "Gerenciar estrutura da DRE", "is_sensitive": True},
    {"key": "finance.boleto_parse", "resource": "finance", "action": "boleto_parse", "description": "Ler dados de boleto"},
    {"key": "finance.marketplace_manage", "resource": "finance", "action": "marketplace_manage", "description": "Gerenciar arquivos de marketplaces"},
    {"key": "finance.marketplace_confirm", "resource": "finance", "action": "marketplace_confirm", "description": "Confirmar consolidação financeira", "is_sensitive": True},
    {"key": "finance.lisalog_manage", "resource": "finance", "action": "lisalog_manage", "description": "Gerenciar extrato LisaLog"},
    {"key": "finance.lisalog_export", "resource": "finance", "action": "lisalog_export", "description": "Exportar dados LisaLog"},
    {"key": "it.view", "resource": "it", "action": "view", "description": "Visualizar TI"},
    {"key": "it.manage", "resource": "it", "action": "manage", "description": "Gerenciar TI"},
    {"key": "rma.view", "resource": "rma", "action": "view", "description": "Visualizar assistência técnica"},
    {"key": "rma.manage", "resource": "rma", "action": "manage", "description": "Gerenciar assistência técnica"},
    {"key": "reports.view", "resource": "reports", "action": "view", "description": "Visualizar relatórios"},
    {"key": "reports.export", "resource": "reports", "action": "export", "description": "Exportar relatórios"},
    {"key": "access.view", "resource": "access", "action": "view", "description": "Visualizar organização e acessos"},
    {"key": "access.members_manage", "resource": "access", "action": "members_manage", "description": "Gerenciar pessoas"},
    {"key": "access.teams_manage", "resource": "access", "action": "teams_manage", "description": "Gerenciar equipes"},
    {"key": "access.functions_manage", "resource": "access", "action": "functions_manage", "description": "Gerenciar funções"},
    {"key": "access.assignments_manage", "resource": "access", "action": "assignments_manage", "description": "Gerenciar atribuições"},
    {"key": "access.manage_roles", "resource": "access", "action": "manage_roles", "description": "Gerenciar papéis e capacidades", "is_sensitive": True},
    {"key": "access.manage_responsibilities", "resource": "access", "action": "manage_responsibilities", "description": "Gerenciar responsabilidades", "is_sensitive": True},
    {"key": "access.manage_coverage", "resource": "access", "action": "manage_coverage", "description": "Gerenciar coberturas temporárias", "is_sensitive": True},
    {"key": "access.audit", "resource": "access", "action": "audit", "description": "Visualizar histórico de acessos"},
    {"key": "config.manage", "resource": "config", "action": "manage", "description": "Gerenciar configurações da empresa", "is_sensitive": True},
    {"key": "integrations.microsoft_manage", "resource": "integrations", "action": "microsoft_manage", "description": "Gerenciar integração Microsoft", "is_sensitive": True},
    {"key": "integrations.mercadolivre_manage", "resource": "integrations", "action": "mercadolivre_manage", "description": "Gerenciar integração Mercado Livre", "is_sensitive": True},
    {"key": "ai.execute_analysis", "resource": "ai", "action": "execute_analysis", "description": "Executar análise de IA"},
    {"key": "mcp.access", "resource": "mcp", "action": "access", "description": "Acessar servidor e ferramentas MCP", "is_sensitive": True},
)

# This is deliberately explicit instead of inferred from the capability key.
# A capability is only considered active after a runtime authorization check
# exists in the corresponding module.  The remaining catalog entries are
# design placeholders and must not be assignable yet.
# The legacy tasks.view_* rows stay in the catalog for compatibility, but
# shared-task visibility is now a fixed product rule rather than a grant.
IMPLEMENTED_CAPABILITY_KEYS = frozenset(
    {
        "tasks.create",
        "tasks.edit",
        "tasks.assign",
        "tasks.approve",
        "tasks.boards_manage",
        "tasks.columns_manage",
        "tasks.tags_manage",
        "tasks.calendar_manage",
        "tasks.focus_ai_suggest",
        "procurement.taxes_manage",
        "procurement.orders_manage",
        "procurement.operations_manage",
        "procurement.documents_manage",
        "procurement.notes_manage",
        "procurement.factories_manage",
        "procurement.catalog_manage",
        "procurement.simulate",
        "procurement.sync_sop",
        "procurement.labels_export",
        "procurement.reports_export",
        "reports.export",
        "inventory.update",
        "inventory.view",
        "inventory.manage_visibility",
        "inventory.groups_manage",
        "inventory.sync",
        "operations.view",
        "operations.manage",
        "rma.manage",
        "marketing.view",
        "marketing.ads_groups_manage",
        "marketing.ads_spend_manage",
        "marketing.ads_import",
        "marketing.ads_reprocess",
        "marketing.ads_safety_manage",
        "sales.view",
        "sales.sync",
        "sales.goals_manage",
        "sales.goals_activity",
        "sales.sop_manage",
        "sales.sop_export",
        "ai.execute_analysis",
        "mcp.access",
        "finance.manage",
        "finance.categories_manage",
        "finance.dre_manage",
        "finance.boleto_parse",
        "finance.marketplace_manage",
        "finance.marketplace_confirm",
        "finance.lisalog_manage",
        "finance.lisalog_export",
    }
)


def is_capability_implemented(key: str) -> bool:
    """Return whether a capability is currently enforced by application code."""

    return key in IMPLEMENTED_CAPABILITY_KEYS


async def ensure_default_capabilities(db: AsyncSession) -> None:
    """Insert missing catalog entries without changing existing definitions."""

    result = await db.execute(select(AccessCapability.key))
    existing = set(result.scalars().all())
    for item in DEFAULT_CAPABILITIES:
        if item["key"] in existing:
            continue
        db.add(AccessCapability(**item))
    await db.flush()
