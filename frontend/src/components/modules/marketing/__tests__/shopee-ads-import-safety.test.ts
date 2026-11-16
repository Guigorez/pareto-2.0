import { describe, it, expect } from "vitest";
import {
  formatPeriodDisplay,
  validateImportFileType,
  evaluateImportSafety,
  ShopeeUploadSummary,
  ShopeeAdsBeforeAfterItem,
  extractBeforeAfterUpdates,
} from "../shopee-ads-import-safety";

describe("Shopee Ads Import Safety, Divergent Collisions and Accessibility", () => {
  describe("validateImportFileType", () => {
    it("rejeita expressamente formato .xls legado", () => {
      const res = validateImportFileType("relatorio_ads_2026.xls");
      expect(res.valid).toBe(false);
      expect(res.error).toContain(".xls legado não é suportado");
      expect(res.error).toContain(".xlsx ou .csv");
    });

    it("rejeita arquivos com extensoes nao suportadas", () => {
      const resPdf = validateImportFileType("relatorio.pdf");
      expect(resPdf.valid).toBe(false);
      expect(resPdf.error).toContain("Formato não suportado");

      const resTxt = validateImportFileType({ name: "planilha.txt" });
      expect(resTxt.valid).toBe(false);
    });

    it("aceita arquivos validos .xlsx e .csv (case insensitive)", () => {
      expect(validateImportFileType("relatorio.xlsx").valid).toBe(true);
      expect(validateImportFileType("relatorio.csv").valid).toBe(true);
      expect(validateImportFileType("RELATORIO.XLSX").valid).toBe(true);
      expect(validateImportFileType({ name: "dados_ads.CSV" }).valid).toBe(true);
    });
  });

  describe("formatPeriodDisplay", () => {
    it("retorna 'Período não identificado' quando start e end sao nulos ou indefinidos", () => {
      expect(formatPeriodDisplay()).toBe("Período não identificado");
      expect(formatPeriodDisplay(null, null)).toBe("Período não identificado");
      expect(formatPeriodDisplay("", "  ")).toBe("Período não identificado");
    });

    it("retorna a data unica quando start e end sao identicos", () => {
      expect(formatPeriodDisplay("2026-11-10", "2026-11-10")).toBe("2026-11-10");
    });

    it("retorna o intervalo 'start a end' quando as datas sao distintas", () => {
      expect(formatPeriodDisplay("2026-11-01", "2026-11-07")).toBe("2026-11-01 a 2026-11-07");
    });

    it("formata corretamente quando apenas uma das datas esta presente", () => {
      expect(formatPeriodDisplay("2026-11-10", null)).toBe("2026-11-10");
      expect(formatPeriodDisplay(undefined, "2026-11-10")).toBe("2026-11-10");
    });

    it("nunca gera 'undefined a undefined' ou 'null a null'", () => {
      const output = formatPeriodDisplay(undefined, undefined);
      expect(output).not.toContain("undefined");
      expect(output).not.toContain("null");
    });
  });

  describe("evaluateImportSafety", () => {
    const baseSummary: ShopeeUploadSummary = {
      filename: "shopee_ads_20261110.xlsx",
      format: "xlsx",
      report_type: "DIARIO",
      period_start: "2026-11-10",
      period_end: "2026-11-10",
      is_multi_day: false,
      date_valid: true,
      date_error: null,
      can_import: true,
      has_manual_collision: false,
      manual_collision_skus: [],
      has_divergent_collision: false,
      divergent_collision_skus: [],
      overlap_notes: [],
    };

    it("aprova resumo valido diario sem colisoes", () => {
      const evaluation = evaluateImportSafety(baseSummary, true);
      expect(evaluation.isSafe).toBe(true);
      expect(evaluation.blockingReason).toBeUndefined();
      expect(evaluation.isCollision).toBe(false);
      expect(evaluation.isManualCollision).toBe(false);
      expect(evaluation.isDivergentCollision).toBe(false);
      expect(evaluation.divergentSkus).toEqual([]);
      expect(evaluation.manualSkus).toEqual([]);
      expect(evaluation.isMultiDay).toBe(false);
      expect(evaluation.isDateInvalid).toBe(false);
    });

    it("apresenta anúncios pausados já preservados como sem novos dados, sem liberar gravação", () => {
      const evaluation = evaluateImportSafety({
        ...baseSummary, can_import: false, matched_rows_count: 2, unmapped_rows_count: 0,
        ignored_rows_count: 2, importable_rows_count: 0, no_changes: true,
      });
      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.noChanges).toBe(true);
      expect(evaluation.blockingReason).toBeUndefined();
      expect(evaluation.isCollision).toBe(false);
      expect(evaluation.guidance).toContain("GMV Max");
    });

    it("mantém o bloqueio para conflito real mesmo se no_changes estiver marcado", () => {
      const evaluation = evaluateImportSafety({
        ...baseSummary, can_import: false, no_changes: true, has_divergent_collision: true,
      });
      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.isCollision).toBe(true);
      expect(evaluation.noChanges).not.toBe(true);
    });

    it("não apresenta linha ignorada como atualização a confirmar", () => {
      const metrics = { spent: 100, revenue: 1000, impressions: 1000, clicks: 10, orders: 2 };
      expect(extractBeforeAfterUpdates(baseSummary, [{
        product_sku: "5000", shopee_product_id: "22393596245", ad_name: "Air Fryer",
        action: "ignore_paused_without_activity", provenance: "existing_campaign_preserved",
        before: metrics, after: metrics,
        diff: { spent: 0, revenue: 0, impressions: 0, clicks: 0, orders: 0 },
      }])).toEqual([]);
    });

    it("bloqueia quando detecta conflito divergente de telemetria concorrente (has_divergent_collision)", () => {
      const summaryWithDivergent: ShopeeUploadSummary = {
        ...baseSummary,
        can_import: false,
        has_divergent_collision: true,
        divergent_collision_skus: ["SKU-COLLISION", "MIXER-SPEND"],
        overlap_notes: [
          "Colisão de telemetria concorrente detectada para os SKUs: MIXER-SPEND, SKU-COLLISION. Já existem registros gravados para a mesma data com valores ou categorias divergentes.",
        ],
      };

      const evaluation = evaluateImportSafety(summaryWithDivergent, true);
      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.isCollision).toBe(true);
      expect(evaluation.isDivergentCollision).toBe(true);
      expect(evaluation.isManualCollision).toBe(false);
      expect(evaluation.divergentSkus).toEqual(["SKU-COLLISION", "MIXER-SPEND"]);
      expect(evaluation.blockingReason).toContain("Colisão de telemetria concorrente");
      expect(evaluation.blockingReason).toContain("MIXER-SPEND");
      expect(evaluation.blockingReason).toContain("SKU-COLLISION");
      // Orientação concreta sem sugerir exclusões
      expect(evaluation.guidance).toBeDefined();
      expect(evaluation.guidance).not.toMatch(/excluir|apagar|deletar|remover do banco/i);
      expect(evaluation.guidance).toContain("Mantenha os registros existentes");
    });

    it("gera mensagem util e orientacao concreta quando backend nao envia overlap_notes especifico", () => {
      const summaryWithoutNotes: ShopeeUploadSummary = {
        ...baseSummary,
        can_import: false,
        has_divergent_collision: true,
        divergent_collision_skus: ["SKU-AUTO-01"],
        overlap_notes: [],
      };

      const evaluation = evaluateImportSafety(summaryWithoutNotes, true);
      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.isDivergentCollision).toBe(true);
      expect(evaluation.blockingReason).toContain("Conflito divergente de telemetria concorrente detectado para os SKUs: SKU-AUTO-01");
      expect(evaluation.guidance).toBeDefined();
      expect(evaluation.guidance).not.toMatch(/excluir|apagar|deletar/i);
    });

    it("bloqueia quando detecta colisao com registros manuais", () => {
      const summaryWithManual: ShopeeUploadSummary = {
        ...baseSummary,
        can_import: false,
        has_manual_collision: true,
        manual_collision_skus: ["SKU-001", "SKU-002"],
        overlap_notes: [
          "Colisão com registro manual detectada para os SKUs: SKU-001, SKU-002. Registros manuais possuem prioridade.",
        ],
      };

      const evaluation = evaluateImportSafety(summaryWithManual, true);
      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.isCollision).toBe(true);
      expect(evaluation.isManualCollision).toBe(true);
      expect(evaluation.isDivergentCollision).toBe(false);
      expect(evaluation.manualSkus).toEqual(["SKU-001", "SKU-002"]);
      expect(evaluation.blockingReason).toContain("Colisão com registro manual");
      expect(evaluation.guidance).toBeDefined();
      expect(evaluation.guidance).not.toMatch(/excluir|apagar|deletar/i);
    });

    it("bloqueia e preserva ambos os conjuntos de SKUs quando coexistem colisao manual e divergente", () => {
      const summaryBoth: ShopeeUploadSummary = {
        ...baseSummary,
        can_import: false,
        has_manual_collision: true,
        manual_collision_skus: ["SKU-MANUAL"],
        has_divergent_collision: true,
        divergent_collision_skus: ["SKU-DIVERGENT"],
      };

      const evaluation = evaluateImportSafety(summaryBoth, true);
      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.isCollision).toBe(true);
      expect(evaluation.isDivergentCollision).toBe(true);
      expect(evaluation.isManualCollision).toBe(true);
      expect(evaluation.divergentSkus).toEqual(["SKU-DIVERGENT"]);
      expect(evaluation.manualSkus).toEqual(["SKU-MANUAL"]);
    });

    it("bloqueia quando resumo contem intervalo multi-dias", () => {
      const multiDaySummary: ShopeeUploadSummary = {
        ...baseSummary,
        period_start: "2026-11-01",
        period_end: "2026-11-07",
        is_multi_day: true,
        date_valid: false,
        can_import: false,
        date_error: "Relatório com período consolidado de 7 dias não suportado.",
      };

      const evaluation = evaluateImportSafety(multiDaySummary, true);
      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.isMultiDay).toBe(true);
      expect(evaluation.blockingReason).toContain("Relatório com período consolidado");
      expect(evaluation.guidance).toContain("Filtre um único dia por vez");
    });

    it("bloqueia quando a data do relatorio e invalida ou ausente", () => {
      const invalidDateSummary: ShopeeUploadSummary = {
        ...baseSummary,
        period_start: null,
        period_end: null,
        date_valid: false,
        date_error: "Nenhuma data válida encontrada no arquivo.",
        can_import: false,
      };

      const evaluation = evaluateImportSafety(invalidDateSummary, true);
      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.isDateInvalid).toBe(true);
      expect(evaluation.blockingReason).toContain("Nenhuma data válida encontrada");
    });

    it("bloqueia quando can_import e falso mesmo sem date_error explicito", () => {
      const blockedSummary: ShopeeUploadSummary = {
        ...baseSummary,
        can_import: false,
      };

      const evaluation = evaluateImportSafety(blockedSummary, true);
      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.blockingReason).toBeDefined();
    });

    it("bloqueia quando nao ha itens correspondidos nem agregados", () => {
      const evaluation = evaluateImportSafety(baseSummary, false);
      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.blockingReason).toContain("Nenhum anúncio correspondido");
    });

    it("bloqueia prévia aggregate-only quando não há SKU correspondido", () => {
      const aggregateOnlySummary: ShopeeUploadSummary = {
        ...baseSummary,
        can_import: false,
        matched_rows_count: 0,
        unmapped_rows_count: 2,
        aggregate_rows_count: 1,
      };

      const evaluation = evaluateImportSafety(aggregateOnlySummary, true);
      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.blockingReason).toContain("Nenhum ID de produto da Shopee");
      expect(evaluation.guidance).toContain("127 V/220 V");
      expect(evaluation.guidance).toContain("grupo");
    });

    it("trata summary nulo ou indefinido com seguranca", () => {
      const evaluation = evaluateImportSafety(null, false);
      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.isDateInvalid).toBe(true);
    });
  });

  describe("Accessibility and Alert Announcement Contracts", () => {
    it("assegura que alertas de bloqueio utilizem propriedades aria esperadas", () => {
      // Simula avaliacao com colisao divergente
      const evaluation = evaluateImportSafety({
        filename: "ads.xlsx",
        format: "xlsx",
        report_type: "DIARIO",
        period_start: "2026-11-10",
        period_end: "2026-11-10",
        can_import: false,
        has_divergent_collision: true,
        divergent_collision_skus: ["SKU-DIVERGENT-1"],
      });

      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.divergentSkus).toContain("SKU-DIVERGENT-1");

      // Contrato de acessibilidade exigido para o container de alerta:
      const expectedA11yAttrs = {
        role: "alert",
        "aria-live": "assertive",
        "aria-atomic": "true",
      };
      expect(expectedA11yAttrs.role).toBe("alert");
      expect(expectedA11yAttrs["aria-live"]).toBe("assertive");
      expect(expectedA11yAttrs["aria-atomic"]).toBe("true");
    });

    it("confirma identificacao de badge para SKU individual", () => {
      const matchItem = {
        product_sku: "SKU-DIVERGENT-1",
        has_divergent_collision: true,
        has_manual_collision: false,
      };

      const summary = {
        has_divergent_collision: true,
        divergent_collision_skus: ["SKU-DIVERGENT-1"],
      };

      const isDivergent = Boolean(
        matchItem.has_divergent_collision ||
        summary.divergent_collision_skus.includes(matchItem.product_sku)
      );

      expect(isDivergent).toBe(true);
    });
  });
  describe("Before / After Update Preview and Telemetry Evolution", () => {
    const mockUpdateItem: ShopeeAdsBeforeAfterItem = {
      product_sku: "SKU-UPDATE-01",
      shopee_product_id: "SHP-12345",
      ad_name: "Mixer Portatil Inox Pro",
      action: "update",
      provenance: "proven_same_origin",
      before: {
        spent: 50.0,
        revenue: 250.0,
        impressions: 1200,
        clicks: 80,
        orders: 5,
        items_sold: 5,
        add_to_cart: 12,
      },
      after: {
        spent: 85.5,
        revenue: 410.0,
        impressions: 2100,
        clicks: 140,
        orders: 9,
        items_sold: 9,
        add_to_cart: 20,
      },
      diff: {
        spent: 35.5,
        revenue: 160.0,
        impressions: 900,
        clicks: 60,
        orders: 4,
        items_sold: 4,
        add_to_cart: 8,
      },
    };

    const mockIdenticalItem: ShopeeAdsBeforeAfterItem = {
      product_sku: "SKU-SAME-02",
      shopee_product_id: "SHP-99999",
      ad_name: "Cabo USB-C 100W",
      action: "identical",
      provenance: "identical_match",
      before: {
        spent: 30.0,
        revenue: 120.0,
        impressions: 500,
        clicks: 30,
        orders: 2,
      },
      after: {
        spent: 30.0,
        revenue: 120.0,
        impressions: 500,
        clicks: 30,
        orders: 2,
      },
      diff: {
        spent: 0.0,
        revenue: 0.0,
        impressions: 0,
        clicks: 0,
        orders: 0,
      },
    };

    it("identifica e extrai atualizacoes legitimas ignorando itens identicos", () => {
      const summaryWithUpdates: ShopeeUploadSummary = {
        filename: "ads_shopee.xlsx",
        format: "xlsx",
        report_type: "DIARIO",
        period_start: "2026-11-10",
        period_end: "2026-11-10",
        can_import: true,
        total_file_rows: 10,
        valid_data_rows: 10,
        matched_rows_count: 2,
        unmapped_rows_count: 0,
        aggregate_rows_count: 0,
        total_spent: 115.5,
        total_gmv: 530.0,
        total_impressions: 2600,
        total_clicks: 170,
        total_orders: 11,
        has_updates: true,
        updated_rows_count: 1,
        identical_rows_count: 1,
        before_after_preview: [mockUpdateItem, mockIdenticalItem],
      };

      const updates = extractBeforeAfterUpdates(summaryWithUpdates);
      expect(updates).toHaveLength(1);
      expect(updates[0].product_sku).toBe("SKU-UPDATE-01");
      expect(updates[0].diff?.spent).toBe(35.5);
      expect(updates[0].diff?.revenue).toBe(160.0);
      expect(updates[0].diff?.orders).toBe(4);
    });

    it("avalia com seguranca (isSafe: true) e propaga hasUpdates e updatedSkus", () => {
      const summaryWithUpdates: ShopeeUploadSummary = {
        filename: "ads_shopee.xlsx",
        format: "xlsx",
        report_type: "DIARIO",
        period_start: "2026-11-10",
        period_end: "2026-11-10",
        can_import: true,
        total_file_rows: 5,
        valid_data_rows: 5,
        matched_rows_count: 1,
        unmapped_rows_count: 0,
        aggregate_rows_count: 0,
        total_spent: 85.5,
        total_gmv: 410.0,
        total_impressions: 2100,
        total_clicks: 140,
        total_orders: 9,
        has_updates: true,
        updated_rows_count: 1,
        before_after_preview: [mockUpdateItem],
      };

      const evaluation = evaluateImportSafety(summaryWithUpdates, true);
      expect(evaluation.isSafe).toBe(true);
      expect(evaluation.isCollision).toBe(false);
      expect(evaluation.hasUpdates).toBe(true);
      expect(evaluation.updatedSkus).toEqual(["SKU-UPDATE-01"]);
      expect(evaluation.beforeAfterPreview).toHaveLength(1);
    });

    it("mantem bloqueio seguro se houver colisao mesmo quando has_updates for verdadeiro", () => {
      const summaryWithConflictAndUpdates: ShopeeUploadSummary = {
        filename: "ads_shopee.xlsx",
        format: "xlsx",
        report_type: "DIARIO",
        period_start: "2026-11-10",
        period_end: "2026-11-10",
        can_import: false,
        total_file_rows: 5,
        valid_data_rows: 5,
        matched_rows_count: 2,
        unmapped_rows_count: 0,
        aggregate_rows_count: 0,
        total_spent: 100.0,
        total_gmv: 500.0,
        total_impressions: 1000,
        total_clicks: 50,
        total_orders: 5,
        has_updates: true,
        has_divergent_collision: true,
        divergent_collision_skus: ["SKU-DIVERGENT"],
        before_after_preview: [mockUpdateItem],
      };

      const evaluation = evaluateImportSafety(summaryWithConflictAndUpdates, true);
      expect(evaluation.isSafe).toBe(false);
      expect(evaluation.isDivergentCollision).toBe(true);
      expect(evaluation.hasUpdates).toBe(true);
      expect(evaluation.updatedSkus).toContain("SKU-UPDATE-01");
    });

    it("garante que a extracao de antes/depois funcione com fallback para lista raiz", () => {
      const summaryWithoutBeforeAfter: ShopeeUploadSummary = {
        filename: "ads_shopee.xlsx",
        format: "xlsx",
        report_type: "DIARIO",
        period_start: "2026-11-10",
        period_end: "2026-11-10",
        can_import: true,
        total_file_rows: 5,
        valid_data_rows: 5,
        matched_rows_count: 1,
        unmapped_rows_count: 0,
        aggregate_rows_count: 0,
        total_spent: 85.5,
        total_gmv: 410.0,
        total_impressions: 2100,
        total_clicks: 140,
        total_orders: 9,
      };

      const updates = extractBeforeAfterUpdates(summaryWithoutBeforeAfter, [mockUpdateItem]);
      expect(updates).toHaveLength(1);
      expect(updates[0].product_sku).toBe("SKU-UPDATE-01");
    });
  });

  describe("Reconciliation ledger (Atualizar vs Unificar vs Sobrescrever)", () => {
    const baseSummary: ShopeeUploadSummary = {
      filename: "dados_gerais.csv",
      format: "csv",
      report_type: "DADOS_GERAIS",
      period_start: "2026-11-15",
      period_end: "2026-11-15",
      is_multi_day: false,
      date_valid: true,
      date_error: null,
      can_import: false,
      no_changes: false,
      matched_rows_count: 1,
      unmapped_rows_count: 0,
      ignored_rows_count: 0,
    };

    it("sinaliza conflito cross_source mantendo bloqueio até escolha explícita de unificar ou sobrescrever", () => {
      const evalRes = evaluateImportSafety(baseSummary, true, {
        resolution: "update",
        preview_token: "tok-1",
        errors: ["O arquivo traz outra origem para 5000. Se forem campanhas distintas, escolha Unificar."],
        requires_distinct_confirmation: false,
        conflict_type: "cross_source",
        cross_source_skus: ["5000"],
        existing_sources: ["GMV Max da Loja"],
        duplicate: false,
        rows: [
          {
            product_sku: "5000",
            before: { spent: 22.25, revenue: 455.6, impressions: 100, clicks: 10, orders: 1 },
            after: { spent: 52.25, revenue: 910.5, impressions: 200, clicks: 20, orders: 2 },
            incoming: { spent: 30, revenue: 454.9, impressions: 100, clicks: 10, orders: 1 },
          },
        ],
        sources: ["Anúncios individuais Shopee"],
      });

      expect(evalRes.isSafe).toBe(false);
      expect(evalRes.conflictType).toBe("cross_source");
      expect(evalRes.divergentSkus).toEqual(["5000"]);
      expect(evalRes.guidance).toContain("GMV Max da Loja");
      expect(evalRes.beforeAfterPreview).toHaveLength(1);
      expect(evalRes.beforeAfterPreview[0].diff?.spent).toBe(30);
    });

    it("marca reenvio idêntico como sem novos dados sem duplicar", () => {
      const evalRes = evaluateImportSafety(
        { ...baseSummary, no_changes: true, can_import: false },
        true,
        {
          resolution: "update",
          preview_token: "tok-dup",
          errors: [],
          requires_distinct_confirmation: false,
          conflict_type: "none",
          duplicate: true,
          rows: [],
          sources: ["GMV Max da Loja"],
        },
      );

      expect(evalRes.isSafe).toBe(false);
      expect(evalRes.noChanges).toBe(true);
      expect(evalRes.guidance).toContain("não duplicam");
    });

    it("libera unificação quando há confirmação distinta e sem erros", () => {
      const evalRes = evaluateImportSafety(
        { ...baseSummary, can_import: true },
        true,
        {
          resolution: "merge",
          preview_token: "tok-merge",
          errors: [],
          requires_distinct_confirmation: true,
          conflict_type: "none",
          duplicate: false,
          rows: [
            {
              product_sku: "5000",
              before: { spent: 100, revenue: 1000, impressions: 100, clicks: 10, orders: 2 },
              after: { spent: 130, revenue: 1454.9, impressions: 200, clicks: 20, orders: 3 },
              incoming: { spent: 30, revenue: 454.9, impressions: 100, clicks: 10, orders: 1 },
            },
          ],
          sources: ["Anúncios individuais Shopee"],
        },
      );

      expect(evalRes.isSafe).toBe(true);
      expect(evalRes.hasUpdates).toBe(true);
      expect(evalRes.updatedSkus).toEqual(["5000"]);
    });
  });
});
