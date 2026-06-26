'use client'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Settings2 } from 'lucide-react'
import { DailyInputCell } from './DailyInputCell'
import { AdSpendDailyGrid, AdSpendWeeklyGrid } from '@/hooks/use-ads'

interface DailyMetricsPopoverProps {
  row: AdSpendWeeklyGrid
  day: AdSpendDailyGrid
  saveDailyField: (row: AdSpendWeeklyGrid, date: string, field: keyof AdSpendDailyGrid, value: number | null) => void
}

export function DailyMetricsPopover({ row, day, saveDailyField }: DailyMetricsPopoverProps) {
  const isCampanha = row.ads_category === 'CAMPANHA'
  
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-7 px-2 text-[10px] uppercase font-bold text-slate-500 bg-white hover:bg-slate-50 border-slate-200">
          <Settings2 className="h-3 w-3 mr-1" /> Editar
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-4" align="center" side="bottom">
        <div className="space-y-4">
          <div>
            <h4 className="text-sm font-bold text-slate-900 leading-none">Métricas do Dia</h4>
            <p className="text-[11px] text-slate-500 mt-1">
              {isCampanha ? 'Ads por Campanha' : 'Ads Individual (Diário)'}
            </p>
          </div>
          
          {isCampanha ? (
            <div className="grid grid-cols-2 gap-3">
              <DailyInputCell
                  serverValue={day.impressions}
                  type="orders"
                  label="Impressões"
                  step="1"
                  onCommit={(v) => saveDailyField(row, day.date, 'impressions', v)}
              />
              <DailyInputCell
                  serverValue={day.clicks}
                  type="orders"
                  label="Cliques"
                  step="1"
                  onCommit={(v) => saveDailyField(row, day.date, 'clicks', v)}
              />
              <DailyInputCell
                  serverValue={day.spent}
                  type="spent"
                  label="Investimento"
                  isOverBudget={day.spent > (day.budget ?? 0)}
                  onCommit={(v) => saveDailyField(row, day.date, 'spent', v)}
              />
              <DailyInputCell
                  serverValue={day.revenue}
                  type="budget"
                  label="Vendas (Receita)"
                  onCommit={(v) => saveDailyField(row, day.date, 'revenue', v)}
              />
              <div className="col-span-2">
                <DailyInputCell
                    serverValue={day.orders_with_ads}
                    type="orders"
                    label="Conversões"
                    step="1"
                    onCommit={(v) => saveDailyField(row, day.date, 'orders_with_ads', v)}
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <DailyInputCell
                  serverValue={day.budget}
                  type="budget"
                  label="Orçamento Diário"
                  onCommit={(v) => saveDailyField(row, day.date, 'budget', v)}
              />
              <DailyInputCell
                  serverValue={day.spent}
                  type="spent"
                  label="Investimento"
                  isOverBudget={day.spent > (day.budget ?? 0)}
                  onCommit={(v) => saveDailyField(row, day.date, 'spent', v)}
              />
              <div className="col-span-2">
                <DailyInputCell
                    serverValue={day.orders_with_ads}
                    type="orders"
                    label="Conversões Diretas"
                    step="1"
                    onCommit={(v) => saveDailyField(row, day.date, 'orders_with_ads', v)}
                />
              </div>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
