import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  summarizeImportCounts,
  type ShopeeUploadSummary,
} from "../shopee-ads-import-safety";

const summary = (overrides: Partial<ShopeeUploadSummary> = {}): ShopeeUploadSummary => ({
  filename: "relatorio.csv",
  format: "csv",
  report_type: "DADOS_GERAIS",
  ...overrides,
});

describe("summarizeImportCounts", () => {
  it("separa lidas, aplicadas, ignoradas e sem vínculo", () => {
    const counts = summarizeImportCounts(
      summary({ total_file_rows: 12, unmapped_rows_count: 3 }),
      { inserted_count: 2, updated_count: 1, skipped_count: 4 },
    );

    expect(counts).toEqual({
      readRows: 12,
      insertedRows: 2,
      updatedRows: 1,
      appliedRows: 3,
      skippedRows: 4,
      rejectedRows: 3,
    });
  });

  it("não inventa linhas lidas quando a prévia não informa o total", () => {
    const counts = summarizeImportCounts(summary({ valid_data_rows: 7 }), {
      inserted_count: 0,
      updated_count: 0,
      skipped_count: 0,
    });

    expect(counts.readRows).toBe(7);
    expect(counts.appliedRows).toBe(0);
    expect(counts.rejectedRows).toBe(0);
  });

  it("protege contra contagens negativas devolvidas pelo servidor", () => {
    const counts = summarizeImportCounts(summary(), {
      inserted_count: -2,
      updated_count: -1,
      skipped_count: -3,
    });

    expect(counts.appliedRows).toBe(0);
    expect(counts.skippedRows).toBe(0);
  });
});

const dialogSources = {
  shopee: readFileSync(new URL("../ShopeeAdsImportDialog.tsx", import.meta.url), "utf8"),
  mercadoLivre: readFileSync(new URL("../MercadoLivreAdsImportDialog.tsx", import.meta.url), "utf8"),
  tiktok: readFileSync(new URL("../TikTokAdsImportDialog.tsx", import.meta.url), "utf8"),
};

describe("integridade prévia → confirmar nos três canais", () => {
  it("envia o token da prévia na confirmação", () => {
    for (const source of Object.values(dialogSources)) {
      expect(source).toContain("preview_token");
    }
  });

  it("regera a prévia quando a confirmação é recusada com 409", () => {
    for (const source of Object.values(dialogSources)) {
      expect(source).toContain("status === 409");
    }
  });

  it("mostra as contagens de ignoradas e sem vínculo no resultado", () => {
    for (const source of Object.values(dialogSources)) {
      expect(source).toContain("Ignoradas");
      expect(source).toContain("Sem vínculo");
    }
  });

  it("avisa que salvar o vínculo grava imediatamente no catálogo", () => {
    expect(dialogSources.mercadoLivre).toContain("Salvar o vínculo grava imediatamente");
    expect(dialogSources.tiktok).toContain("Salvar o vínculo grava imediatamente");
  });
});
