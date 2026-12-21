export interface CompanyReference {
  name?: string | null
  trading_name?: string | null
}

/** Real active company label; never falls back to a brand name. */
export function resolveWorkspaceLabel(
  company: CompanyReference | null | undefined,
  slug: string | null | undefined
): string {
  const tradingName = company?.trading_name?.trim()
  const name = company?.name?.trim()
  const fallbackSlug = (slug || '').trim()
  return tradingName || name || fallbackSlug || 'Empresa não identificada'
}

export interface EffectiveRate {
  key: string
  label: string
  value: string | null
}

const COMPANY_RATE_DEFINITIONS = [
  { key: 'tax_percent', label: 'Imposto geral' },
  { key: 'commission_percent', label: 'Comissão global' },
  { key: 'ads_percent', label: 'ADS global' },
  { key: 'freight_percent', label: 'Frete global' },
] as const

/**
 * Shows the rates actually stored for the active company.
 * Missing keys stay `null` so the UI can say "não configurado" instead of
 * presenting an assumed number as the current state.
 */
export function buildEffectiveRateSummary(
  configs: Record<string, string> | null | undefined
): EffectiveRate[] {
  return COMPANY_RATE_DEFINITIONS.map((definition) => {
    const raw = configs?.[definition.key]
    const value = typeof raw === 'string' ? raw.trim() : ''
    return {
      key: definition.key,
      label: definition.label,
      value: value ? value : null,
    }
  })
}
