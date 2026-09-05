'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Settings2, ChevronDown } from 'lucide-react'
import { DailyInputCell } from './DailyInputCell'
import { AdSpendDailyGrid, AdSpendWeeklyGrid } from '@/hooks/use-ads'
import { cn } from '@/lib/utils'

interface DailyMetricsPopoverProps {
  row: AdSpendWeeklyGrid
  day: AdSpendDailyGrid
  saveDailyField: (row: AdSpendWeeklyGrid, date: string, field: keyof AdSpendDailyGrid, value: number | null) => void
}

export function DailyMetricsPopover({ row, day, saveDailyField }: DailyMetricsPopoverProps) {
  const [isOpen, setIsOpen] = useState(false)
  
  return (
    <div className="w-full flex flex-col">
      <Button 
        variant="ghost" 
        size="sm"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full h-7 px-2 text-[10px] uppercase font-bold text-muted-foreground bg-card hover:bg-muted hover:text-foreground border border-border transition-colors shadow-2xs"
      >
        <Settings2 className="h-3 w-3 mr-1.5" />
        {isOpen ? 'Fechar' : 'Editar'}
        <ChevronDown className={cn("w-3 h-3 ml-auto transition-transform", isOpen && "rotate-180")} />
      </Button>

      <div className={cn("grid transition-all duration-300 ease-in-out", isOpen ? "grid-rows-[1fr] opacity-100 mt-2" : "grid-rows-[0fr] opacity-0 mt-0")}>
        <div className="overflow-hidden">
          <div className="p-2.5 bg-card border border-border rounded-xl shadow-xs space-y-2.5">
              <DailyInputCell
                  serverValue={day.spent}
                  type="spent"
                  label="Despesas"
                  isOverBudget={day.spent > (day.budget ?? 0)}
                  onCommit={(v) => saveDailyField(row, day.date, 'spent', v)}
              />
              <DailyInputCell
                  serverValue={day.orders_with_ads}
                  type="orders"
                  label="Itens Vendidos"
                  step="1"
                  onCommit={(v) => saveDailyField(row, day.date, 'orders_with_ads', v)}
              />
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
                  serverValue={day.add_to_cart}
                  type="orders"
                  label="Add to Cart"
                  step="1"
                  onCommit={(v) => saveDailyField(row, day.date, 'add_to_cart', v)}
              />
          </div>
        </div>
      </div>
    </div>
  )
}
