export const PERMISSIONS = {
  PAGE_HOME: 'Geral / Home',
  PAGE_TASKS: 'Geral / Tarefas',
  
  PAGE_SALES_DASHBOARD: 'Vendas / Vendas',
  PAGE_SALES_PRODUCT_PANEL: 'Vendas / Painel de Produto',
  PAGE_SALES_GOALS: 'Vendas / Luneta',
  PAGE_SALES_QUICK_GOAL: 'Vendas / Meta Rápida',
  PAGE_SALES_INVENTORY: 'Vendas / Estoque',
  PAGE_SALES_SOP: 'Vendas / S&OP Mestre',

  PAGE_MARKETING_DASHBOARD: 'Marketing / Dashboard',
  PAGE_MARKETING_ADS: 'Marketing / Anúncios (ADS)',

  PAGE_PURCHASES_IMPORT: 'Compras / Importação',
  PAGE_PURCHASES_QUICK: 'Compras / Pesquisa Rápida',

  PAGE_FINANCE_DASHBOARD: 'Financeiro / Dashboard',
  PAGE_FINANCE_POSTINGS: 'Financeiro / Lançamentos',
  PAGE_FINANCE_DRE: 'Financeiro / DRE (P&L)',
  PAGE_FINANCE_MEETING: 'Financeiro / Reunião mensal',
  PAGE_FINANCE_MARKETPLACE: 'Financeiro / Marketplaces',
  PAGE_FINANCE_LISALOG: 'Financeiro / Extrato LisaLog',

  PAGE_SYSTEM_SUPPORT: 'Sistema / Suporte',
  PAGE_SYSTEM_SETTINGS: 'Sistema / Configuração',
} as const;

export type PermissionResource = typeof PERMISSIONS[keyof typeof PERMISSIONS];
