"use client"

import React, { useEffect, useRef, useState, useMemo } from "react"
import { motion, useAnimation } from "framer-motion"
import { CapybaraBase } from "./bases/capybara-base"
import {
  CoffeeMug,
  GamerHeadset,
  GoldenCrown,
  MiniLaptop,
  NerdGlasses,
  SparklesAura,
  StreetwearCap,
  ThugLifeGlasses,
} from "./accessories"
import type { EquippedAccessories, MascotArtStyle, MascotBaseId, MascotMood } from "./types"

export interface MascotProps {
  baseId?: MascotBaseId
  mood?: MascotMood
  artStyle?: MascotArtStyle
  equipped?: EquippedAccessories
  size?: number
  interactive?: boolean
  onClick?: () => void
  className?: string
  showFloatingHearts?: boolean
}

// Precarregamento dos spritesheets oficiais para transições instantâneas
if (typeof window !== "undefined") {
  const companions: MascotBaseId[] = ["capybara", "panda", "cat", "dog"]
  companions.forEach((base) => {
    const dir = new Image()
    dir.src = `/mascots/${base}-directions.webp`
    const react = new Image()
    react.src = `/mascots/${base}-reactions.webp`
  })
}

const COMPANION_NAMES: Record<MascotBaseId, string> = {
  capybara: "Mascote Capivara Zen",
  panda: "Mascote Panda Foco",
  cat: "Mascote Gato Curioso",
  dog: "Mascote Cão Parceiro",
}

// Mapeamento angular dos 8 setores para a folha de sprites 3x3 (page-mascot)
function getDirectionIndex(deg: number): number {
  if (deg >= 337.5 || deg < 22.5) return 5 // Direita (E)
  if (deg >= 22.5 && deg < 67.5) return 8 // Baixo-Direita (SE)
  if (deg >= 67.5 && deg < 112.5) return 7 // Baixo (S)
  if (deg >= 112.5 && deg < 157.5) return 6 // Baixo-Esquerda (SW)
  if (deg >= 157.5 && deg < 202.5) return 3 // Esquerda (W)
  if (deg >= 202.5 && deg < 247.5) return 0 // Cima-Esquerda (NW)
  if (deg >= 247.5 && deg < 292.5) return 1 // Cima (N)
  return 2 // Cima-Direita (NE)
}

// Converte o índice da célula da grade 3x3 em porcentagem CSS
function getSpritePosition(index: number): string {
  const col = index % 3
  const row = Math.floor(index / 3)
  return `${col * 50}% ${row * 50}%`
}

export function Mascot({
  baseId = "capybara",
  mood = "zen",
  artStyle = "kamran",
  equipped = {},
  size = 110,
  interactive = true,
  onClick,
  className = "",
  showFloatingHearts = false,
}: MascotProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const controls = useAnimation()
  const [isHovered, setIsHovered] = useState(false)
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 })
  const [headTilt, setHeadTilt] = useState(0)
  const [directionIndex, setDirectionIndex] = useState(4) // 4 é Centro
  const [activeReactionIndex, setActiveReactionIndex] = useState<number | null>(null)
  const [rapidClicks, setRapidClicks] = useState<number[]>([])
  const [hearts, setHearts] = useState<{ id: number; x: number; y: number }[]>([])

  // Rastreamento dinâmico do ponteiro do mouse (9 direções estilo page-mascot)
  useEffect(() => {
    if (!interactive) return

    const handlePointerMove = (e: PointerEvent) => {
      if (!containerRef.current) return
      const rect = containerRef.current.getBoundingClientRect()
      const centerX = rect.left + rect.width / 2
      const centerY = rect.top + rect.height / 2

      const dx = e.clientX - centerX
      const dy = e.clientY - centerY
      const distance = Math.hypot(dx, dy)

      // Dead zone: se estiver muito perto ou se o cursor estiver muito longe (> 900px), olha pro centro
      if (distance < 28 || distance > 900) {
        setDirectionIndex(4)
        setEyeOffset({ x: 0, y: 0 })
        setHeadTilt(0)
        return
      }

      // Cálculo angular das 9 direções do sprite sheet
      const angle = Math.atan2(dy, dx)
      const deg = (angle * (180 / Math.PI) + 360) % 360
      setDirectionIndex(getDirectionIndex(deg))

      // Micro deslocamento suave dos olhos e inclinação para estilos vetor/fallback
      const maxEyeOffset = 2.2
      setEyeOffset({
        x: Math.cos(angle) * maxEyeOffset,
        y: Math.sin(angle) * maxEyeOffset,
      })

      // Inclinação sutil (-4 a 4 graus)
      const clampedTilt = Math.max(-4, Math.min(4, dx / 80))
      setHeadTilt(clampedTilt)
    }

    window.addEventListener("pointermove", handlePointerMove, { passive: true })
    return () => window.removeEventListener("pointermove", handlePointerMove)
  }, [interactive])

  // Determina se há uma reação ativa por humor ou clique
  const currentReactionIndex = useMemo(() => {
    if (activeReactionIndex !== null) return activeReactionIndex
    if (mood === "celebrating") return 1 // Coração / Festa
    if (mood === "sleepy") return 6 // Dormindo com 'z z z'
    if (mood === "alert") return 3 // Surpreso / Alerta
    return null
  }, [activeReactionIndex, mood])

  // Animação de Squash & Stretch no clique ("Boop") + Reações expressivas
  const handleBoop = async () => {
    if (!interactive) return

    // Contador de cliques rápidos (em janela de 1.5s)
    const now = Date.now()
    const recent = [...rapidClicks.filter((t) => now - t < 1500), now]
    setRapidClicks(recent)

    // Se clicou 4+ vezes rapidamente -> Reação Tonta (Dizzy espiral, célula 7)
    if (recent.length >= 4) {
      setActiveReactionIndex(7)
      setRapidClicks([])
      setTimeout(() => setActiveReactionIndex(null), 1300)
    } else {
      // Reação expressiva aleatória (0: blink, 3: surpreso, 4: piscadela, 5: envergonhado, 8: super feliz)
      const possibleReactions = [0, 3, 4, 5, 8]
      const chosen = possibleReactions[Math.floor(Math.random() * possibleReactions.length)]
      setActiveReactionIndex(chosen)
      setTimeout(() => setActiveReactionIndex(null), 650)
    }

    // Dispara animação elástica de squash
    controls.start({
      scaleX: [1, 1.15, 0.9, 1.06, 1],
      scaleY: [1, 0.85, 1.1, 0.95, 1],
      transition: { duration: 0.45, ease: "easeInOut" },
    })

    // Coraçãozinho flutuante
    const heartId = Date.now()
    setHearts((prev) => [...prev, { id: heartId, x: 50 + (Math.random() * 20 - 10), y: 30 }])
    setTimeout(() => {
      setHearts((prev) => prev.filter((h) => h.id !== heartId))
    }, 900)

    if (onClick) {
      onClick()
    }
  }

  const isSpriteMode = artStyle === "kamran"

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={0}
      onClick={handleBoop}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          handleBoop()
        }
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false)
        setDirectionIndex(4)
        setEyeOffset({ x: 0, y: 0 })
        setHeadTilt(0)
      }}
      className={`relative select-none outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-full cursor-pointer ${className}`}
      style={{ width: size, height: size }}
      aria-label={COMPANION_NAMES[baseId] || "Mascote"}
    >
      <motion.div
        animate={controls}
        style={{
          width: "100%",
          height: "100%",
          transformOrigin: "50% 88%",
        }}
        className="relative"
      >
        {/* 1. CAMADA DE AURA / FUNDO */}
        {equipped.aura === "sparkles" && (
          <svg viewBox="0 0 120 120" className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
            <SparklesAura />
          </svg>
        )}

        {/* 2. CORPO DO MASCOTE (Sprite Sheet 3x3 no Kamran ou Base Ilustrada/Vetorial) */}
        {isSpriteMode ? (
          <div className="relative w-full h-full flex items-center justify-center pointer-events-none">
            {/* Sombra sutil projetada na base */}
            <div className="absolute bottom-[2%] left-1/2 -translate-x-1/2 w-[58%] h-[11%] rounded-[50%] bg-[#180C05] opacity-15" />

            {/* Motor 3x3 de Sprites oficial do page-mascot */}
            <div
              className="w-full h-full"
              style={{
                backgroundImage: `url(${
                  currentReactionIndex !== null
                    ? `/mascots/${baseId}-reactions.webp`
                    : `/mascots/${baseId}-directions.webp`
                })`,
                backgroundSize: "300% 300%",
                backgroundPosition: getSpritePosition(
                  currentReactionIndex !== null ? currentReactionIndex : directionIndex
                ),
                backgroundRepeat: "no-repeat",
              }}
            />
          </div>
        ) : (
          <svg
            viewBox="0 0 120 120"
            width="100%"
            height="100%"
            className="overflow-visible pointer-events-none"
          >
            <motion.g
              animate={{ rotate: headTilt }}
              transition={{ type: "spring", stiffness: 260, damping: 20 }}
              style={{ originX: "60px", originY: "78px" }}
            >
              <CapybaraBase
                baseId={baseId}
                mood={mood}
                artStyle={artStyle}
                eyeOffset={eyeOffset}
                isHovered={isHovered}
              />
            </motion.g>
          </svg>
        )}

        {/* 3. CAMADA DE ACESSÓRIOS EQUIPADOS (Sobrepostos em perfeita escala) */}
        <svg
          viewBox="0 0 120 120"
          className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
        >
          <motion.g
            animate={isSpriteMode ? undefined : { rotate: headTilt }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            style={{ originX: "60px", originY: "78px" }}
          >
            {/* Óculos / Eyewear */}
            {equipped.glasses === "thug-life" && <ThugLifeGlasses />}
            {equipped.glasses === "nerd-glasses" && <NerdGlasses />}

            {/* Chapéu / Headwear */}
            {equipped.hat === "gamer-headset" && <GamerHeadset />}
            {equipped.hat === "cap" && <StreetwearCap />}
            {equipped.hat === "crown" && <GoldenCrown />}

            {/* Mão / Handheld */}
            {equipped.handheld === "coffee-mug" && <CoffeeMug />}
            {equipped.handheld === "mini-laptop" && <MiniLaptop />}
          </motion.g>
        </svg>
      </motion.div>

      {/* Corações flutuantes no Boop */}
      {(hearts.length > 0 || showFloatingHearts) && (
        <div className="pointer-events-none absolute inset-0 overflow-visible">
          {hearts.map((h) => (
            <motion.span
              key={h.id}
              initial={{ opacity: 1, y: 0, scale: 0.8 }}
              animate={{ opacity: 0, y: -28, scale: 1.3 }}
              transition={{ duration: 0.8, ease: "easeOut" }}
              className="absolute text-red-500 font-bold text-sm select-none"
              style={{ left: `${h.x}%`, top: `${h.y}%` }}
            >
              ❤️
            </motion.span>
          ))}
        </div>
      )}
    </div>
  )
}

