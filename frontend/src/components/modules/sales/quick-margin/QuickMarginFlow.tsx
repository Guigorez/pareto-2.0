'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, Calculator, ReceiptText } from 'lucide-react'
import type { ChannelSimulationResult } from '@/lib/marketplace-rules'
import { BareButton } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { AURORA_EASE } from '@/components/aurora/AuroraMotion'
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

const VALUE_ANIMATION_MS = 520

const TAP_SPRING = {
  type: 'spring',
  stiffness: 520,
  damping: 32,
  mass: 0.7,
} as const

const MotionBareButton = motion.create(BareButton)

const round2 = (value: number) => Math.round(value * 100) / 100

/**
 * Interpola vários números em cubic ease-out (520 ms), no mesmo ritmo do
 * GoalDial. Mudanças durante uma animação partem do valor intermediário atual.
 */
function useAnimatedNumbers(values: number[], duration = VALUE_ANIMATION_MS): number[] {
  const reduced = useReducedMotion() ?? false
  const targets = values.map((value) => (Number.isFinite(value) ? value : 0))
  const key = targets.join('|')
  const [display, setDisplay] = useState(targets)
  const displayRef = useRef(targets)
  const frameRef = useRef<number | null>(null)

  useEffect(() => {
    const nextTargets = key === '' ? [] : key.split('|').map(Number)
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }

    const from = displayRef.current
    const same =
      from.length === nextTargets.length &&
      from.every((value, index) => value === nextTargets[index])

    if (reduced || same) {
      return
    }

    const origin = from.length === nextTargets.length ? from : nextTargets
    const start = performance.now()
    const step = (now: number) => {
      const elapsed = Math.min(1, (now - start) / duration)
      if (elapsed >= 1) {
        displayRef.current = nextTargets
        setDisplay(nextTargets)
        frameRef.current = null
        return
      }
      const eased = 1 - Math.pow(1 - elapsed, 3)
      const next = nextTargets.map(
        (value, index) => origin[index] + (value - origin[index]) * eased,
      )
      displayRef.current = next
      setDisplay(next)
      frameRef.current = requestAnimationFrame(step)
    }

    frameRef.current = requestAnimationFrame(step)

    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    }
  }, [key, reduced, duration])

  return reduced ? targets : display
}

export function QuickMarginFlow({
  simulation,
  basis,
  onBasisChange,
  onOpenBreakdown,
  backHref,
  backLabel,
}: QuickMarginFlowProps) {
  const reduced = useReducedMotion() ?? false
  const stepTransition = reduced
    ? { duration: 0 }
    : { duration: 0.22, ease: AURORA_EASE }

  return (
    <>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Composição do resultado</h2>
        <span className={styles.push} aria-hidden="true" />
        <div className={styles.choice} role="group" aria-label="Base de exibição">
          <MotionBareButton
            type="button"
            className={cn(styles.choiceButton, basis === 'lot' && styles.chosen)}
            aria-pressed={basis === 'lot'}
            onClick={() => onBasisChange('lot')}
            whileTap={reduced ? undefined : { scale: 0.96 }}
            transition={reduced ? undefined : TAP_SPRING}
          >
            Total
          </MotionBareButton>
          <MotionBareButton
            type="button"
            className={cn(styles.choiceButton, basis === 'unit' && styles.chosen)}
            aria-pressed={basis === 'unit'}
            onClick={() => onBasisChange('unit')}
            whileTap={reduced ? undefined : { scale: 0.96 }}
            transition={reduced ? undefined : TAP_SPRING}
          >
            Por unidade
          </MotionBareButton>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {!simulation ? (
          <motion.div
            key="unavailable"
            className={styles.unavailable}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={stepTransition}
          >
            <Calculator size={26} aria-hidden="true" />
            <h3>Sem preço viável</h3>
            <p>Revise a margem desejada e o crédito fiscal para este canal.</p>
          </motion.div>
        ) : (
          <motion.div
            key="result"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={stepTransition}
          >
            <FlowResult
              simulation={simulation}
              basis={basis}
              onOpenBreakdown={onOpenBreakdown}
              backHref={backHref}
              backLabel={backLabel}
            />
          </motion.div>
        )}
      </AnimatePresence>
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
  const reduced = useReducedMotion() ?? false
  const [activeSlice, setActiveSlice] = useState<string | null>(null)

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

  const [
    netProfitAnim,
    profitPerUnitAnim,
    breakEvenAnim,
    grossRevenueAnim,
    taxCreditAnim,
    costsAnim,
    profitSliceAnim,
    cmvSliceAnim,
    commissionSliceAnim,
    taxSliceAnim,
    expensesSliceAnim,
    lossSliceAnim,
  ] = useAnimatedNumbers([
    netProfit,
    profitPerUnit,
    breakEven,
    grossRevenue / divisor,
    totalTaxCredit / divisor,
    totalCosts / divisor,
    Math.max(netProfit, 0) / divisor,
    totalCmv / divisor,
    commissionCost / divisor,
    taxCost / divisor,
    (freightCost + logisticsCost + adsCost + otherCostTotal) / divisor,
    netProfit / divisor,
  ])

  const slices = [
    {
      key: 'profit',
      category: 'Lucro líquido',
      amount: Math.max(profitSliceAnim, 0),
      color: SLICE_COLORS.profit,
    },
    { key: 'cmv', category: 'Mercadoria', amount: cmvSliceAnim, color: SLICE_COLORS.cmv },
    {
      key: 'commission',
      category: 'Comissão',
      amount: commissionSliceAnim,
      color: SLICE_COLORS.commission,
    },
    { key: 'tax', category: 'Impostos', amount: taxSliceAnim, color: SLICE_COLORS.tax },
    {
      key: 'expenses',
      category: 'Frete e despesas',
      amount: expensesSliceAnim,
      color: SLICE_COLORS.expenses,
    },
  ] as const

  const input = Math.max(grossRevenueAnim + taxCreditAnim, 0)
  const flowBasis = Math.max(input, costsAnim, 0) || 1
  const available = Math.min(132, Math.max(0, (132 * input) / flowBasis))
  let cursor = 49

  const ribbons = slices.map((slice, index) => {
    if (!slice.amount) return null
    const height = (132 * slice.amount) / flowBasis
    const start = cursor
    const y = 23 + index * 46
    cursor += height
    const endHeight = Math.min(height, 38)
    const dimmed = activeSlice !== null && activeSlice !== slice.key

    return (
      <g
        key={slice.key}
        style={{
          color: slice.color,
          opacity: dimmed ? 0.28 : 1,
          transition: reduced ? undefined : 'opacity 180ms ease',
        }}
        onMouseEnter={() => setActiveSlice(slice.key)}
        onMouseLeave={() => setActiveSlice(null)}
      >
        <title>
          {slice.category} · {formatCurrency(slice.amount)}
        </title>
        <path
          d={`M6 ${round2(start)} C83 ${round2(start)} 94 ${round2(y - endHeight / 2)} 180 ${round2(y - endHeight / 2)} v${round2(endHeight)} C94 ${round2(y + endHeight / 2)} 83 ${round2(cursor)} 6 ${round2(cursor)}Z`}
          fill="currentColor"
          opacity={0.32}
        />
        <rect
          x={179}
          y={round2(y - endHeight / 2)}
          width={6}
          height={round2(endHeight)}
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
            {formatCurrency(netProfitAnim)}
          </b>
        </div>
        <div className={styles.quoteStat}>
          <small>Lucro por unidade</small>
          <b>{formatCurrency(profitPerUnitAnim)}</b>
        </div>
        <div className={styles.quoteStat}>
          <small>Ponto de equilíbrio</small>
          <b>{`${formatInt(Math.max(0, breakEvenAnim))} un.`}</b>
        </div>
      </div>

      <div className={styles.flowHeading}>
        <span>
          Receita <b>{formatCurrency(grossRevenueAnim)}</b>
        </span>
        <span>
          Créditos <b>+ {formatCurrency(taxCreditAnim)}</b>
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
            height={round2(available)}
            rx="2.5"
            fill="var(--aurora-purple)"
          />
          {loss ? (
            <rect
              x="0"
              y={round2(49 + available)}
              width="7"
              height={round2(132 - available)}
              rx="2"
              fill="var(--loss)"
            />
          ) : null}
        </svg>

        <div className={styles.flowList} onMouseLeave={() => setActiveSlice(null)}>
          {slices.map((slice, index) => {
            const negative = loss && index === 0
            const label = negative ? 'Prejuízo' : slice.category
            const value = negative ? lossSliceAnim : slice.amount
            const dimmed = activeSlice !== null && activeSlice !== slice.key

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
                style={{
                  opacity: dimmed ? 0.5 : 1,
                  transition: reduced ? undefined : 'opacity 180ms ease',
                }}
                onMouseEnter={() => setActiveSlice(slice.key)}
              >
                <span>{label}</span>
                <b>{formatCurrency(value)}</b>
              </div>
            )
          })}
        </div>
      </div>

      <div className={styles.quoteLinks}>
        <MotionBareButton
          type="button"
          className={styles.linkAction}
          onClick={onOpenBreakdown}
          whileTap={reduced ? undefined : { scale: 0.97 }}
          transition={reduced ? undefined : TAP_SPRING}
        >
          <ReceiptText size={15} aria-hidden="true" />
          Ver cálculo detalhado
        </MotionBareButton>
        <Link href={backHref ?? '/vendas/luneta'} className={styles.linkAction}>
          <ArrowLeft size={14} aria-hidden="true" />
          {backLabel ?? 'Voltar ao plano'}
        </Link>
      </div>
    </>
  )
}
