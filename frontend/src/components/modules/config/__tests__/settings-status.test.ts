import { describe, expect, it } from 'vitest'
import { buildEffectiveRateSummary, resolveWorkspaceLabel } from '../settings-status'

describe('resolveWorkspaceLabel', () => {
  it('prioriza o nome fantasia da empresa ativa', () => {
    expect(
      resolveWorkspaceLabel({ trading_name: 'Pareto', name: 'Pareto LTDA' }, 'pareto')
    ).toBe('Pareto')
  })

  it('usa a razão social quando não há nome fantasia', () => {
    expect(resolveWorkspaceLabel({ trading_name: '  ', name: 'Pareto LTDA' }, 'pareto')).toBe(
      'Pareto LTDA'
    )
  })

  it('usa o slug real como última identificação conhecida', () => {
    expect(resolveWorkspaceLabel(null, 'novoon')).toBe('novoon')
  })

  it('não inventa uma marca quando não há empresa resolvida', () => {
    expect(resolveWorkspaceLabel(null, '')).toBe('Empresa não identificada')
    expect(resolveWorkspaceLabel({ name: '   ' }, '   ')).toBe('Empresa não identificada')
  })
})

describe('buildEffectiveRateSummary', () => {
  it('lê somente valores realmente salvos', () => {
    const summary = buildEffectiveRateSummary({
      tax_percent: '8.5',
      commission_percent: '18',
      ads_percent: '  ',
    })

    expect(summary.map((rate) => rate.key)).toEqual([
      'tax_percent',
      'commission_percent',
      'ads_percent',
      'freight_percent',
    ])
    expect(summary.find((rate) => rate.key === 'tax_percent')?.value).toBe('8.5')
    expect(summary.find((rate) => rate.key === 'commission_percent')?.value).toBe('18')
    expect(summary.find((rate) => rate.key === 'ads_percent')?.value).toBeNull()
    expect(summary.find((rate) => rate.key === 'freight_percent')?.value).toBeNull()
  })

  it('não apresenta padrão como se fosse configuração da empresa', () => {
    const summary = buildEffectiveRateSummary({})
    expect(summary).toHaveLength(4)
    expect(summary.every((rate) => rate.value === null)).toBe(true)
  })

  it('tolera configurações ausentes', () => {
    expect(buildEffectiveRateSummary(undefined).every((rate) => rate.value === null)).toBe(true)
    expect(buildEffectiveRateSummary(null).every((rate) => rate.value === null)).toBe(true)
  })
})
