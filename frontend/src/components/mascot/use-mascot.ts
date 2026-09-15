"use client"

import { useEffect, useState, useCallback } from "react"
import {
  type MascotItem,
  type MascotMood,
  type MascotSlot,
  type UserMascotState,
} from "./types"

const STORAGE_KEY = "pareto_user_mascot_v1"

const INITIAL_STATE: UserMascotState = {
  baseId: "capybara",
  artStyle: "kamran",
  coins: 80, // Começa com 80 moedas para poder testar compras e itens
  equipped: {
    hat: "gamer-headset",
    glasses: null,
    handheld: "coffee-mug",
    aura: null,
  },
  unlockedItemIds: ["gamer-headset", "coffee-mug"],
}

export function useMascot() {
  const [state, setState] = useState<UserMascotState>(() => {
    if (typeof window === "undefined") return INITIAL_STATE
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      return saved ? JSON.parse(saved) : INITIAL_STATE
    } catch {
      return INITIAL_STATE
    }
  })

  const [mood, setMood] = useState<MascotMood>("zen")
  const [floatingReward, setFloatingReward] = useState<number | null>(null)

  // Salva no localStorage quando o estado mudar
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch (e) {
      console.warn("Falha ao salvar mascote no localStorage", e)
    }
  }, [state])

  // Equipar ou desequipar item
  const equipItem = useCallback((slot: MascotSlot, itemId: string | null) => {
    setState((prev) => ({
      ...prev,
      equipped: {
        ...prev.equipped,
        [slot]: itemId,
      },
    }))
  }, [])

  // Alterar estilo de arte
  const setArtStyle = useCallback((artStyle: import("./types").MascotArtStyle) => {
    setState((prev) => ({
      ...prev,
      artStyle,
    }))
  }, [])

  // Alterar personagem base (Capivara ou Panda)
  const setBaseId = useCallback((baseId: import("./types").MascotBaseId) => {
    setState((prev) => ({
      ...prev,
      baseId,
    }))
  }, [])

  // Comprar item da loja
  const buyItem = useCallback((item: MascotItem): { success: boolean; message?: string } => {
    if (state.coins < item.price) {
      return { success: false, message: "Moedas insuficientes!" }
    }

    setState((prev) => ({
      ...prev,
      coins: prev.coins - item.price,
      unlockedItemIds: Array.from(new Set([...prev.unlockedItemIds, item.id])),
      equipped: {
        ...prev.equipped,
        [item.slot]: item.id,
      },
    }))

    return { success: true }
  }, [state.coins])

  // Adicionar moedas manualmente ou por conquista
  const addCoins = useCallback((amount: number) => {
    setState((prev) => ({
      ...prev,
      coins: prev.coins + amount,
    }))
  }, [])

  // Comemoração ao concluir tarefa
  const celebrateTask = useCallback((priority?: string) => {
    const reward = priority === "urgent" || priority === "high" ? 20 : 10

    // Adiciona moedas e toca celebração
    setState((prev) => ({
      ...prev,
      coins: prev.coins + reward,
    }))

    setFloatingReward(reward)
    setMood("celebrating")

    // Volta ao estado zen após 2.2 segundos
    setTimeout(() => {
      setMood("zen")
      setFloatingReward(null)
    }, 2200)
  }, [])

  // Escuta evento global de tarefa completada
  useEffect(() => {
    const handleGlobalTaskDone = (e: Event) => {
      const customEvent = e as CustomEvent<{ priority?: string }>
      celebrateTask(customEvent.detail?.priority)
    }

    window.addEventListener("pareto:task-completed", handleGlobalTaskDone)
    return () => window.removeEventListener("pareto:task-completed", handleGlobalTaskDone)
  }, [celebrateTask])

  return {
    baseId: state.baseId,
    artStyle: state.artStyle ?? "vector",
    coins: state.coins,
    equipped: state.equipped,
    unlockedItemIds: state.unlockedItemIds,
    mood,
    floatingReward,
    setMood,
    setArtStyle,
    setBaseId,
    equipItem,
    buyItem,
    addCoins,
    celebrateTask,
  }
}
