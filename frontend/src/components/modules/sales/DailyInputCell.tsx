'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import { Pencil } from 'lucide-react'
import { cn } from '@/lib/utils'

interface DailyInputCellProps {
  /** Valor inicial vindo do servidor (day.budget, day.spent, ou day.orders_with_ads) */
  serverValue: number | null | undefined
  /** Tipo do input para estilização condicional */
  type: 'budget' | 'spent' | 'orders'
  /** Label exibido acima do input */
  label: string
  /** step do input (0.01 para currency, 1 para orders) */
  step?: string
  /** Callback chamado no blur com o valor final */
  onCommit: (value: number | null) => void
  /** Se o gasto está acima do orçamento (apenas para type='spent') */
  isOverBudget?: boolean
}

export function DailyInputCell({
  serverValue,
  type,
  label,
  step = '0.01',
  onCommit,
  isOverBudget = false,
}: DailyInputCellProps) {
  // Estado LOCAL — mudanças aqui NÃO re-renderizam o pai
  const [localValue, setLocalValue] = useState<string>(
    serverValue != null && serverValue !== 0 ? String(serverValue) : ''
  )
  const [isDirty, setIsDirty] = useState(false)
  const prevServerValue = useRef(serverValue)

  // Sincronizar com o servidor quando o valor externo muda
  // (ex: após optimistic update ou refetch)
  useEffect(() => {
    if (prevServerValue.current !== serverValue && !isDirty) {
      const handle = requestAnimationFrame(() => {
        setLocalValue(serverValue != null && serverValue !== 0 ? String(serverValue) : '')
      })
      return () => cancelAnimationFrame(handle)
    }
    prevServerValue.current = serverValue
  }, [serverValue, isDirty])

  const [isFocused, setIsFocused] = useState(false)

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setLocalValue(e.target.value)
    setIsDirty(true)
  }, [])

  const handleBlur = useCallback(() => {
    setIsFocused(false)
    if (!isDirty) return
    const parsed = type === 'orders'
      ? parseInt(localValue, 10)
      : parseFloat(localValue)
    onCommit(localValue === '' || Number.isNaN(parsed) ? null : parsed)
    setIsDirty(false)
  }, [localValue, isDirty, onCommit, type])

  const formattedDisplay = () => {
    const num = parseFloat(localValue)
    if (Number.isNaN(num) || num === 0) {
      return type === 'orders' ? '0' : 'R$ 0,00'
    }
    return type === 'orders'
      ? String(num)
      : num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  }

  return (
    <div className="flex flex-col gap-1 min-w-0 flex-1">
      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block truncate">
        {label}
      </span>
      {isFocused ? (
        <input
          autoFocus
          type="number"
          step={step}
          value={localValue}
          onChange={handleChange}
          onBlur={handleBlur}
          className={cn(
            'w-full h-8 px-2 rounded-lg border text-xs font-mono font-bold outline-none transition-all shadow-2xs',
            'bg-background text-foreground border-primary ring-2 ring-primary/20',
            type === 'spent' && isOverBudget && 'border-destructive ring-destructive/20 text-destructive',
            type === 'spent' && isDirty && 'border-amber-500 ring-amber-500/20 text-amber-600 dark:text-amber-400'
          )}
          placeholder="0"
        />
      ) : (
        <div
          onClick={() => setIsFocused(true)}
          className={cn(
            'w-full h-8 px-2 rounded-lg border border-border/80 bg-background hover:border-primary/40 hover:bg-muted/20 text-foreground font-mono text-xs font-bold flex items-center justify-between cursor-pointer transition-all shadow-2xs group',
            type === 'spent' && isOverBudget && 'border-destructive/40 bg-destructive/5 text-destructive',
            type === 'spent' && isDirty && 'border-amber-500/40 bg-amber-500/5 text-amber-600 dark:text-amber-400'
          )}
          title="Clique para editar"
        >
          <span className="truncate">{formattedDisplay()}</span>
          <Pencil className="w-2.5 h-2.5 text-muted-foreground/40 group-hover:text-primary group-hover:opacity-100 opacity-0 transition-all shrink-0 ml-1" />
        </div>
      )}
    </div>
  )
}
