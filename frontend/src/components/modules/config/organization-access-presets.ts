export type ResponsibilityPresetGroup =
  | 'tasks'
  | 'finance'
  | 'sales'
  | 'marketing'
  | 'procurement'
  | 'operations'
  | 'ai'
  | 'management'

export type ResponsibilityPreset = {
  id: string
  name: string
  group: ResponsibilityPresetGroup
  description: string
  capabilityKeys: string[]
}

/** All currently enforced business capabilities, excluding organization administration. */
export const OPERATIONAL_MANAGEMENT_CAPABILITY_KEYS = [
  'tasks.create',
  'tasks.edit',
  'tasks.assign',
  'tasks.approve',
  'tasks.boards_manage',
  'tasks.columns_manage',
  'tasks.tags_manage',
  'tasks.calendar_manage',
  'procurement.taxes_manage',
  'procurement.orders_manage',
  'procurement.operations_manage',
  'procurement.documents_manage',
  'procurement.notes_manage',
  'procurement.factories_manage',
  'procurement.catalog_manage',
  'procurement.simulate',
  'procurement.sync_sop',
  'procurement.labels_export',
  'inventory.update',
  'inventory.manage_visibility',
  'inventory.groups_manage',
  'inventory.sync',
  'rma.manage',
  'marketing.ads_groups_manage',
  'marketing.ads_spend_manage',
  'marketing.ads_import',
  'marketing.ads_reprocess',
  'marketing.ads_safety_manage',
  'sales.sync',
  'sales.goals_manage',
  'sales.goals_activity',
  'sales.sop_manage',
  'sales.sop_export',
  'ai.execute_analysis',
  'finance.manage',
  'finance.categories_manage',
  'finance.dre_manage',
  'finance.boleto_parse',
  'finance.marketplace_manage',
  'finance.marketplace_confirm',
  'finance.lisalog_manage',
  'finance.lisalog_export',
] as const

/**
 * Recommended operational responsibilities built exclusively from capabilities
 * that are currently enforced by the backend. Team authority (supervision,
 * management and direction) is intentionally not duplicated here.
 */
export const RESPONSIBILITY_PRESETS: ResponsibilityPreset[] = [
  {
    id: 'task-execution',
    name: 'Executar tarefas',
    group: 'tasks',
    description: 'Criar e editar as tarefas necessárias para executar o próprio trabalho.',
    capabilityKeys: ['tasks.create', 'tasks.edit'],
  },
  {
    id: 'task-workflow',
    name: 'Organizar tarefas e fluxo',
    group: 'management',
    description: 'Criar e editar tarefas, quadros, colunas, etiquetas e calendário.',
    capabilityKeys: [
      'tasks.create',
      'tasks.edit',
      'tasks.boards_manage',
      'tasks.columns_manage',
      'tasks.tags_manage',
      'tasks.calendar_manage',
    ],
  },
  {
    id: 'finance-operations',
    name: 'Operação financeira',
    group: 'finance',
    description: 'Executar lançamentos financeiros, organizar categorias e ler boletos.',
    capabilityKeys: ['finance.manage', 'finance.categories_manage', 'finance.boleto_parse'],
  },
  {
    id: 'finance-dre',
    name: 'Gestão de DRE',
    group: 'finance',
    description: 'Criar e manter a estrutura e os dados da DRE.',
    capabilityKeys: ['finance.dre_manage'],
  },
  {
    id: 'finance-marketplaces',
    name: 'Operação de marketplaces',
    group: 'finance',
    description: 'Gerenciar arquivos e dados de marketplaces.',
    capabilityKeys: ['finance.marketplace_manage'],
  },
  {
    id: 'finance-marketplaces-review',
    name: 'Revisão de marketplaces',
    group: 'finance',
    description: 'Confirmar uma consolidação financeira depois da revisão.',
    capabilityKeys: ['finance.marketplace_confirm'],
  },
  {
    id: 'finance-lisalog',
    name: 'Gestão LisaLog',
    group: 'finance',
    description: 'Gerenciar os dados da LisaLog e gerar suas exportações.',
    capabilityKeys: ['finance.lisalog_manage', 'finance.lisalog_export'],
  },
  {
    id: 'sales-goals',
    name: 'Metas de vendas',
    group: 'sales',
    description: 'Gerenciar metas comerciais e registrar o acompanhamento.',
    capabilityKeys: ['sales.goals_manage', 'sales.goals_activity'],
  },
  {
    id: 'sales-sop',
    name: 'Planejamento S&OP',
    group: 'sales',
    description: 'Manter o planejamento integrado, exportar compras e sincronizar importações.',
    capabilityKeys: ['sales.sop_manage', 'sales.sop_export', 'procurement.sync_sop'],
  },
  {
    id: 'sales-sync',
    name: 'Sincronização de vendas',
    group: 'sales',
    description: 'Executar a sincronização dos dados comerciais.',
    capabilityKeys: ['sales.sync'],
  },
  {
    id: 'marketing-ads',
    name: 'Operação de mídia ADS',
    group: 'marketing',
    description: 'Gerenciar grupos, gastos e importações de mídia paga.',
    capabilityKeys: ['marketing.ads_groups_manage', 'marketing.ads_spend_manage', 'marketing.ads_import'],
  },
  {
    id: 'marketing-ads-admin',
    name: 'Administração de mídia ADS',
    group: 'marketing',
    description: 'Reprocessar anúncios e alterar controles de segurança da integração.',
    capabilityKeys: ['marketing.ads_reprocess', 'marketing.ads_safety_manage'],
  },
  {
    id: 'procurement-operations',
    name: 'Operações de importação',
    group: 'procurement',
    description: 'Gerenciar pedidos, operações, documentos e notas de importação.',
    capabilityKeys: [
      'procurement.orders_manage',
      'procurement.operations_manage',
      'procurement.documents_manage',
      'procurement.notes_manage',
    ],
  },
  {
    id: 'procurement-catalog',
    name: 'Cadastros de importação',
    group: 'procurement',
    description: 'Gerenciar fábricas, catálogo de produtos e tributos.',
    capabilityKeys: [
      'procurement.factories_manage',
      'procurement.catalog_manage',
      'procurement.taxes_manage',
    ],
  },
  {
    id: 'procurement-simulation',
    name: 'Simulação de importação',
    group: 'procurement',
    description: 'Executar simulações de compras e importações.',
    capabilityKeys: ['procurement.simulate'],
  },
  {
    id: 'operations-labels',
    name: 'Etiquetas logísticas',
    group: 'operations',
    description: 'Gerar e exportar etiquetas usadas pela operação logística.',
    capabilityKeys: ['procurement.labels_export'],
  },
  {
    id: 'operations-inventory',
    name: 'Operação de inventário',
    group: 'operations',
    description: 'Atualizar os dados operacionais do inventário.',
    capabilityKeys: ['inventory.update'],
  },
  {
    id: 'operations-inventory-admin',
    name: 'Administração de inventário',
    group: 'operations',
    description: 'Gerenciar visibilidade, grupos e sincronização do inventário.',
    capabilityKeys: ['inventory.manage_visibility', 'inventory.groups_manage', 'inventory.sync'],
  },
  {
    id: 'operations-rma',
    name: 'Assistência e RMA',
    group: 'operations',
    description: 'Gerenciar o fluxo de assistência, devoluções e RMA.',
    capabilityKeys: ['rma.manage'],
  },
  {
    id: 'ai-analysis',
    name: 'Análises assistidas por IA',
    group: 'ai',
    description: 'Executar análises com os recursos de IA disponíveis no Pareto.',
    capabilityKeys: ['ai.execute_analysis'],
  },
  {
    id: 'operational-management',
    name: 'Gerência operacional geral',
    group: 'tasks',
    description: 'Pacote operacional completo para gerência, sem administração de acessos ou configurações do sistema.',
    capabilityKeys: [...OPERATIONAL_MANAGEMENT_CAPABILITY_KEYS],
  },
]

export const responsibilityPresetGroupLabels: Record<ResponsibilityPresetGroup, string> = {
  tasks: 'Tarefas',
  finance: 'Financeiro',
  sales: 'Vendas e planejamento',
  marketing: 'Marketing',
  procurement: 'Suprimentos e importação',
  operations: 'Operação e logística',
  ai: 'IA',
  management: 'Gestão',
}
