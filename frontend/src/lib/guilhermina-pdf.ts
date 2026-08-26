import { jsPDF } from "jspdf";

export interface ProductInsightMetric {
  investimento?: string | number;
  total_pedidos?: string | number;
  ads_pedidos?: string | number;
  carrinho?: string | number;
  taxa_conversao_carrinho?: string | number;
  acos?: string | number;
  tacos?: string | number;
  ctr?: string | number;
  margem?: string | number;
}

export interface ProductInsight {
  produto: string;
  status?: "Critico" | "Atencao" | "Positivo" | "Neutro" | string;
  leitura?: string;
  comparacao_dia_anterior?: string;
  acao_sugerida?: string;
  acao_marketing?: string;
  metricas?: ProductInsightMetric;
}

export interface GuilherminaReportData {
  status_conta?: "Critico" | "Atencao" | "Positivo" | "Neutro" | string;
  status?: "Critico" | "Atencao" | "Positivo" | "Neutro" | string;
  analise_global?: string;
  analise_individual?: ProductInsight[];
}

function formatDisplayDate(dateStr?: string): string {
  if (!dateStr) {
    const today = new Date();
    return `${String(today.getDate()).padStart(2, "0")}/${String(today.getMonth() + 1).padStart(2, "0")}/${today.getFullYear()}`;
  }
  if (dateStr.includes("-")) {
    const [y, m, d] = dateStr.split("-");
    if (y && m && d) return `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
  }
  return dateStr;
}

function formatBRL(val: number | string | undefined | null): string {
  if (val == null) return "R$ 0,00";
  if (typeof val === "string" && val.startsWith("R$")) return val;
  const num = typeof val === "number" ? val : parseFloat(String(val).replace(/[^\d.,\-]/g, "").replace(",", ".")) || 0;
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(num);
}

/**
 * Generates a 100% native vector PDF with selectable/searchable text, crisp typography,
 * professional tables, auto-pagination, and elegant branding.
 */
export async function exportGuilherminaNativePdf(
  report: GuilherminaReportData,
  dateStr?: string,
  fileName?: string
): Promise<void> {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = 210;
  const marginX = 15;
  const contentWidth = pageWidth - marginX * 2; // 180mm
  const maxY = 278; // maximum y before triggering new page
  let currentY = 16;

  const checkNewPage = (neededHeight: number): boolean => {
    if (currentY + neededHeight > maxY) {
      doc.addPage();
      currentY = 18;
      return true;
    }
    return false;
  };

  const displayDate = formatDisplayDate(dateStr);
  const rawStatus = report.status_conta || report.status || "Neutro";

  // Status Color Palette
  const statusPalette: Record<
    string,
    { text: [number, number, number]; fill: [number, number, number]; border: [number, number, number]; label: string }
  > = {
    Critico: { text: [190, 18, 60], fill: [255, 241, 242], border: [254, 205, 211], label: "Crítico" },
    Atencao: { text: [180, 83, 9], fill: [254, 243, 199], border: [253, 230, 138], label: "Atenção" },
    Positivo: { text: [4, 120, 87], fill: [236, 253, 245], border: [167, 243, 208], label: "Positivo" },
    Neutro: { text: [51, 65, 85], fill: [241, 245, 249], border: [226, 232, 240], label: "Neutro" },
  };

  const currentStatus = statusPalette[rawStatus] ?? statusPalette.Neutro;

  // ═════════════════════════════════════════════════════════
  // 1. HEADER (First Page)
  // ═════════════════════════════════════════════════════════
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42); // #0F172A
  doc.text("GUILHERMINA • IA DE MARKETING & ADS", marginX, currentY);

  // Date on top right
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139); // #64748B
  doc.text(`DATA: ${displayDate}`, marginX + contentWidth, currentY, { align: "right" });

  currentY += 4.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text("Relatório Analítico & Diagnóstico Estratégico de Performance", marginX, currentY);

  currentY += 3.5;
  doc.setDrawColor(226, 232, 240); // #E2E8F0
  doc.setLineWidth(0.4);
  doc.line(marginX, currentY, marginX + contentWidth, currentY);
  currentY += 6;

  // ═════════════════════════════════════════════════════════
  // 2. RESUMO EXECUTIVO DA CONTA
  // ═════════════════════════════════════════════════════════
  const analiseGlobal = report.analise_global || "Análise consolidada não informada.";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const globalLines: string[] = doc.splitTextToSize(analiseGlobal, contentWidth - 12);

  const cardPadding = 4.5;
  const badgeHeight = 5.5;
  const textHeight = globalLines.length * 4;
  const summaryCardHeight = badgeHeight + 3.5 + textHeight + cardPadding * 2;

  // Draw Summary Card
  doc.setFillColor(248, 250, 252); // #F8FAFC
  doc.setDrawColor(226, 232, 240); // #E2E8F0
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, currentY, contentWidth, summaryCardHeight, 2, 2, "FD");

  // Status Badge inside Card
  const badgeWidth = 44;
  doc.setFillColor(...currentStatus.fill);
  doc.setDrawColor(...currentStatus.border);
  doc.setLineWidth(0.2);
  doc.roundedRect(marginX + cardPadding, currentY + cardPadding, badgeWidth, badgeHeight, 1.2, 1.2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...currentStatus.text);
  doc.text(`STATUS: ${currentStatus.label.toUpperCase()}`, marginX + cardPadding + badgeWidth / 2, currentY + cardPadding + 3.8, {
    align: "center",
  });

  // Global analysis text
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85); // #334155
  let textY = currentY + cardPadding + badgeHeight + 4;
  globalLines.forEach((line) => {
    doc.text(line, marginX + cardPadding, textY);
    textY += 4;
  });

  currentY += summaryCardHeight + 7;

  // ═════════════════════════════════════════════════════════
  // 3. ANÁLISE POR PRODUTO & SKUs
  // ═════════════════════════════════════════════════════════
  const items = report.analise_individual || [];

  if (items.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text("ANÁLISE INDIVIDUAL POR PRODUTO", marginX, currentY);

    currentY += 2.5;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, currentY, marginX + contentWidth, currentY);
    currentY += 5;

    items.forEach((item, index) => {
      // 1. Calculate metric entries
      const m = item.metricas;
      const metricEntries: { label: string; value: string }[] = [];
      if (m) {
        if (m.investimento != null) metricEntries.push({ label: "INVESTIMENTO", value: formatBRL(m.investimento) });
        if (m.total_pedidos != null) metricEntries.push({ label: "PEDIDOS", value: `${m.total_pedidos} un` });
        if (m.acos != null) metricEntries.push({ label: "ACOS", value: `${m.acos}%` });
        if (m.tacos != null) metricEntries.push({ label: "TACOS", value: `${m.tacos}%` });
        if (m.margem != null) metricEntries.push({ label: "MARGEM", value: `${m.margem}%` });
        if (m.ctr != null) metricEntries.push({ label: "CTR", value: `${m.ctr}%` });
      }

      // 2. Pre-calculate line heights
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      const leituraLines: string[] = item.leitura ? doc.splitTextToSize(item.leitura, contentWidth - 4) : [];
      const acaoLines: string[] = item.acao_sugerida ? doc.splitTextToSize(item.acao_sugerida, contentWidth - 4) : [];
      const mktLines: string[] = item.acao_marketing ? doc.splitTextToSize(item.acao_marketing, contentWidth - 4) : [];

      let productBlockHeight = 5; // Title
      if (metricEntries.length > 0) productBlockHeight += 12; // Metrics Grid
      if (leituraLines.length > 0) productBlockHeight += leituraLines.length * 3.8 + 2;
      if (acaoLines.length > 0) productBlockHeight += acaoLines.length * 3.8 + 5;
      if (mktLines.length > 0) productBlockHeight += mktLines.length * 3.8 + 5;
      productBlockHeight += 6; // Bottom margin/divider

      // Check if product fits in current page
      checkNewPage(productBlockHeight);

      // Product Title with Accent Bar
      doc.setFillColor(15, 23, 42); // #0F172A
      doc.rect(marginX, currentY - 3.2, 1.8, 4.2, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(item.produto, marginX + 3.5, currentY);
      currentY += 4;

      // Metrics Grid (up to 4 columns per row)
      if (metricEntries.length > 0) {
        const cols = Math.min(metricEntries.length, 4);
        const colGap = 2;
        const boxWidth = (contentWidth - colGap * (cols - 1)) / cols;
        const boxHeight = 9.5;

        metricEntries.slice(0, cols).forEach((metric, mIdx) => {
          const boxX = marginX + mIdx * (boxWidth + colGap);
          doc.setFillColor(248, 250, 252);
          doc.setDrawColor(241, 245, 249);
          doc.setLineWidth(0.2);
          doc.roundedRect(boxX, currentY, boxWidth, boxHeight, 1, 1, "FD");

          doc.setFont("helvetica", "bold");
          doc.setFontSize(6.5);
          doc.setTextColor(100, 116, 139);
          doc.text(metric.label, boxX + 2.5, currentY + 3.2);

          doc.setFont("helvetica", "bold");
          doc.setFontSize(8.5);
          doc.setTextColor(15, 23, 42);
          doc.text(metric.value, boxX + 2.5, currentY + 7.5);
        });

        currentY += boxHeight + 3.5;
      }

      // Leitura / Diagnóstico
      if (leituraLines.length > 0) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(51, 65, 85);
        leituraLines.forEach((line) => {
          doc.text(line, marginX, currentY);
          currentY += 3.8;
        });
        currentY += 1.5;
      }

      // Ação Recomendada
      if (acaoLines.length > 0) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
        doc.text("Ação Recomendada:", marginX, currentY);
        currentY += 3.5;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        acaoLines.forEach((line) => {
          doc.text(line, marginX, currentY);
          currentY += 3.8;
        });
        currentY += 1.5;
      }

      // Estratégia de Marketing
      if (mktLines.length > 0) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
        doc.text("Estratégia de Marketing:", marginX, currentY);
        currentY += 3.5;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        mktLines.forEach((line) => {
          doc.text(line, marginX, currentY);
          currentY += 3.8;
        });
        currentY += 1.5;
      }

      // Separator between products
      if (index < items.length - 1) {
        currentY += 2;
        doc.setDrawColor(241, 245, 249);
        doc.setLineWidth(0.2);
        doc.line(marginX, currentY, marginX + contentWidth, currentY);
        currentY += 5;
      }
    });
  }

  // ═════════════════════════════════════════════════════════
  // 4. FOOTER & PAGINATION (All Pages)
  // ═════════════════════════════════════════════════════════
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    // Footer divider
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, 286, marginX + contentWidth, 286);

    // Footer texts
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184); // #94A3B8
    doc.text("Pareto 2.0 • Gerado automaticamente por Guilhermina AI", marginX, 290.5);
    doc.text(`Página ${i} de ${totalPages}`, marginX + contentWidth, 290.5, { align: "right" });
  }

  const finalFileName = fileName || `Guilhermina_Analise_${dateStr || "report"}.pdf`;
  doc.save(finalFileName);
}
