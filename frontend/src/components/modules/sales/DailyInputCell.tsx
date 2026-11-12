'use client'
import { Input } from "@/components/ui/input"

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
  /** Renderiza apenas o valor para uso dentro de uma célula de tabela */
  compact?: boolean
  /** Texto acessível e tooltip para identificar o valor/SKU */
  title?: string
}

export function DailyInputCell({
  serverValue,
  type,
  label,
  step = '0.01',
  onCommit,
  isOverBudget = false,
  compact = false,
  title,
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
      {!compact && (
        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block truncate">
          {label}
        </span>
      )}
      {isFocused ? (
        <Input
          autoFocus
          type="number"
          step={step}
          value={localValue}
          onChange={handleChange}
          onBlur={handleBlur}
          className={cn(
            'w-full border font-mono tabular-nums font-bold outline-none transition-all',
            compact ? 'h-7 rounded-md px-1.5 text-[11px]' : 'h-8 rounded-lg px-2 text-xs',
            'bg-white dark:bg-[#18181b] text-foreground border-indigo-500 ring-2 ring-indigo-500/20',
            type === 'spent' && isOverBudget && 'border-rose-500 ring-rose-500/20 text-rose-600 dark:text-rose-400',
            type === 'spent' && isDirty && 'border-amber-500 ring-amber-500/20 text-amber-600 dark:text-amber-400'
          )}
          placeholder="0"
        />
      ) : (
        <div
          role="button"
          tabIndex={0}
          aria-label={title ?? `${label}: ${formattedDisplay()}. Clique para editar.`}
          onClick={() => setIsFocused(true)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              setIsFocused(true)
            }
          }}
          title={title ?? "Clique para editar"}
          className={cn(
            'w-full border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181b] hover:border-indigo-500/40 hover:bg-zinc-50 dark:hover:bg-zinc-900/40 text-foreground font-mono tabular-nums font-bold flex items-center justify-between cursor-pointer transition-all group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
            compact ? 'h-7 rounded-md px-1.5 text-[11px]' : 'h-8 rounded-lg px-2 text-xs',
            type === 'spent' && isOverBudget && 'border-rose-500/40 bg-rose-500/5 text-rose-600 dark:text-rose-400',
            type === 'spent' && isDirty && 'border-amber-500/40 bg-amber-500/5 text-amber-600 dark:text-amber-400'
          )}
        >
          <span className="truncate">{formattedDisplay()}</span>
          <Pencil className="w-2.5 h-2.5 text-muted-foreground/40 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:opacity-100 opacity-0 transition-all shrink-0 ml-1" />
        </div>
      )}
    </div>
  )
}
