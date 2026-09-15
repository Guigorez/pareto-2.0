"use client"

import React from "react"
import { motion } from "framer-motion"
import type { MascotArtStyle, MascotBaseId, MascotMood } from "../types"

interface CapybaraBaseProps {
  baseId?: MascotBaseId
  mood?: MascotMood
  artStyle?: MascotArtStyle
  eyeOffset?: { x: number; y: number }
  isHovered?: boolean
}

export function CapybaraBase({
  baseId = "capybara",
  mood = "zen",
  artStyle = "kamran",
  eyeOffset = { x: 0, y: 0 },
  isHovered = false,
}: CapybaraBaseProps) {
  const assetUrl = artStyle !== "vector" ? `/mascots/${baseId}-${artStyle}.webp` : null

  // =========================================================================
  // SE ESTIVER USANDO UM DOS 4 ESTILOS ILUSTRADOS (Kamran, Duolingo, Paper, Pixel)
  // Renderiza a arte original em alta resolução (512x512 webp transparente)
  // =========================================================================
  if (assetUrl) {
    return (
      <g id={`capy-art-${artStyle}`} className="select-none">
        {/* Sombra sutil projetada na base */}
        <ellipse cx="60" cy="110" rx="34" ry="6" fill="#180C05" opacity="0.18" />

        {/* Arte Ilustrada em Alta Definição */}
        <motion.g
          animate={isHovered ? { scale: [1, 1.02, 1] } : { scale: 1 }}
          transition={{ repeat: isHovered ? Infinity : 0, duration: 1.2, ease: "easeInOut" }}
          style={{ originX: "60px", originY: "100px" }}
        >
          <image
            href={assetUrl}
            x="6"
            y="6"
            width="108"
            height="108"
            preserveAspectRatio="xMidYMid meet"
            style={{ imageRendering: artStyle === "pixel" ? "pixelated" : "auto" }}
          />
        </motion.g>

        {/* Efeito de comemoração / estrelinhas no modo celebrating */}
        {mood === "celebrating" && (
          <g>
            <motion.path
              d="M 28 36 L 30 30 L 32 36 L 38 38 L 32 40 L 30 46 L 28 40 L 22 38 Z"
              fill="#F59E0B"
              animate={{ scale: [0.8, 1.3, 0.8], rotate: [0, 90, 180] }}
              transition={{ repeat: Infinity, duration: 1 }}
              style={{ originX: "30px", originY: "38px" }}
            />
            <motion.path
              d="M 90 32 L 91.5 28 L 93 32 L 97 33.5 L 93 35 L 91.5 39 L 90 35 L 86 33.5 Z"
              fill="#EC4899"
              animate={{ scale: [1.2, 0.7, 1.2], rotate: [0, -90, -180] }}
              transition={{ repeat: Infinity, duration: 1.2, delay: 0.2 }}
              style={{ originX: "91.5px", originY: "33.5px" }}
            />
          </g>
        )}

        {/* Efeito de sono no modo sleepy */}
        {mood === "sleepy" && (
          <g className="font-bold text-amber-500 fill-amber-500">
            <motion.text
              x="84"
              y="32"
              fontSize="10"
              animate={{ y: [32, 24, 18], opacity: [0, 1, 0] }}
              transition={{ repeat: Infinity, duration: 2 }}
            >
              z
            </motion.text>
            <motion.text
              x="92"
              y="24"
              fontSize="12"
              animate={{ y: [24, 16, 10], opacity: [0, 1, 0] }}
              transition={{ repeat: Infinity, duration: 2, delay: 0.6 }}
            >
              Z
            </motion.text>
          </g>
        )}
      </g>
    )
  }

  // =========================================================================
  // FALLBACK: ESTILO VECTOR GEOMÉTRICO
  // =========================================================================
  return (
    <g id="capybara-base-vector" className="select-none">
      <defs>
        <linearGradient id="capy-fur" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#C48850" />
          <stop offset="100%" stopColor="#9C6230" />
        </linearGradient>
        <linearGradient id="capy-snout" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#D99F68" />
          <stop offset="100%" stopColor="#B37840" />
        </linearGradient>
      </defs>

      <ellipse cx="60" cy="108" rx="34" ry="7" fill="#261A12" opacity="0.12" />

      {/* Corpo */}
      <path
        d="M 36 76 C 34 94 36 104 60 104 C 84 104 86 94 84 76 C 82 72 38 72 36 76 Z"
        fill="url(#capy-fur)"
      />
      {/* Cabeça */}
      <path
        d="M 36 42 C 36 28 84 28 84 42 C 87 56 88 78 60 78 C 32 78 33 56 36 42 Z"
        fill="url(#capy-fur)"
      />
      {/* Focinho */}
      <rect x="42" y="58" width="36" height="18" rx="9" fill="url(#capy-snout)" />
      <ellipse cx="54" cy="66" rx="2.2" ry="3" fill="#3D1D0D" />
      <ellipse cx="66" cy="66" rx="2.2" ry="3" fill="#3D1D0D" />
      {/* Olhos */}
      <circle cx={48 + eyeOffset.x} cy={52 + eyeOffset.y} r="4" fill="#2B1408" />
      <circle cx={48 + eyeOffset.x + 1.2} cy={52 + eyeOffset.y - 1.2} r="1.4" fill="#FFFFFF" />
      <circle cx={72 + eyeOffset.x} cy={52 + eyeOffset.y} r="4" fill="#2B1408" />
      <circle cx={72 + eyeOffset.x + 1.2} cy={52 + eyeOffset.y - 1.2} r="1.4" fill="#FFFFFF" />
    </g>
  )
}
