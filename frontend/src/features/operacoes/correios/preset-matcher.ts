import type { CorreiosContentItem, CorreiosEmbalagemPreset } from "@/hooks/use-correios"

function normalizeMatchText(value: string): string {
  return value.toLowerCase().replace(/,/g, ".").replace(/\s+/g, " ").trim()
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

export function findMatchingEmbalagemPreset(
  itens: CorreiosContentItem[],
  presets: CorreiosEmbalagemPreset[]
): CorreiosEmbalagemPreset | undefined {
  if (!itens.length || !presets.length) return undefined

  // Match longer preset names first (e.g. 12L before 2L, 2,5L before 2L)
  const sorted = [...presets].sort(
    (a, b) => normalizeMatchText(b.nome).length - normalizeMatchText(a.nome).length
  )

  for (const item of itens) {
    const desc = normalizeMatchText(item.conteudo || "")
    if (!desc) continue

    for (const preset of sorted) {
      const token = normalizeMatchText(preset.nome)
      if (!token) continue
      const pattern = new RegExp(`(^|[^a-z0-9.])${escapeRegExp(token)}(?=$|[^a-z0-9.])`)
      if (pattern.test(desc)) {
        return preset
      }
    }
  }

  return undefined
}
