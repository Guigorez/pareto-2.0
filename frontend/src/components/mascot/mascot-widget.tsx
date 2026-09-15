"use client"

import React, { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Coins, Sparkles, Shirt } from "lucide-react"

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Mascot } from "./mascot"
import { MascotShopModal } from "./mascot-shop-modal"
import { useMascot } from "./use-mascot"

interface MascotWidgetProps {
  className?: string
}

const COMPANION_LABELS: Record<string, { label: string; icon: string }> = {
  capybara: { label: "Capivara Zen", icon: "🦫" },
  panda: { label: "Panda Foco", icon: "🐼" },
  cat: { label: "Gato Curioso", icon: "🐱" },
  dog: { label: "Cão Parceiro", icon: "🐶" },
}

export function MascotWidget({ className = "" }: MascotWidgetProps) {
  const mascotState = useMascot()
  const { baseId, coins, equipped, mood, artStyle, floatingReward } = mascotState
  const [shopOpen, setShopOpen] = useState(false)

  const companion = COMPANION_LABELS[baseId] || COMPANION_LABELS.capybara

  return (
    <div className={`flex items-center gap-2 relative ${className}`}>
      {/* Tooltip com atalho para abrir o guarda-roupa */}
      <TooltipProvider delayDuration={200}>
        <Tooltip>
          <TooltipTrigger asChild>
            <div
              className="flex items-center gap-2 p-1 pl-1.5 pr-2.5 rounded-full bg-muted/50 hover:bg-muted/80 border border-border/80 transition-all cursor-pointer select-none group shadow-sm hover:shadow"
              onClick={() => setShopOpen(true)}
            >
              {/* Mini Mascote com visual dos itens equipados */}
              <div className="relative">
                <Mascot
                  baseId={baseId}
                  size={38}
                  mood={mood}
                  artStyle={artStyle}
                  equipped={equipped}
                  interactive={true}
                  className="transition-transform group-hover:scale-105"
                />

                {/* Ícone de roupinha no hover */}
                <div className="absolute -bottom-1 -right-1 p-0.5 rounded-full bg-background border border-border shadow-xs text-muted-foreground group-hover:text-amber-500 transition-colors">
                  <Shirt className="w-2.5 h-2.5" />
                </div>
              </div>

              {/* Contador de Moedas */}
              <div className="flex flex-col items-start leading-tight">
                <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider group-hover:text-foreground transition-colors">
                  {companion.label}
                </span>
                <div className="flex items-center gap-1 font-semibold text-xs text-amber-600 dark:text-amber-400">
                  <Coins className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  <span>{coins}</span>
                </div>
              </div>
            </div>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs">
            <p className="font-semibold">{companion.label} {companion.icon}</p>
            <p className="text-muted-foreground text-[11px]">
              Clique para abrir a lojinha e personalizar acessórios!
            </p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      {/* Animação Flutuante de Recompensa de Moedas (+10 🪙) */}
      <AnimatePresence>
        {floatingReward !== null && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.8 }}
            animate={{ opacity: 1, y: -24, scale: 1.15 }}
            exit={{ opacity: 0, y: -36, scale: 0.9 }}
            transition={{ duration: 1.2, ease: "easeOut" }}
            className="pointer-events-none absolute -top-4 left-6 z-50 flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500 text-white font-bold text-xs shadow-lg shadow-amber-500/30"
          >
            <Sparkles className="w-3 h-3" />
            <span>+{floatingReward} 🪙</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal da Loja / Guarda-Roupa */}
      <MascotShopModal
        open={shopOpen}
        onOpenChange={setShopOpen}
        mascotState={mascotState}
      />
    </div>
  )
}
