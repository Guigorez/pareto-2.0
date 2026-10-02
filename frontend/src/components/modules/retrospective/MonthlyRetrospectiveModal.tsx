'use client'

import React from 'react'
import { MonthlyRetrospectiveResponse } from '@/types/retrospective'
import { RetrospectiveDeck } from './RetrospectiveDeck'

interface MonthlyRetrospectiveModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: MonthlyRetrospectiveResponse | null
  isLoading?: boolean
}

export function MonthlyRetrospectiveModal({
  open,
  onOpenChange,
  data,
  isLoading,
}: MonthlyRetrospectiveModalProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-background/80 backdrop-blur-md animate-fadeIn">
      <div
        className="fixed inset-0 cursor-pointer"
        onClick={() => onOpenChange(false)}
      />

      <div className="relative z-10 w-full max-w-5xl h-[88vh] max-h-[820px] flex flex-col items-center justify-center">
        {isLoading || !data ? (
          <div className="flex flex-col items-center justify-center gap-3 p-12 bg-card rounded-2xl border border-border shadow-xl">
            <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
              Preparando apresentação mensal...
            </p>
          </div>
        ) : (
          <RetrospectiveDeck
            data={data}
            onClose={() => onOpenChange(false)}
          />
        )}
      </div>
    </div>
  )
}
