import type { AuthorityLevel } from './people-access-recommendations-types'

export type PersonTeamRecommendation = {
  aliases: string[]
  authority: AuthorityLevel
}

export type PersonAccessRecommendation = {
  id: string
  label: string
  aliases: string[]
  preferredEmails?: string[]
  teams: Record<string, PersonTeamRecommendation>
  responsibilityPresetIds: string[]
  note?: string
}

/**
 * Human decisions captured during the access review. Aliases are intentionally
 * broad enough to match the display name returned by the members API, but the
 * UI still requires a unique match before applying anything.
 */
export const PERSON_ACCESS_RECOMMENDATIONS: PersonAccessRecommendation[] = [
  {
    id: 'andre',
    label: 'André',
    aliases: ['andre', 'andré'],
    teams: { finance: { aliases: ['financeiro'], authority: 'supervision' } },
    responsibilityPresetIds: ['finance-marketplaces-review'],
    note: 'Supervisor do Financeiro; revisa DRE e entregas sem executar lançamentos.',
  },
  {
    id: 'bruno',
    label: 'Bruno',
    aliases: ['bruno'],
    teams: {},
    responsibilityPresetIds: [],
    note: 'Somente leitura. Nenhuma atribuição operacional.',
  },
  {
    id: 'camila',
    label: 'Camila',
    aliases: ['camila'],
    teams: { finance: { aliases: ['financeiro'], authority: 'execution' } },
    responsibilityPresetIds: ['task-execution', 'finance-operations', 'finance-dre', 'finance-marketplaces', 'finance-lisalog'],
    note: 'Executora integral do Financeiro; aprovação final permanece com André.',
  },
  {
    id: 'caio',
    label: 'Caio',
    aliases: ['caio nunes'],
    preferredEmails: ['caio.nunes@animoshop.com.br'],
    teams: {
      finance: { aliases: ['financeiro'], authority: 'execution' },
      procurement: { aliases: ['procurement', 'suprimentos', 'importação', 'importacao', 'compras'], authority: 'execution' },
      operations: { aliases: ['operação', 'operacao', 'operações e logística', 'operacoes e logistica', 'logística', 'logistica'], authority: 'execution' },
    },
    responsibilityPresetIds: ['task-execution', 'finance-operations', 'finance-dre', 'finance-marketplaces', 'finance-lisalog', 'procurement-operations', 'procurement-catalog', 'procurement-simulation', 'operations-labels', 'operations-inventory'],
    note: 'Executor multidisciplinar; não edita S&OP, não delega e não aprova.',
  },
  {
    id: 'carlos',
    label: 'Carlos',
    aliases: ['carlos'],
    teams: { procurement: { aliases: ['procurement', 'suprimentos', 'importação', 'importacao', 'compras'], authority: 'management' } },
    responsibilityPresetIds: ['operational-management'],
    note: 'Gerência operacional geral e chefe formal de Procurement; aprova Caio e Guilherme em Procurement.',
  },
  {
    id: 'fernando',
    label: 'Fernando',
    aliases: ['fernando'],
    teams: {},
    responsibilityPresetIds: ['operational-management'],
    note: 'Gerente geral; mesmo nível de autoridade de Carlos e editor de S&OP.',
  },
  {
    id: 'guilherme',
    label: 'Guilherme',
    aliases: ['guilherme', 'guilherme andrade', 'guilherme.andrade@animoshop.com.br'],
    teams: {
      procurement: { aliases: ['procurement', 'suprimentos', 'importação', 'importacao', 'compras'], authority: 'execution' },
      it: { aliases: ['ti', 'tecnologia', 'tecnologia da informação', 'tecnologia da informacao'], authority: 'supervision' },
    },
    responsibilityPresetIds: ['task-execution', 'procurement-operations', 'procurement-catalog', 'procurement-simulation', 'operations-labels'],
    note: 'Administrador técnico e chefe de TI; depende de Carlos para aprovar Procurement.',
  },
  {
    id: 'welington',
    label: 'Welington',
    aliases: ['welington', 'wellington'],
    teams: {
      operations: { aliases: ['operação', 'operacao', 'operações e logística', 'operacoes e logistica', 'logística', 'logistica'], authority: 'execution' },
      marketing: { aliases: ['marketing'], authority: 'execution' },
      sales: { aliases: ['vendas', 'comercial'], authority: 'execution' },
    },
    responsibilityPresetIds: ['task-execution', 'operations-labels', 'operations-inventory', 'operations-rma', 'marketing-ads', 'sales-goals', 'sales-sync'],
    note: 'Executor de Operações, Marketing e Vendas; não edita S&OP.',
  },
]

export function normalizePersonMatch(value: string | null | undefined) {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .trim()
}

export function matchesPersonRecommendation(
  recommendation: PersonAccessRecommendation,
  values: Array<string | null | undefined>,
) {
  const normalizedValues = values.map(normalizePersonMatch).filter(Boolean)
  const preferredEmails = (recommendation.preferredEmails || []).map(normalizePersonMatch)
  if (preferredEmails.some((email) => normalizedValues.includes(email))) return true
  return recommendation.aliases.some((alias) => {
    const normalizedAlias = normalizePersonMatch(alias)
    return normalizedValues.some((value) => value === normalizedAlias || value.includes(normalizedAlias))
  })
}
