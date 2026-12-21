import { describe, expect, it } from "vitest";
import {
  describeDuplicateMarketplaceFile,
  describeImportRequestError,
  fileExtension,
  formatImportFileSize,
  importFileFingerprint,
  validateMarketplaceImportFile,
} from "../import-file";

describe("importação de extratos · regras locais", () => {
  it("aceita .xlsx, .xls e .csv sem diferenciar maiúsculas", () => {
    expect(validateMarketplaceImportFile({ name: "extrato.xlsx", size: 10 }).valid).toBe(true);
    expect(validateMarketplaceImportFile({ name: "EXTRATO.XLS", size: 10 }).valid).toBe(true);
    expect(validateMarketplaceImportFile({ name: "extrato.CSV", size: 10 }).valid).toBe(true);
    expect(fileExtension("extrato.CSV")).toBe(".csv");
  });

  it("recusa formato fora da lista e explica o motivo", () => {
    const pdf = validateMarketplaceImportFile({ name: "extrato.pdf", size: 10 });
    expect(pdf.valid).toBe(false);
    expect(pdf.error).toContain(".pdf");
    expect(pdf.error).toContain(".xlsx, .xls ou .csv");

    const noExtension = validateMarketplaceImportFile({ name: "extrato", size: 10 });
    expect(noExtension.valid).toBe(false);
    expect(noExtension.error).toContain("não tem extensão");
  });

  it("recusa arquivo vazio e seleção ausente", () => {
    const empty = validateMarketplaceImportFile({ name: "extrato.csv", size: 0 });
    expect(empty.valid).toBe(false);
    expect(empty.error).toContain("está vazio");

    expect(validateMarketplaceImportFile(null).valid).toBe(false);
    expect(validateMarketplaceImportFile(undefined).valid).toBe(false);
  });

  it("identifica a repetição do mesmo arquivo já enviado sem bloquear", () => {
    const file = { name: "Extrato Julho.xlsx", size: 2048, lastModified: 1700000000000 };
    const sent = { fingerprint: importFileFingerprint(file), batchId: 42 };

    const notice = describeDuplicateMarketplaceFile(file, sent);
    expect(notice).toContain("lote 42");
    expect(notice).toContain("novo lote");
    expect(describeDuplicateMarketplaceFile({ ...file, size: 2049 }, sent)).toBeNull();
    expect(describeDuplicateMarketplaceFile(file, null)).toBeNull();
  });

  it("formata tamanhos legíveis e trata valores ausentes", () => {
    expect(formatImportFileSize(512)).toBe("512 B");
    expect(formatImportFileSize(2048)).toBe("2.0 KB");
    expect(formatImportFileSize(2 * 1024 ** 2)).toBe("2.0 MB");
    expect(formatImportFileSize(undefined)).toBe("tamanho desconhecido");
    expect(formatImportFileSize(-1)).toBe("tamanho desconhecido");
  });

  it("extrai a mensagem do servidor para a nova tentativa", () => {
    expect(
      describeImportRequestError(
        { response: { data: { detail: "Extrato sem colunas reconhecidas." } } },
        "falha",
      ),
    ).toBe("Extrato sem colunas reconhecidas.");
    expect(
      describeImportRequestError(
        { response: { data: { detail: [{ msg: "Campo obrigatório" }, { msg: "Competência inválida" }] } } },
        "falha",
      ),
    ).toBe("Campo obrigatório Competência inválida");
    expect(describeImportRequestError(new Error("Falha de rede"), "falha")).toBe("Falha de rede");
    expect(describeImportRequestError({}, "Não foi possível enviar o extrato.")).toBe(
      "Não foi possível enviar o extrato.",
    );
  });
});
