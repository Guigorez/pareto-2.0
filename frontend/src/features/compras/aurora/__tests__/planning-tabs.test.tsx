import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ClosingEmptyIllustration } from "../ClosingEmptyIllustration";
import {
  ClosingReceiptCard,
  type ClosingReceiptCardProps,
} from "../ClosingReceiptCard";
import {
  FinanceDonutCard,
  type FinanceDonutCardProps,
} from "../FinanceDonutCard";

function renderReceipt(overrides: Partial<ClosingReceiptCardProps> = {}): string {
  const props: ClosingReceiptCardProps = {
    containerLabel: "CTN-01",
    forecastBrl: 10000,
    actualBrl: 9200,
    hasActualCosts: true,
    totalUnits: 100,
    totalCbm: 12.5,
    ...overrides,
  };

  return renderToStaticMarkup(<ClosingReceiptCard {...props} />);
}

function renderDonut(overrides: Partial<FinanceDonutCardProps> = {}): string {
  const props: FinanceDonutCardProps = {
    paidBrl: 173,
    remainingBrl: 827,
    totalBrl: 1000,
    ...overrides,
  };

  return renderToStaticMarkup(<FinanceDonutCard {...props} />);
}

describe("ClosingReceiptCard", () => {
  it("formata previsão, custos informados, diferença e média por unidade", () => {
    const html = renderReceipt();

    expect(html).toContain("CTN-01");
    expect(html).toContain("Previsão atual");
    expect(html).toContain("R$ 10.000,00");
    expect(html).toContain("Custos informados");
    expect(html).toContain("R$ 9.200,00");
    expect(html).toContain("Diferença");
    expect(html).toContain("-R$ 800,00");
    expect(html).toContain('data-tone="credit"');
    expect(html).toContain("Média por unidade");
    expect(html).toContain("R$ 92,00");
    expect(html).toContain("100 unidades · 12,50 m³");
    expect(html).toContain("FECHAMENTO REAL");
  });

  it("marca diferença positiva como débito e respeita o rodapé informado", () => {
    const html = renderReceipt({
      forecastBrl: 10000,
      actualBrl: 11250,
      totalUnits: 50,
      footerLabel: "FECHAMENTO PREVISTO",
    });

    expect(html).toContain("+R$ 1.250,00");
    expect(html).toContain('data-tone="debit"');
    expect(html).toContain("R$ 225,00");
    expect(html).toContain("50 unidades · 12,50 m³");
    expect(html).toContain("FECHAMENTO PREVISTO");
  });

  it("mostra travessões quando os custos reais não foram informados", () => {
    const html = renderReceipt({ hasActualCosts: false });

    expect(html).toContain("Custos informados");
    expect(html.match(/>—</g)).toHaveLength(3);
    expect(html).not.toContain('data-tone="credit"');
    expect(html).not.toContain('data-tone="debit"');
    expect(html).not.toContain("NaN");
  });
});

describe("FinanceDonutCard", () => {
  it("renderiza 0% pago", () => {
    const html = renderDonut({
      paidBrl: 0,
      remainingBrl: 1000,
      totalBrl: 1000,
    });

    expect(html).toContain('aria-label="0,0% pago"');
    expect(html).toContain(">0,0%</strong>");
    expect(html).toContain("R$ 0,00");
    expect(html).toContain("R$ 1.000,00");
    expect(html).not.toContain("NaN");
  });

  it("renderiza 17,3% pago com os valores em reais", () => {
    const html = renderDonut();

    expect(html).toContain('aria-label="17,3% pago"');
    expect(html).toContain(">17,3%</strong>");
    expect(html).toContain("R$ 173,00");
    expect(html).toContain("R$ 827,00");
    expect(html).toContain("R$ 1.000,00");
    expect(html).not.toContain("NaN");
  });

  it("renderiza 100% pago", () => {
    const html = renderDonut({
      paidBrl: 1000,
      remainingBrl: 0,
      totalBrl: 1000,
    });

    expect(html).toContain('aria-label="100,0% pago"');
    expect(html).toContain(">100,0%</strong>");
    expect(html).not.toContain("NaN");
  });

  it("protege contra totalBrl igual a zero sem produzir NaN", () => {
    const html = renderDonut({
      paidBrl: 250,
      remainingBrl: 0,
      totalBrl: 0,
    });

    expect(html).toContain('aria-label="0,0% pago"');
    expect(html).toContain(">0,0%</strong>");
    expect(html).not.toContain("NaN");
  });
});

describe("ClosingEmptyIllustration", () => {
  it("renderiza um SVG decorativo com aria-hidden", () => {
    const html = renderToStaticMarkup(<ClosingEmptyIllustration />);

    expect(html).toContain("<svg");
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('viewBox="0 0 256 142"');
  });
});
