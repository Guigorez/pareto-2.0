import { describe, expect, it } from "vitest"
import {
  buildCorreiosLabelFilename,
  buildCorreiosNotaFiscalFilename,
} from "@/hooks/use-correios"

describe("buildCorreiosLabelFilename", () => {
  it("formats filename as <Nome da Pessoa>_<codigo_objeto>.pdf", () => {
    expect(buildCorreiosLabelFilename("Guilherme Andrade Oliveira", "AP790754111BR")).toBe(
      "Guilherme Andrade Oliveira_AP790754111BR.pdf"
    )
  })

  it("sanitizes invalid filename characters and collapses whitespace", () => {
    expect(buildCorreiosLabelFilename("  Maria / Silva: Teste*  ", "AP123456789BR")).toBe(
      "Maria Silva Teste_AP123456789BR.pdf"
    )
  })

  it("falls back to etiqueta_<identifier>.pdf when person name is missing", () => {
    expect(buildCorreiosLabelFilename("", "AP790754111BR")).toBe("etiqueta_AP790754111BR.pdf")
    expect(buildCorreiosLabelFilename("   ", undefined)).toBe("etiqueta_correios.pdf")
  })
})

describe("buildCorreiosNotaFiscalFilename", () => {
  it("formats filename with person name and NF number", () => {
    expect(buildCorreiosNotaFiscalFilename("Guilherme Andrade Oliveira", "15323", "AP790754111BR")).toBe(
      "Guilherme Andrade Oliveira_NF_15323.pdf"
    )
  })

  it("falls back to tracking code or nf suffix when fields are omitted", () => {
    expect(buildCorreiosNotaFiscalFilename("Maria", "", "AP123456789BR")).toBe("Maria_NF_AP123456789BR.pdf")
    expect(buildCorreiosNotaFiscalFilename("", "16216", "AP827965990BR")).toBe("NF_16216.pdf")
  })
})
