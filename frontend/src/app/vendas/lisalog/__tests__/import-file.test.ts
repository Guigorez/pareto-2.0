import { describe, expect, it } from "vitest";
import {
  describeDuplicateEtiquetasFile,
  describeImportRequestError,
  formatImportFileSize,
  importFileFingerprint,
  validateEtiquetasImportFile,
} from "../import-file";

describe("importação de etiquetas LisaLog · regras locais", () => {
  it("aceita as extensões que o canal exporta", () => {
    expect(validateEtiquetasImportFile({ name: "envios.xlsx", size: 1 }).valid).toBe(true);
    expect(validateEtiquetasImportFile({ name: "ENVIOS.XLS", size: 1 }).valid).toBe(true);
    expect(validateEtiquetasImportFile({ name: "envios.csv", size: 1 }).valid).toBe(true);
  });

  it("recusa arquivo inválido, sem extensão ou vazio com mensagem acionável", () => {
    const pdf = validateEtiquetasImportFile({ name: "envios.pdf", size: 1 });
    expect(pdf.valid).toBe(false);
    expect(pdf.error).toContain(".pdf");
    expect(pdf.error).toContain(".xlsx, .xls ou .csv");

    expect(validateEtiquetasImportFile({ name: "envios", size: 1 }).valid).toBe(false);
    expect(validateEtiquetasImportFile({ name: "envios.csv", size: 0 }).error).toContain("está vazio");
    expect(validateEtiquetasImportFile(null).valid).toBe(false);
  });

  it("avisa sobre planilha já validada sem impedir nova consulta", () => {
    const file = { name: "envios-agosto.xlsx", size: 900, lastModified: 123 };
    const validated = { fingerprint: importFileFingerprint(file), totalRecords: 18 };
    const notice = describeDuplicateEtiquetasFile(file, validated);

    expect(notice).toContain("18 registro");
    expect(notice).toContain("repete a consulta");
    expect(describeDuplicateEtiquetasFile({ ...file, size: 901 }, validated)).toBeNull();
  });

  it("formata tamanho e traduz o erro do servidor", () => {
    expect(formatImportFileSize(1024)).toBe("1.0 KB");
    expect(formatImportFileSize(null)).toBe("tamanho desconhecido");
    expect(
      describeImportRequestError(
        { response: { data: { detail: "Nenhum ID de pedido encontrado na planilha." } } },
        "falha",
      ),
    ).toBe("Nenhum ID de pedido encontrado na planilha.");
    expect(describeImportRequestError(undefined, "Não foi possível validar a planilha.")).toBe(
      "Não foi possível validar a planilha.",
    );
  });
});
