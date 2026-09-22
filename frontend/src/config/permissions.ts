export const PERMISSIONS = {
  PAGE_HOME: 'Geral / Home',
  PAGE_TASKS: 'Geral / Tarefas',
  
  PAGE_SALES_DASHBOARD: 'Vendas / Vendas',
  PAGE_SALES_GOALS: 'Vendas / Luneta',
  PAGE_SALES_QUICK_GOAL: 'Vendas / Meta Rápida',
  PAGE_SALES_INVENTORY: 'Vendas / Estoque',
  PAGE_SALES_SOP: 'Vendas / S&OP Mestre',

  // The dashboard and ADS screen share the canonical backend resource.
  PAGE_MARKETING_DASHBOARD: 'Marketing / Anúncios (ADS)',
  PAGE_MARKETING_ADS: 'Marketing / Anúncios (ADS)',

  PAGE_PURCHASES_IMPORT: 'Compras / Importação',
  PAGE_PURCHASES_QUICK: 'Compras / Pesquisa Rápida',

  PAGE_FINANCE_DASHBOARD: 'Financeiro / Dashboard',
  PAGE_FINANCE_POSTINGS: 'Financeiro / Lançamentos',
  PAGE_FINANCE_MARKETPLACE: 'Financeiro / Marketplaces',
  PAGE_FINANCE_LISALOG: 'Financeiro / Extrato LisaLog',
  PAGE_FINANCE_DRE: 'Financeiro / DRE',

  PAGE_SYSTEM_SETTINGS: 'Sistema / Configuração',
  PAGE_SYSTEM_AUDIT: 'Sistema / Auditoria',
  PAGE_SYSTEM_OBSERVABILITY: 'Sistema / Observabilidade',
} as const;

export type PermissionResource = typeof PERMISSIONS[keyof typeof PERMISSIONS];
