'use client'

import Link from 'next/link'
import { ArrowLeft, Calculator, ReceiptText } from 'lucide-react'
import type { ChannelSimulationResult } from '@/lib/marketplace-rules'
import { BareButton } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import styles from './quick-margin.module.css'
import {
  formatCurrency,
  formatInt,
  type QuickMarginBasis,
} from './quick-margin.types'

export interface QuickMarginFlowProps {
  simulation: ChannelSimulationResult | null
  basis: QuickMarginBasis
  onBasisChange: (basis: QuickMarginBasis) => void
  onOpenBreakdown: () => void
  backHref?: string
  backLabel?: string
}

const SLICE_COLORS = {
  profit: '#27ae8c',
  cmv: '#8666df',
  commission: '#b795e5',
  tax: '#f39d73',
  expenses: '#dfa051',
} as const

export function QuickMarginFlow({
  simulation,
  basis,
  onBasisChange,
  onOpenBreakdown,
  backHref,
  backLabel,
}: QuickMarginFlowProps) {
  return (
    <>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Composição do resultado</h2>
        <span className={styles.push} aria-hidden="true" />
        <div className={styles.choice} role="group" aria-label="Base de exibição">
          <BareButton
            type="button"
            className={cn(styles.choiceButton, basis === 'lot' && styles.chosen)}
            aria-pressed={basis === 'lot'}
            onClick={() => onBasisChange('lot')}
          >
            Total
          </BareButton>
          <BareButton
            type="button"
            className={cn(styles.choiceButton, basis === 'unit' && styles.chosen)}
            aria-pressed={basis === 'unit'}
            onClick={() => onBasisChange('unit')}
          >
            Por unidade
          </BareButton>
        </div>
      </div>

      {!simulation ? (
        <div className={styles.unavailable}>
          <Calculator size={26} aria-hidden="true" />
          <h3>Sem preço viável</h3>
          <p>Revise a margem desejada e o crédito fiscal para este canal.</p>
        </div>
      ) : (
        <FlowResult
          simulation={simulation}
          basis={basis}
          onOpenBreakdown={onOpenBreakdown}
          backHref={backHref}
          backLabel={backLabel}
        />
      )}
    </>
  )
}

interface FlowResultProps {
  simulation: ChannelSimulationResult
  basis: QuickMarginBasis
  onOpenBreakdown: () => void
  backHref?: string
  backLabel?: string
}

function FlowResult({
  simulation,
  basis,
  onOpenBreakdown,
  backHref,
  backLabel,
}: FlowResultProps) {
  const {
    netProfit,
    profitPerUnit,
    breakEven,
    grossRevenue,
    totalTaxCredit,
    totalCmv,
    commissionCost,
    taxCost,
    freightCost,
    logisticsCost,
    adsCost,
    otherCostTotal,
    totalCosts,
    volume,
  } = simulation

  const loss = netProfit < 0
  const divisor = basis === 'unit' && volume > 0 ? volume : 1
  const format = (amount: number) => formatCurrency(amount / divisor)

  const slices = [
    {
      key: 'profit',
      category: 'Lucro líquido',
      amount: Math.max(netProfit, 0),
      color: SLICE_COLORS.profit,
    },
    { key: 'cmv', category: 'Mercadoria', amount: totalCmv, color: SLICE_COLORS.cmv },
    {
      key: 'commission',
      category: 'Comissão',
      amount: commissionCost,
      color: SLICE_COLORS.commission,
    },
    { key: 'tax', category: 'Impostos', amount: taxCost, color: SLICE_COLORS.tax },
    {
      key: 'expenses',
      category: 'Frete e despesas',
      amount: freightCost + logisticsCost + adsCost + otherCostTotal,
      color: SLICE_COLORS.expenses,
    },
  ] as const

  const input = grossRevenue + totalTaxCredit
  const flowBasis = Math.max(input, totalCosts) || 1
  const available = (132 * input) / flowBasis
  let cursor = 49

  const ribbons = slices.map((slice, index) => {
    if (!slice.amount) return null
    const height = (132 * slice.amount) / flowBasis
    const start = cursor
    const y = 23 + index * 46
    cursor += height
    const endHeight = Math.min(height, 38)

    return (
      <g key={slice.key} style={{ color: slice.color }}>
        <title>
          {slice.category} · {format(slice.amount)}
        </title>
        <path
          d={`M6 ${start} C83 ${start} 94 ${y - endHeight / 2} 180 ${y - endHeight / 2} v${endHeight} C94 ${y + endHeight / 2} 83 ${cursor} 6 ${cursor}Z`}
          fill="currentColor"
          opacity={0.32}
        />
        <rect
          x={179}
          y={y - endHeight / 2}
          width={6}
          height={endHeight}
          rx={2}
          fill="currentColor"
        />
      </g>
    )
  })

  return (
    <>
      <div className={styles.quoteStats}>
        <div className={styles.quoteStat}>
          <small>Lucro mensal</small>
          <b className={loss ? styles.negative : styles.positive}>
            {formatCurrency(netProfit)}
          </b>
        </div>
        <div className={styles.quoteStat}>
          <small>Lucro por unidade</small>
          <b>{formatCurrency(profitPerUnit)}</b>
        </div>
        <div className={styles.quoteStat}>
          <small>Ponto de equilíbrio</small>
          <b>{`${formatInt(Math.max(0, breakEven))} un.`}</b>
        </div>
      </div>

      <div className={styles.flowHeading}>
        <span>
          Receita <b>{format(grossRevenue)}</b>
        </span>
        <span>
          Créditos <b>+ {format(totalTaxCredit)}</b>
        </span>
      </div>

      <div className={styles.flowChart}>
        <svg
          className={styles.flowSvg}
          viewBox="0 0 185 230"
          preserveAspectRatio="none"
          role="img"
          aria-label="Distribuição da receita e dos créditos"
        >
          {ribbons}
          <rect
            x="0"
            y="49"
            width="7"
            height={available}
            rx="2.5"
            fill="var(--aurora-purple)"
          />
          {loss ? (
            <rect
              x="0"
              y={49 + available}
              width="7"
              height={132 - available}
              rx="2"
              fill="var(--loss)"
            />
          ) : null}
        </svg>

        <div className={styles.flowList}>
          {slices.map((slice, index) => {
            const negative = loss && index === 0
            const label = negative ? 'Prejuízo' : slice.category
            const value = negative ? netProfit : slice.amount

            return (
              <div
                key={slice.key}
                className={cn(
                  styles.flowItem,
                  index === 0
                    ? negative
                      ? styles.flowItemLoss
                      : styles.flowItemProfit
                    : null,
                )}
              >
                <span>{label}</span>
                <b>{format(value)}</b>
              </div>
            )
          })}
        </div>
      </div>

      <div className={styles.quoteLinks}>
        <BareButton type="button" className={styles.linkAction} onClick={onOpenBreakdown}>
          <ReceiptText size={15} aria-hidden="true" />
          Ver cálculo detalhado
        </BareButton>
        <Link href={backHref ?? '/vendas/luneta'} className={styles.linkAction}>
          <ArrowLeft size={14} aria-hidden="true" />
          {backLabel ?? 'Voltar ao plano'}
        </Link>
      </div>
    </>
  )
}
