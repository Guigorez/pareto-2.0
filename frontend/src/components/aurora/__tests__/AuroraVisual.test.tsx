import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LunetaPerformanceChart } from "@/components/modules/sales/goals/LunetaPerformanceChart";
import { AuroraModuleBanner } from "../AuroraModuleBanner";

describe("Identidade do Aurora", () => {
  const scenes = [
    "vendas", "metas", "operacoes", "sop", "porto", "marketing",
    "financeiro", "colaboracao", "trabalho",
  ] as const;

  it.each(scenes)("preserva as duas iluminações de %s", (variant) => {
    const html = renderToStaticMarkup(
      <AuroraModuleBanner primary variant={variant} title="Área" />,
    );
    expect(html).toContain("<h1 ");
    const assets = ["claro", "escuro"].map((theme) => {
      const url = `/aurora/paisagens/${variant}-${theme}.svg`;
      expect(html).toContain(url);
      const art = readFileSync("public" + url, "utf8");
      expect(art).toContain('viewBox="0 0 760 184"');
      expect(art).not.toContain("var(--");
      return art;
    });
    expect(assets[0] === assets[1]).toBe(false);
  });

  it("recolhe a arte na conferência sem perder o título acessível", () => {
    const html = renderToStaticMarkup(
      <AuroraModuleBanner variant="metas" primary collapsed title="Metas de venda" />,
    );
    expect(html).toContain('data-aurora-banner-shell="collapsed"');
    expect(html).toContain('<h1 class="sr-only">Metas de venda</h1>');
  });
});

describe("Mostrador de Metas", () => {
  function renderGoal(targetVolume: number, actual?: number) {
    return renderToStaticMarkup(
      <LunetaPerformanceChart
        periods={[{ number: 1, label: "Semana 1", start: "2026-12-01", end: "2026-12-07" }]}
        products={[{
          materialId: "1", name: "Exemplo", sku: "A", stock: 0, cost: 1, taxCredit: 0,
          targetVolume, weeklyTargetVolumes: [], weeklyTargetMargins: [], weeklySpendMargins: [], weeklyTargetPrices: [10], tags: [],
        }]}
        performanceData={actual === undefined ? undefined : {
          products: [{
            product_code: "A", target_volume: targetVolume,
            periods: [{ period: 1, plan_vol: targetVolume, real_vol: actual }],
          }],
        }}
      />,
    );
  }

  it("preenche o arco proporcionalmente e mantém a leitura acima de 100%", () => {
    const half = renderGoal(100, 50);
    expect(half.match(/transform="rotate\(/g)).toHaveLength(64);
    expect(half.match(/stroke="color-mix/g)).toHaveLength(32);
    expect(half).toContain("50%");
    const above = renderGoal(100, 125);
    expect(above.match(/stroke="color-mix/g)).toHaveLength(64);
    expect(above).toContain("125%");
  });

  it("distingue vendas zeradas, leitura ausente e meta indefinida", () => {
    expect(renderGoal(100, 0)).toContain(">0%</strong>");
    expect(renderGoal(100)).toContain("Dados de vendas indisponíveis.");
    expect(renderGoal(0, 5)).toContain("Sem meta definida");
  });
});
