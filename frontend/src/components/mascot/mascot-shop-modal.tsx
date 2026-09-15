"use client"

import React, { useState } from "react"
import { Coins, ShoppingBag, Check, Plus } from "lucide-react"
import { toast } from "sonner"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Mascot } from "./mascot"
import { SHOP_CATALOG, type MascotItem, type MascotMood, type MascotSlot } from "./types"
import { useMascot } from "./use-mascot"

interface MascotShopModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mascotState: ReturnType<typeof useMascot>
}

export function MascotShopModal({
  open,
  onOpenChange,
  mascotState,
}: MascotShopModalProps) {
  const {
    baseId,
    coins,
    equipped,
    unlockedItemIds,
    mood,
    artStyle,
    setMood,
    setArtStyle,
    setBaseId,
    equipItem,
    buyItem,
    addCoins,
  } = mascotState

  const [activeTab, setActiveTab] = useState<MascotSlot | "all">("all")

  const COMPANIONS: { id: import("./types").MascotBaseId; label: string; icon: string }[] = [
    { id: "capybara", label: "Capivara", icon: "🦫" },
    { id: "panda", label: "Panda", icon: "🐼" },
    { id: "cat", label: "Gato", icon: "🐱" },
    { id: "dog", label: "Cão", icon: "🐶" },
  ]

  const ART_STYLES: { id: import("./types").MascotArtStyle; label: string; icon: string }[] = [
    { id: "kamran", label: "Kamran", icon: "✨" },
    { id: "pixel", label: "Pixel", icon: "👾" },
    { id: "paper", label: "Paper", icon: "✂️" },
    { id: "duolingo", label: "Duolingo", icon: "🦉" },
    { id: "vector", label: "Vector", icon: "🎨" },
  ]

  // Filtra itens do catálogo
  const filteredCatalog = SHOP_CATALOG.filter((item) => {
    if (activeTab === "all") return true
    return item.slot === activeTab
  })

  // Ação de equipar/remover
  const handleToggleEquip = (item: MascotItem) => {
    const isEquipped = equipped[item.slot] === item.id
    if (isEquipped) {
      equipItem(item.slot, null)
      toast.info(`${item.name} desequipado.`)
    } else {
      equipItem(item.slot, item.id)
      toast.success(`${item.name} equipado com sucesso! ✨`)
    }
  }

  // Ação de compra
  const handleBuy = (item: MascotItem) => {
    const result = buyItem(item)
    if (result.success) {
      toast.success(`Você comprou ${item.name}! 🎉`)
      setMood("celebrating")
      setTimeout(() => setMood("zen"), 1600)
    } else {
      toast.error(result.message || "Não foi possível comprar este item.")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl p-0 overflow-hidden bg-background border shadow-2xl rounded-2xl">
        {/* Header da Loja */}
        <DialogHeader className="px-6 py-4 border-b bg-muted/40 flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                Guarda-Roupa dos Mascotes 🦫 🐼 🐱 🐶
              </DialogTitle>
              <p className="text-xs text-muted-foreground">
                Personalize seu companheiro de tarefas com estilos e itens exclusivos.
              </p>
            </div>
          </div>

          {/* Saldo de Moedas */}
          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className="bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700 px-3 py-1 font-semibold text-sm flex items-center gap-1.5"
            >
              <Coins className="w-4 h-4 text-amber-500 fill-amber-500" />
              <span>{coins} moedas</span>
            </Badge>

            {/* Botão de teste para recarregar moedas */}
            <Button
              size="sm"
              variant="ghost"
              className="text-xs h-7 px-2 text-muted-foreground hover:text-foreground"
              onClick={() => {
                addCoins(50)
                toast.success("+50 moedas adicionadas para testes! 🪙")
              }}
              title="Adicionar moedas de teste"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              +50
            </Button>
          </div>
        </DialogHeader>

        {/* Corpo: Provador (Esquerda) + Catálogo (Direita) */}
        <div className="grid grid-cols-1 md:grid-cols-12 min-h-[440px]">
          {/* PAINEL ESQUERDO: O Provador do Mascote */}
          <div className="md:col-span-5 p-6 border-b md:border-b-0 md:border-r bg-muted/10 flex flex-col items-center justify-between">
            {/* Seletor de Personagem (Capivara, Panda, Gato, Cão) */}
            <div className="w-full mb-2.5 pb-2.5 border-b">
              <span className="text-[11px] text-muted-foreground font-medium block text-center mb-1.5">
                Escolha seu Companheiro:
              </span>
              <div className="grid grid-cols-4 gap-1">
                {COMPANIONS.map((c) => (
                  <Button
                    key={c.id}
                    size="sm"
                    variant={baseId === c.id ? "default" : "outline"}
                    className="text-[10px] h-7 px-1 flex items-center justify-center gap-1"
                    onClick={() => {
                      setBaseId(c.id)
                      toast.info(`Companheiro alterado para ${c.label}! ${c.icon}`)
                    }}
                  >
                    <span>{c.icon}</span>
                    <span className="truncate">{c.label}</span>
                  </Button>
                ))}
              </div>
            </div>

            {/* Seletor de Estilos de Arte */}
            <div className="w-full mb-3 pb-3 border-b">
              <span className="text-[11px] text-muted-foreground font-medium block text-center mb-1.5">
                Estilo Visual do Mascote:
              </span>
              <div className="grid grid-cols-5 gap-1">
                {ART_STYLES.map((s) => (
                  <Button
                    key={s.id}
                    size="sm"
                    variant={artStyle === s.id ? "default" : "outline"}
                    className="text-[10px] h-6 px-0.5 flex items-center justify-center gap-0.5"
                    onClick={() => {
                      setArtStyle(s.id)
                      toast.info(`Estilo alterado para ${s.label}!`)
                    }}
                  >
                    <span>{s.icon}</span>
                    <span className="truncate">{s.label}</span>
                  </Button>
                ))}
              </div>
            </div>

            {/* Mascote renderizado em tamanho grande com os itens equipados */}
            <div className="relative my-auto flex flex-col items-center">
              <div className="relative p-4 rounded-3xl bg-gradient-to-b from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/20 shadow-inner">
                <Mascot
                  baseId={baseId}
                  mood={mood}
                  artStyle={artStyle}
                  equipped={equipped}
                  size={160}
                  interactive={true}
                />
              </div>
            </div>

            {/* Teste de Humores */}
            <div className="w-full mt-4 pt-3 border-t">
              <span className="text-[11px] text-muted-foreground font-medium block text-center mb-2">
                Humor do Mascote:
              </span>
              <div className="grid grid-cols-4 gap-1">
                {(["zen", "celebrating", "focused", "sleepy"] as MascotMood[]).map((m) => (
                  <Button
                    key={m}
                    size="sm"
                    variant={mood === m ? "default" : "outline"}
                    className="text-[11px] h-7 px-1 capitalize"
                    onClick={() => setMood(m)}
                  >
                    {m === "zen" && "Zen 😌"}
                    {m === "celebrating" && "Festa 🎉"}
                    {m === "focused" && "Foco 👀"}
                    {m === "sleepy" && "Sono 💤"}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          {/* PAINEL DIREITO: Itens & Categorias da Lojinha */}
          <div className="md:col-span-7 p-6 flex flex-col">
            {/* Filtro de Categorias */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-4 border-b">
              {[
                { id: "all", label: "Todos", icon: "✨" },
                { id: "hat", label: "Cabeça", icon: "🎧" },
                { id: "glasses", label: "Olhos", icon: "🕶️" },
                { id: "handheld", label: "Mão", icon: "☕" },
                { id: "aura", label: "Aura", icon: "🌟" },
              ].map((tab) => (
                <Button
                  key={tab.id}
                  size="sm"
                  variant={activeTab === tab.id ? "secondary" : "ghost"}
                  className="text-xs h-8 rounded-lg px-3 font-medium shrink-0"
                  onClick={() => setActiveTab(tab.id as MascotSlot | "all")}
                >
                  <span className="mr-1.5">{tab.icon}</span>
                  {tab.label}
                </Button>
              ))}
            </div>

            {/* Lista de Itens do Catálogo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto max-h-[340px] pr-1">
              {filteredCatalog.map((item) => {
                const isUnlocked = unlockedItemIds.includes(item.id)
                const isEquipped = equipped[item.slot] === item.id
                const canAfford = coins >= item.price

                return (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between p-3.5 rounded-xl border transition-all ${
                      isEquipped
                        ? "border-amber-500/60 bg-amber-500/5 shadow-sm"
                        : "border-border/70 hover:border-border hover:bg-muted/30"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-2xl p-1 rounded-lg bg-muted/60">
                            {item.icon}
                          </span>
                          <div>
                            <h4 className="text-xs font-semibold leading-tight">
                              {item.name}
                            </h4>
                            <span className="text-[11px] text-muted-foreground capitalize">
                              {item.slot}
                            </span>
                          </div>
                        </div>

                        {/* Tag de Status */}
                        {isEquipped && (
                          <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 text-[10px] h-5 px-1.5 border-emerald-500/30">
                            <Check className="w-3 h-3 mr-0.5" />
                            Em uso
                          </Badge>
                        )}
                      </div>

                      <p className="text-[11px] text-muted-foreground mt-2 line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    {/* Ações: Comprar ou Equipar */}
                    <div className="mt-3 pt-2.5 border-t flex items-center justify-between">
                      {isUnlocked ? (
                        <Button
                          size="sm"
                          variant={isEquipped ? "outline" : "default"}
                          className={`w-full text-xs h-7 font-medium ${
                            isEquipped
                              ? "text-muted-foreground hover:text-destructive hover:border-destructive/40"
                              : ""
                          }`}
                          onClick={() => handleToggleEquip(item)}
                        >
                          {isEquipped ? "Desequipar" : "Equipar"}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          disabled={!canAfford}
                          className="w-full text-xs h-7 font-medium bg-amber-600 hover:bg-amber-500 text-white gap-1"
                          onClick={() => handleBuy(item)}
                        >
                          <Coins className="w-3.5 h-3.5" />
                          <span>Comprar ({item.price} 🪙)</span>
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
