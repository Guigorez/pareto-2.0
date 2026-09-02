from enum import Enum

class PermissionsRegistry(str, Enum):
    PAGE_HOME = 'Geral / Home'
    PAGE_TASKS = 'Geral / Tarefas'
    
    PAGE_SALES_DASHBOARD = 'Vendas / Vendas'
    PAGE_SALES_GOALS = 'Vendas / Luneta'
    PAGE_SALES_QUICK_GOAL = 'Vendas / Meta Rápida'
    PAGE_SALES_INVENTORY = 'Vendas / Estoque'
    PAGE_SALES_SOP = 'Vendas / S&OP Mestre'

    PAGE_MARKETING_ADS = 'Marketing / Anúncios (ADS)'

    PAGE_PURCHASES_IMPORT = 'Compras / Importação'
    PAGE_PURCHASES_QUICK = 'Compras / Pesquisa Rápida'

    PAGE_FINANCE_DASHBOARD = 'Financeiro / Dashboard'
    PAGE_FINANCE_POSTINGS = 'Financeiro / Lançamentos'
    PAGE_FINANCE_MARKETPLACE = 'Financeiro / Marketplaces'
    PAGE_FINANCE_LISALOG = 'Financeiro / Extrato LisaLog'

    PAGE_SYSTEM_SETTINGS = 'Sistema / Configuração'
    PAGE_SYSTEM_AUDIT = 'Sistema / Auditoria'
    PAGE_SYSTEM_OBSERVABILITY = 'Sistema / Observabilidade'


# Temporary compatibility aliases for resources created before the canonical
# names were aligned between the frontend and backend. They can be removed
# after the legacy role-permission rows have been migrated.
PERMISSION_ALIASES: dict[str, tuple[str, ...]] = {
    PermissionsRegistry.PAGE_TASKS.value: ('Geral / Trabalho',),
    PermissionsRegistry.PAGE_MARKETING_ADS.value: ('Marketing / Dashboard',),
    # Temporary migration path: existing audit administrators keep access to
    # the technical console until the new resource is assigned explicitly.
    PermissionsRegistry.PAGE_SYSTEM_OBSERVABILITY.value: (
        PermissionsRegistry.PAGE_SYSTEM_AUDIT.value,
    ),
}
