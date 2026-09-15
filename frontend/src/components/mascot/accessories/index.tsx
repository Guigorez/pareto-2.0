"use client"

import React from "react"
import { motion } from "framer-motion"

// ==========================================
// 1. CHAPÉUS / HEADWEAR (Âncora: x: 60, y: 26)
// ==========================================

export function GamerHeadset() {
  return (
    <g id="acc-gamer-headset" className="select-none">
      <defs>
        {/* Gradiente do arco do fone */}
        <linearGradient id="headset-band" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#1E1E24" />
          <stop offset="50%" stopColor="#3B3B4F" />
          <stop offset="100%" stopColor="#1E1E24" />
        </linearGradient>
      </defs>

      {/* Arco superior do fone */}
      <path
        d="M 31 42 C 31 16 89 16 89 42"
        stroke="url(#headset-band)"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      {/* Almofada interna do arco */}
      <path
        d="M 38 28 C 48 21 72 21 82 28"
        stroke="#111116"
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
      />

      {/* Concha Esquerda com LED Ciano */}
      <rect x="25" y="34" width="9" height="18" rx="4.5" fill="#23232E" stroke="#121217" strokeWidth="1.5" />
      <motion.rect
        x="27"
        y="38"
        width="5"
        height="10"
        rx="2.5"
        fill="#06B6D4"
        animate={{ opacity: [0.7, 1, 0.7] }}
        transition={{ repeat: Infinity, duration: 2 }}
      />

      {/* Concha Direita com LED Rosa/Magenta */}
      <rect x="86" y="34" width="9" height="18" rx="4.5" fill="#23232E" stroke="#121217" strokeWidth="1.5" />
      <motion.rect
        x="88"
        y="38"
        width="5"
        height="10"
        rx="2.5"
        fill="#EC4899"
        animate={{ opacity: [1, 0.7, 1] }}
        transition={{ repeat: Infinity, duration: 2 }}
      />

      {/* Microfone saindo da concha direita */}
      <path
        d="M 87 48 C 80 54 74 62 67 63"
        stroke="#18181B"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="66" cy="63" r="2.5" fill="#06B6D4" />
    </g>
  )
}

export function StreetwearCap() {
  return (
    <g id="acc-streetwear-cap" className="select-none">
      {/* Copa do boné */}
      <path
        d="M 35 34 C 35 18 85 18 85 34 Z"
        fill="#3B82F6"
        stroke="#1D4ED8"
        strokeWidth="1.5"
      />
      {/* Botão no topo */}
      <ellipse cx="60" cy="20" rx="3" ry="1.8" fill="#1D4ED8" />

      {/* Aba do boné virada de lado/frente */}
      <path
        d="M 33 34 C 40 37 80 37 93 31 C 96 35 84 40 33 36 Z"
        fill="#1E40AF"
      />
      {/* Detalhe frontal (logo bordado do Pareto) */}
      <circle cx="58" cy="28" r="3" fill="#FFFFFF" opacity="0.9" />
    </g>
  )
}

export function GoldenCrown() {
  return (
    <g id="acc-golden-crown" className="select-none">
      <defs>
        <linearGradient id="crown-gold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="50%" stopColor="#EAB308" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
      </defs>

      {/* Base e pontas da coroa */}
      <path
        d="M 44 26 L 40 14 L 50 20 L 60 10 L 70 20 L 80 14 L 76 26 Z"
        fill="url(#crown-gold)"
        stroke="#A16207"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Joias nas pontas */}
      <circle cx="40" cy="14" r="2" fill="#EF4444" />
      <circle cx="60" cy="10" r="2.5" fill="#3B82F6" />
      <circle cx="80" cy="14" r="2" fill="#10B981" />
      {/* Brilho na base */}
      <line x1="46" y1="24" x2="74" y2="24" stroke="#FEF08A" strokeWidth="1.5" strokeLinecap="round" />
    </g>
  )
}

// ==========================================
// 2. ÓCULOS / EYEWEAR (Âncora: x: 60, y: 52)
// ==========================================

export function ThugLifeGlasses() {
  return (
    <g id="acc-thug-life" className="select-none">
      {/* Lente esquerda pixelada */}
      <rect x="38" y="47" width="20" height="10" fill="#09090B" />
      <rect x="40" y="49" width="3" height="3" fill="#FFFFFF" />
      <rect x="44" y="53" width="3" height="3" fill="#FFFFFF" />

      {/* Ponte entre as lentes */}
      <rect x="58" y="50" width="4" height="4" fill="#09090B" />

      {/* Lente direita pixelada */}
      <rect x="62" y="47" width="20" height="10" fill="#09090B" />
      <rect x="64" y="49" width="3" height="3" fill="#FFFFFF" />
      <rect x="68" y="53" width="3" height="3" fill="#FFFFFF" />

      {/* Hastes laterais */}
      <line x1="38" y1="50" x2="33" y2="48" stroke="#09090B" strokeWidth="2.5" />
      <line x1="82" y1="50" x2="87" y2="48" stroke="#09090B" strokeWidth="2.5" />
    </g>
  )
}

export function NerdGlasses() {
  return (
    <g id="acc-nerd-glasses" className="select-none">
      {/* Aro Esquerdo */}
      <circle cx="48" cy="52" r="9" fill="none" stroke="#18181B" strokeWidth="2.2" />
      <circle cx="48" cy="52" r="7.5" fill="#A5F3FC" opacity="0.3" />
      <path d="M 44 48 L 47 46" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />

      {/* Ponte Central */}
      <path d="M 57 51 Q 60 48 63 51" stroke="#18181B" strokeWidth="2.2" fill="none" />

      {/* Aro Direito */}
      <circle cx="72" cy="52" r="9" fill="none" stroke="#18181B" strokeWidth="2.2" />
      <circle cx="72" cy="52" r="7.5" fill="#A5F3FC" opacity="0.3" />
      <path d="M 68 48 L 71 46" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />

      {/* Hastes */}
      <line x1="39" y1="52" x2="33" y2="49" stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="81" y1="52" x2="87" y2="49" stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" />
    </g>
  )
}

// ==========================================
// 3. MÃO / HANDHELD (Âncora: x: 88, y: 84)
// ==========================================

export function CoffeeMug() {
  return (
    <g id="acc-coffee-mug" className="select-none">
      {/* Fumaça animada subindo da caneca */}
      <motion.path
        d="M 86 74 Q 84 69 86 64"
        stroke="#E2E8F0"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
        animate={{ y: [0, -4, 0], opacity: [0.3, 0.8, 0.3] }}
        transition={{ repeat: Infinity, duration: 1.8 }}
      />
      <motion.path
        d="M 91 74 Q 93 68 91 63"
        stroke="#E2E8F0"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
        animate={{ y: [0, -5, 0], opacity: [0.2, 0.7, 0.2] }}
        transition={{ repeat: Infinity, duration: 2.2, delay: 0.4 }}
      />

      {/* Corpo da caneca cerâmica */}
      <rect x="82" y="78" width="13" height="15" rx="3" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.2" />
      {/* Café quentinho escuro no topo */}
      <ellipse cx="88.5" cy="79" rx="5.5" ry="1.8" fill="#543310" />

      {/* Asa da caneca */}
      <path
        d="M 95 81 C 99 81 99 89 95 89"
        stroke="#F8FAFC"
        strokeWidth="2"
        fill="none"
      />
      <path
        d="M 95 81 C 99 81 99 89 95 89"
        stroke="#CBD5E1"
        strokeWidth="1"
        fill="none"
      />

      {/* Mini coração gravado na caneca */}
      <path
        d="M 88.5 86 C 87.5 84.5 86 85.5 87 87 L 88.5 89 L 90 87 C 91 85.5 89.5 84.5 88.5 86 Z"
        fill="#EF4444"
      />
    </g>
  )
}

export function MiniLaptop() {
  return (
    <g id="acc-mini-laptop" className="select-none">
      {/* Base do teclado */}
      <path
        d="M 76 96 L 98 96 L 102 101 L 72 101 Z"
        fill="#94A3B8"
        stroke="#64748B"
        strokeWidth="1"
      />
      {/* Tela aberta brilhando */}
      <path
        d="M 80 80 L 100 80 L 98 96 L 78 96 Z"
        fill="#0F172A"
        stroke="#334155"
        strokeWidth="1"
      />
      {/* Brilho da tela (linhas simulando código) */}
      <line x1="82" y1="84" x2="94" y2="84" stroke="#38BDF8" strokeWidth="1" strokeLinecap="round" />
      <line x1="82" y1="87" x2="90" y2="87" stroke="#4ADE80" strokeWidth="1" strokeLinecap="round" />
      <line x1="82" y1="90" x2="96" y2="90" stroke="#F472B6" strokeWidth="1" strokeLinecap="round" />
      <line x1="82" y1="93" x2="88" y2="93" stroke="#FBBF24" strokeWidth="1" strokeLinecap="round" />
    </g>
  )
}

// ==========================================
// 4. AURA / FUNDO (Âncora: Centro 60, 60)
// ==========================================

export function SparklesAura() {
  return (
    <g id="acc-sparkles-aura" className="select-none">
      {/* Estrela 1 (topo esquerda) */}
      <motion.path
        d="M 22 26 L 24 20 L 26 26 L 32 28 L 26 30 L 24 36 L 22 30 L 16 28 Z"
        fill="#FACC15"
        animate={{ scale: [0.8, 1.25, 0.8], rotate: [0, 90, 180] }}
        transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut" }}
        style={{ originX: "24px", originY: "28px" }}
      />
      {/* Estrela 2 (topo direita) */}
      <motion.path
        d="M 94 22 L 95.5 17 L 97 22 L 102 23.5 L 97 25 L 95.5 30 L 94 25 L 89 23.5 Z"
        fill="#F59E0B"
        animate={{ scale: [1.1, 0.7, 1.1], rotate: [0, -90, -180] }}
        transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut", delay: 0.3 }}
        style={{ originX: "95.5px", originY: "23.5px" }}
      />
      {/* Estrela 3 (lateral esquerda baixa) */}
      <motion.path
        d="M 20 72 L 21.5 68 L 23 72 L 27 73.5 L 23 75 L 21.5 79 L 20 75 L 16 73.5 Z"
        fill="#FDE047"
        animate={{ scale: [0.6, 1.1, 0.6] }}
        transition={{ repeat: Infinity, duration: 1.8, delay: 0.7 }}
        style={{ originX: "21.5px", originY: "73.5px" }}
      />
    </g>
  )
}
