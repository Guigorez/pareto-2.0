'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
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

  const className = cn(
    'w-full h-8 rounded border text-xs px-2 font-mono font-bold outline-none transition-colors',
    'focus:border-[#0070f3] focus:ring-1 focus:ring-[#0070f3]',
    type === 'spent' && isOverBudget
      ? 'border-rose-300 bg-rose-50 text-rose-600'
      : type === 'spent' && isDirty
        ? 'border-orange-300 bg-orange-50 text-orange-600'
        : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400'
  )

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
      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block truncate">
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
          className={className}
          placeholder="0"
        />
      ) : (
        <div
          onClick={() => setIsFocused(true)}
          className="text-sm font-bold text-slate-800 cursor-pointer hover:bg-slate-50 transition-colors"
          title="Clique para editar"
        >
          {formattedDisplay()}
        </div>
      )}
    </div>
  )
}
