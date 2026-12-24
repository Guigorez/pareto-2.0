'use client'

import Image from 'next/image'
import React from 'react'
import { Store } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import type { ChannelSimulationResult } from '@/lib/marketplace-rules'
import type { MarketplaceChannelOption } from './quick-margin.types'
import {
  formatCurrency,
  formatInt,
  formatPct1,
} from './quick-margin.types'
import styles from './quick-margin.module.css'

export interface QuickMarginBreakdownDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  channel: MarketplaceChannelOption
  simulation: ChannelSimulationResult | null
  customFreightName: string | null
  billedWeightKg: number | null
}

function getChannelLabel(channel: MarketplaceChannelOption): string {
  const value = channel as unknown as { label?: string; name?: string; id?: string }
  return value.label ?? value.name ?? String(value.id ?? 'Canal')
}

function getChannelLogo(channel: MarketplaceChannelOption): string | null {
  const value = channel as unknown as {
    logo?: string | null
    logoUrl?: string | null
    image?: string | null
  }
  return value.logo ?? value.logoUrl ?? value.image ?? null
}

function getChannelId(channel: MarketplaceChannelOption): string {
  const value = channel as unknown as { id?: string }
  return String(value.id ?? '')
}

function isDarkChannelMark(channel: MarketplaceChannelOption): boolean {
  const id = getChannelId(channel).toUpperCase()
  const label = getChannelLabel(channel).toLowerCase()
  return id === 'TIKTOK' || label.includes('tiktok')
}

interface ChannelMarkProps {
  channel: MarketplaceChannelOption
}

function ChannelMark({ channel }: ChannelMarkProps) {
  const logo = getChannelLogo(channel)

  return (
    <span
      className={cn(styles.marketMark, isDarkChannelMark(channel) && styles.marketMarkDark)}
      aria-hidden="true"
    >
      {logo ? (
        <Image
          src={logo}
          alt=""
          width={18}
          height={18}
          className="size-full object-contain"
        />
      ) : (
        <Store className="size-3.5" />
      )}
    </span>
  )
}

const weightFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

function formatWeightKg(weightKg: number): string {
  return weightFormatter.format(weightKg)
}

function freightDetail(
  simulation: ChannelSimulationResult,
  customFreightName: string | null,
  billedWeightKg: number | null
): string | null {
  if (customFreightName) return customFreightName
  if (simulation.resolvedFreight.isRuleApplied && billedWeightKg !== null) {
    return `${formatWeightKg(billedWeightKg)} kg`
  }
  return null
}

export function QuickMarginBreakdownDialog({
  open,
  onOpenChange,
  channel,
  simulation,
  customFreightName,
  billedWeightKg,
}: QuickMarginBreakdownDialogProps) {
  const channelLabel = getChannelLabel(channel)
  const isNegative = simulation ? simulation.netProfit < 0 : false

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-[#1c1828]/35 backdrop-blur-[4px] dark:bg-black/55 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0"
        className={cn(
          styles.breakdownDialog,
          "max-w-[440px] gap-3 rounded-[18px] border-border/70 p-4 shadow-xl shadow-black/10 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:slide-in-from-bottom-2 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0 md:max-w-[440px] md:px-6 md:py-5 [&_[data-slot=dialog-close]]:top-3 [&_[data-slot=dialog-close]]:right-3 [&_[data-slot=dialog-close]]:border-0 [&_[data-slot=dialog-close]]:bg-transparent [&_[data-slot=dialog-close]]:hover:bg-muted/60 [&_[data-slot=dialog-close]]:hover:text-foreground"
        )}
      >
        <DialogHeader>
          <DialogTitle className="text-[17px]">Resultado mensal</DialogTitle>
          <DialogDescription className="sr-only">
            Detalhamento das receitas, custos e lucro mensal da simulação em {channelLabel}.
          </DialogDescription>
        </DialogHeader>

        {!simulation ? (
          <p className="text-sm text-muted-foreground">
            Sem simulação disponível para este cenário.
          </p>
        ) : (
          <>
            <div className={styles.ledger}>
              <div className={styles.ledgerRow}>
                <span className="flex min-w-0 items-center gap-2">
                  <ChannelMark channel={channel} />
                  <span className="truncate font-medium">{channelLabel}</span>
                </span>
                <span className="shrink-0 text-right font-mono tabular-nums text-muted-foreground">
                  {formatInt(simulation.volume)} un. × {formatCurrency(simulation.activePrice)}
                </span>
              </div>

              <div className={styles.ledgerRow}>
                <span>Faturamento</span>
                <b>{formatCurrency(simulation.grossRevenue)}</b>
              </div>

              <div className={styles.ledgerRow}>
                <span>Crédito fiscal</span>
                <b>
                  {simulation.totalTaxCredit > 0
                    ? `+ ${formatCurrency(simulation.totalTaxCredit)}`
                    : formatCurrency(0)}
                </b>
              </div>

              <div className={styles.ledgerRow}>
                <span>Mercadoria (CMV)</span>
                <b>- {formatCurrency(simulation.totalCmv)}</b>
              </div>

              <div className={styles.ledgerRow}>
                <span>Comissão ({formatPct1(simulation.resolvedComm.commissionPercent)})</span>
                <b>
                  -{' '}
                  {formatCurrency(
                    simulation.activePrice *
                      (simulation.resolvedComm.commissionPercent / 100) *
                      simulation.volume
                  )}
                </b>
              </div>

              {simulation.resolvedComm.fixedFee > 0 && (
                <div className={styles.ledgerRow}>
                  <span>Taxa fixa ({formatCurrency(simulation.resolvedComm.fixedFee)}/un.)</span>
                  <b>- {formatCurrency(simulation.resolvedComm.fixedFee * simulation.volume)}</b>
                </div>
              )}

              {simulation.resolvedComm.pixSubsidyPercent > 0 && (
                <div className={styles.ledgerRow}>
                  <span>Afiliados ({formatPct1(simulation.resolvedComm.pixSubsidyPercent)})</span>
                  <b>
                    - {formatCurrency(simulation.resolvedComm.pixSubsidyAmount * simulation.volume)}
                  </b>
                </div>
              )}

              <div className={styles.ledgerRow}>
                <span>Impostos ({formatPct1(simulation.channelConfig.effectiveTaxPercent)})</span>
                <b>- {formatCurrency(simulation.taxCost)}</b>
              </div>

              <div className={styles.ledgerRow}>
                <span>
                  Frete
                  {freightDetail(simulation, customFreightName, billedWeightKg)
                    ? ` (${freightDetail(simulation, customFreightName, billedWeightKg)})`
                    : ''}
                </span>
                <b>- {formatCurrency(simulation.freightCost)}</b>
              </div>

              {simulation.logisticsCost > 0 && (
                <div className={styles.ledgerRow}>
                  <span>Logística e manuseio</span>
                  <b>- {formatCurrency(simulation.logisticsCost)}</b>
                </div>
              )}

              <div className={styles.ledgerRow}>
                <span>Anúncios</span>
                <b>- {formatCurrency(simulation.adsCost)}</b>
              </div>

              <div className={styles.ledgerRow}>
                <span>Outros custos</span>
                <b>- {formatCurrency(simulation.otherCostTotal)}</b>
              </div>

              <div className={cn(styles.ledgerRow, styles.ledgerTotal)}>
                <span>Lucro mensal</span>
                <b
                  className={styles.ledgerTotalValue}
                  style={{
                    color: isNegative
                      ? 'var(--loss, #ca4d43)'
                      : 'var(--green, #27ae8c)',
                  }}
                >
                  {formatCurrency(simulation.netProfit)}{' '}
                  <span className="text-[0.85em] font-normal">
                    ({formatPct1(simulation.marginPct)})
                  </span>
                </b>
              </div>
            </div>

            <p className={styles.ledgerFootnote}>
              Faturamento anualizado de {formatCurrency(simulation.annualRevenue)} · Custo
              total por unidade {formatCurrency(simulation.costPerUnit)}.
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

