'use client'

import { Check, Store } from 'lucide-react'
import type { ChannelSimulationResult } from '@/lib/marketplace-rules'
import { BareButton } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import styles from './quick-margin.module.css'
import {
  formatCurrency,
  formatPct1,
  type MarketplaceChannelOption,
  type MarketplaceId,
} from './quick-margin.types'

export interface CompareChannelRow {
  channel: MarketplaceChannelOption
  simulation: ChannelSimulationResult
}

export interface QuickMarginCompareTableProps {
  price: number | null
  rows: CompareChannelRow[]
  activeMarketplace: MarketplaceId
  onSelectMarketplace: (id: MarketplaceId) => void
}

export function QuickMarginCompareTable({
  price,
  rows,
  activeMarketplace,
  onSelectMarketplace,
}: QuickMarginCompareTableProps) {
  const maxMargin = Math.max(1, ...rows.map((row) => Math.abs(row.simulation.marginPct)))

  return (
    <section className={styles.compareShops}>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Comparar canais</h2>
        <span className={styles.push} aria-hidden="true" />
        <span className={styles.subtle}>
          Preço de venda <b>{price === null ? '—' : formatCurrency(price)}</b>
        </span>
      </div>

      <div className={styles.shopTable}>
        <div className={cn(styles.shopRow, styles.shopHead)}>
          <span>Canal</span>
          <span>Comissão</span>
          <span>Impostos</span>
          <span>Lucro por un.</span>
          <span>Lucro mensal</span>
          <span>Margem líquida</span>
        </div>

        {rows.map(({ channel, simulation }) => {
          const isActive = channel.id === activeMarketplace
          const isNegative = simulation.netProfit < 0
          const commissionRate =
            simulation.resolvedComm.effectiveRatePercent ||
            simulation.resolvedComm.commissionPercent
          const barPercent = Math.min(
            100,
            Math.max(0, (Math.abs(simulation.marginPct) / maxMargin) * 100),
          )
          const isGeneral = channel.id === 'GERAL' || !channel.logo

          return (
            <BareButton
              key={channel.id}
              type="button"
              className={cn(styles.shopRow, isActive && styles.shopRowActive)}
              aria-pressed={isActive}
              onClick={() => onSelectMarketplace(channel.id)}
            >
              <span className={styles.shopName}>
                <span
                  className={cn(styles.marketMark, channel.darkBg && styles.marketMarkDark)}
                  style={
                    isGeneral
                      ? {
                          background: 'var(--aurora-tint)',
                          color: 'var(--aurora-deep)',
                        }
                      : undefined
                  }
                  aria-hidden="true"
                >
                  {isGeneral ? (
                    <Store className="size-3.5" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={channel.logo} alt="" width={22} height={22} />
                  )}
                </span>
                {channel.label}
                {isActive ? (
                  <Check
                    className={cn('size-3.5', styles.activeCheck)}
                    aria-hidden="true"
                  />
                ) : null}
              </span>

              <span>{formatPct1(commissionRate)}</span>
              <span>{formatPct1(simulation.channelConfig.effectiveTaxPercent)}</span>
              <span>{formatCurrency(simulation.profitPerUnit)}</span>
              <strong>{formatCurrency(simulation.netProfit)}</strong>
              <span
                className={cn(
                  styles.completion,
                  isNegative && styles.completionNegative,
                )}
              >
                <span className={styles.barTrack} aria-hidden="true">
                  <span className={styles.barFill} style={{ width: `${barPercent}%` }} />
                </span>
                <span key={simulation.marginPct} className={styles.marginValue}>
                  {formatPct1(simulation.marginPct)}
                </span>
              </span>
            </BareButton>
          )
        })}
      </div>
    </section>
  )
}
