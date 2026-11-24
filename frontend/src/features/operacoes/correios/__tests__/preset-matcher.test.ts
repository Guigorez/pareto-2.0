import { describe, expect, it } from "vitest"
import type { CorreiosEmbalagemPreset } from "@/hooks/use-correios"
import { findMatchingEmbalagemPreset } from "../preset-matcher"

const PRESETS: CorreiosEmbalagemPreset[] = [
  { id: "preset-12l", nome: "12L", formato_objeto: "2", altura_cm: 45, largura_cm: 40, comprimento_cm: 50, diametro_cm: 0, peso_gramas: 8000, valor_padrao: 449.9 },
  { id: "preset-2l", nome: "2L", formato_objeto: "2", altura_cm: 28, largura_cm: 25, comprimento_cm: 25, diametro_cm: 0, peso_gramas: 2500, valor_padrao: 169.9 },
  { id: "preset-2-5l", nome: "2,5L", formato_objeto: "2", altura_cm: 29, largura_cm: 25, comprimento_cm: 32, diametro_cm: 0, peso_gramas: 3000, valor_padrao: 199.9 },
  { id: "preset-4-5l", nome: "4,5L", formato_objeto: "2", altura_cm: 35, largura_cm: 35, comprimento_cm: 32, diametro_cm: 0, peso_gramas: 4300, valor_padrao: 249.9 },
  { id: "preset-8l", nome: "8L", formato_objeto: "2", altura_cm: 35, largura_cm: 36, comprimento_cm: 43, diametro_cm: 0, peso_gramas: 6200, valor_padrao: 329.9 },
]

describe("findMatchingEmbalagemPreset", () => {
  it("matches 4.5L in ERP product description to 4,5L preset", () => {
    const match = findMatchingEmbalagemPreset(
      [{ conteudo: "Air Fryer 4.5L Digital RA430DV - 127V", quantidade: "1", valor: "256.41" }],
      PRESETS
    )
    expect(match?.id).toBe("preset-4-5l")
    expect(match?.peso_gramas).toBe(4300)
    expect(match?.valor_padrao).toBe(249.9)
  })

  it("does not confuse 12L or 2.5L with 2L", () => {
    const match12 = findMatchingEmbalagemPreset(
      [{ conteudo: "Fritadeira Air Fryer 12L RC008", quantidade: "1", valor: "449.90" }],
      PRESETS
    )
    const match25 = findMatchingEmbalagemPreset(
      [{ conteudo: "Air Fryer 2.5L RA311M", quantidade: "1", valor: "199.90" }],
      PRESETS
    )
    const match2 = findMatchingEmbalagemPreset(
      [{ conteudo: "Air Fryer 2L Compacta", quantidade: "1", valor: "169.90" }],
      PRESETS
    )
    expect(match12?.id).toBe("preset-12l")
    expect(match25?.id).toBe("preset-2-5l")
    expect(match2?.id).toBe("preset-2l")
  })

  it("returns undefined for unregistered products", () => {
    const match = findMatchingEmbalagemPreset(
      [{ conteudo: "Mixer Vertical 400W", quantidade: "1", valor: "120.00" }],
      PRESETS
    )
    expect(match).toBeUndefined()
  })
})
