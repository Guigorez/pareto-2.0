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
  sku?: string;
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

function parseNum(val: number | string | undefined | null): number {
  if (typeof val === "number") return val;
  if (!val) return 0;
  return parseFloat(String(val).replace(/[^\d.,\-]/g, "").replace(",", ".")) || 0;
}

function normalizeStatus(status?: string): "Critico" | "Atencao" | "Positivo" | "Neutro" {
  if (!status) return "Neutro";
  const s = status.trim().toLowerCase();
  if (s.includes("crit") || s.includes("crít")) return "Critico";
  if (s.includes("aten") || s.includes("warn")) return "Atencao";
  if (s.includes("pos") || s.includes("bom")) return "Positivo";
  return "Neutro";
}

function detectActionBadge(acaoStr?: string): { label: string; type: "danger" | "warning" | "success" | "primary" | "neutral" } | null {
  if (!acaoStr) return null;
  const lower = acaoStr.toLowerCase();
  if (lower.includes("pausar") || lower.includes("pausa")) return { label: "PAUSAR", type: "danger" };
  if (lower.includes("reduzir") || lower.includes("diminuir")) return { label: "REDUZIR", type: "warning" };
  if (lower.includes("escalar")) return { label: "ESCALAR", type: "success" };
  if (lower.includes("aumentar") || lower.includes("incrementar") || lower.includes("subir")) return { label: "AUMENTAR", type: "primary" };
  if (lower.includes("manter") || lower.includes("observar") || lower.includes("segurar") || lower.includes("preservar")) return { label: "MANTER", type: "neutral" };
  return { label: "OTIMIZAR", type: "primary" };
}

/**
 * Generates a high-end, publication-quality executive PDF report for Ads Performance Audit.
 * Features executive hero branding, KPI scorecard, diagnostic callouts, complete metrics grid,
 * and individual product technical dossiers with strict pagination.
 */
export async function exportGuilherminaNativePdf(
  report: GuilherminaReportData,
  dateStr?: string,
  fileName?: string
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = 210;
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2; // 182mm
  const maxY = 276;
  let currentY = 14;

  const displayDate = formatDisplayDate(dateStr);
  const rawStatus = normalizeStatus(report.status_conta || report.status);

  // Corporate Color Palette
  const colors = {
    navyDark: [15, 23, 42] as [number, number, number],       // #0F172A
    navySlate: [30, 41, 59] as [number, number, number],      // #1E293B
    navyLight: [51, 65, 85] as [number, number, number],      // #334155
    textMuted: [100, 116, 139] as [number, number, number],   // #64748B
    textLight: [148, 163, 184] as [number, number, number],   // #94A3B8
    borderLight: [226, 232, 240] as [number, number, number], // #E2E8F0
    borderMedium: [203, 213, 225] as [number, number, number],// #CBD5E1
    bgSurface: [248, 250, 252] as [number, number, number],   // #F8FAFC
    bgMuted: [241, 245, 249] as [number, number, number],     // #F1F5F9
    brandIndigo: [79, 70, 229] as [number, number, number],   // #4F46E5
    brandBlue: [37, 99, 235] as [number, number, number],     // #2563EB
    white: [255, 255, 255] as [number, number, number],
  };

  const statusThemes: Record<
    "Critico" | "Atencao" | "Positivo" | "Neutro",
    {
      text: [number, number, number];
      fill: [number, number, number];
      border: [number, number, number];
      bar: [number, number, number];
      label: string;
    }
  > = {
    Critico: {
      text: [190, 18, 60],
      fill: [255, 241, 242],
      border: [254, 205, 211],
      bar: [225, 29, 72],
      label: "CRÍTICO",
    },
    Atencao: {
      text: [180, 83, 9],
      fill: [254, 243, 199],
      border: [253, 230, 138],
      bar: [217, 119, 6],
      label: "ATENÇÃO",
    },
    Positivo: {
      text: [4, 120, 87],
      fill: [236, 253, 245],
      border: [167, 243, 208],
      bar: [5, 150, 105],
      label: "POSITIVO",
    },
    Neutro: {
      text: [51, 65, 85],
      fill: [241, 245, 249],
      border: [203, 213, 225],
      bar: [100, 116, 139],
      label: "NEUTRO",
    },
  };

  const actionPillThemes: Record<
    string,
    { text: [number, number, number]; fill: [number, number, number]; border: [number, number, number] }
  > = {
    danger: { text: [190, 18, 60], fill: [255, 241, 242], border: [254, 205, 211] },
    warning: { text: [180, 83, 9], fill: [254, 243, 199], border: [253, 230, 138] },
    success: { text: [4, 120, 87], fill: [236, 253, 245], border: [167, 243, 208] },
    primary: { text: [67, 56, 202], fill: [238, 242, 255], border: [199, 210, 254] },
    neutral: { text: [51, 65, 85], fill: [241, 245, 249], border: [203, 213, 225] },
  };

  const currentStatusTheme = statusThemes[rawStatus] || statusThemes.Neutro;
  const items = report.analise_individual || [];

  // Aggregates
  let totalSpend = 0;
  let totalOrders = 0;
  let totalAdsOrders = 0;
  let weightedAcosSum = 0;
  let itemsWithSpend = 0;
  let critCount = 0;
  let posCount = 0;
  let atencaoCount = 0;

  items.forEach((it) => {
    const st = normalizeStatus(it.status);
    if (st === "Critico") critCount++;
    else if (st === "Positivo") posCount++;
    else if (st === "Atencao") atencaoCount++;

    const m = it.metricas;
    if (m) {
      const sp = parseNum(m.investimento);
      const ord = parseNum(m.total_pedidos);
      const aOrd = parseNum(m.ads_pedidos);
      const acos = parseNum(m.acos);
      totalSpend += sp;
      totalOrders += ord;
      totalAdsOrders += aOrd;
      if (sp > 0) {
        weightedAcosSum += acos * sp;
        itemsWithSpend += sp;
      }
    }
  });

  const avgAcos = itemsWithSpend > 0 ? (weightedAcosSum / itemsWithSpend).toFixed(1) : "0.0";
  const avgAcosNum = parseNum(avgAcos);

  const drawRunningHeader = () => {
    doc.setFillColor(...colors.navyDark);
    doc.rect(marginX, 9, contentWidth, 0.6, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...colors.navyDark);
    doc.text("PARETO 2.0 • RELATÓRIO EXECUTIVO DE TRÁFEGO & ADS", marginX, 13);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...colors.textMuted);
    doc.text(`REFERÊNCIA: ${displayDate}   |   GUILHERMINA AI INTELLIGENCE`, marginX + contentWidth, 13, { align: "right" });

    doc.setDrawColor(...colors.borderLight);
    doc.setLineWidth(0.2);
    doc.line(marginX, 15.5, marginX + contentWidth, 15.5);
  };

  const checkPageBreak = (neededHeight: number): boolean => {
    if (currentY + neededHeight > maxY) {
      doc.addPage();
      drawRunningHeader();
      currentY = 21;
      return true;
    }
    return false;
  };

  // ═════════════════════════════════════════════════════════════
  // 1. PAGE 1: EXECUTIVE HERO HEADER
  // ═════════════════════════════════════════════════════════════
  const bannerHeight = 22;
  doc.setFillColor(...colors.navyDark);
  doc.roundedRect(marginX, currentY, contentWidth, bannerHeight, 2, 2, "F");

  // Accent gradient line inside banner (bottom border)
  doc.setFillColor(...colors.brandIndigo);
  doc.rect(marginX, currentY + bannerHeight - 1.2, contentWidth, 1.2, "F");

  // Pareto Logo & Brand
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text("PARETO 2.0", marginX + 6, currentY + 7.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(147, 197, 253); // #93C5FD
  doc.text("AUDITORIA DE ADS & INTELIGÊNCIA ARTIFICIAL", marginX + 43, currentY + 7.5);

  // Subtitle
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225); // #CBD5E1
  doc.text("Relatório Executivo Diário • Guilhermina Megatron", marginX + 6, currentY + 13.5);

  // Date Tag Box (Right)
  const dateBoxW = 48;
  const dateBoxH = 11;
  const dateBoxX = marginX + contentWidth - dateBoxW - 6;
  const dateBoxY = currentY + 5;

  doc.setFillColor(...colors.navySlate);
  doc.roundedRect(dateBoxX, dateBoxY, dateBoxW, dateBoxH, 1.5, 1.5, "F");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  doc.text("DATA DE REFERÊNCIA", dateBoxX + 4, dateBoxY + 4);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text(displayDate, dateBoxX + 4, dateBoxY + 8.5);

  currentY += bannerHeight + 5;

  // ═════════════════════════════════════════════════════════════
  // 2. EXECUTIVE KPI DASHBOARD (4 CARDS)
  // ═════════════════════════════════════════════════════════════
  const kpiCols = 4;
  const kpiGap = 2.5;
  const kpiW = (contentWidth - kpiGap * (kpiCols - 1)) / kpiCols;
  const kpiH = 17;

  // Semantic ACOS styling
  let acosColor = colors.navyDark;
  let acosBorder = colors.borderLight;
  let acosFill = colors.bgSurface;
  let acosBar = colors.navySlate;
  if (avgAcosNum > 10) {
    acosColor = statusThemes.Critico.text;
    acosBorder = statusThemes.Critico.border;
    acosFill = statusThemes.Critico.fill;
    acosBar = statusThemes.Critico.bar;
  } else if (avgAcosNum > 5) {
    acosColor = statusThemes.Atencao.text;
    acosBorder = statusThemes.Atencao.border;
    acosFill = statusThemes.Atencao.fill;
    acosBar = statusThemes.Atencao.bar;
  } else if (itemsWithSpend > 0) {
    acosColor = statusThemes.Positivo.text;
    acosBorder = statusThemes.Positivo.border;
    acosFill = statusThemes.Positivo.fill;
    acosBar = statusThemes.Positivo.bar;
  }

  const kpis = [
    {
      label: "SAÚDE DA CONTA",
      val: currentStatusTheme.label,
      valColor: currentStatusTheme.text,
      sub: atencaoCount > 0 ? `${critCount} crít • ${atencaoCount} aten • ${posCount} pos` : `${critCount} críticos • ${posCount} positivos`,
      bgColor: currentStatusTheme.fill,
      borderColor: currentStatusTheme.border,
      barColor: currentStatusTheme.bar,
    },
    {
      label: "INVESTIMENTO ADS",
      val: formatBRL(totalSpend),
      valColor: colors.navyDark,
      sub: `${items.length} SKUs monitorados`,
      bgColor: colors.bgSurface,
      borderColor: colors.borderLight,
      barColor: colors.brandIndigo,
    },
    {
      label: "TOTAL DE PEDIDOS",
      val: `${totalOrders} un`,
      valColor: colors.navyDark,
      sub: `${totalAdsOrders > 0 ? `${totalAdsOrders} via Ads` : "Volume consolidado"}`,
      bgColor: colors.bgSurface,
      borderColor: colors.borderLight,
      barColor: colors.brandBlue,
    },
    {
      label: "ACOS CONSOLIDADO",
      val: `${avgAcos}%`,
      valColor: acosColor,
      sub: "Meta operacional: máx 5,0%",
      bgColor: acosFill,
      borderColor: acosBorder,
      barColor: acosBar,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const kX = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(...kpi.bgColor);
    doc.setDrawColor(...kpi.borderColor);
    doc.setLineWidth(0.3);
    doc.roundedRect(kX, currentY, kpiW, kpiH, 1.5, 1.5, "FD");

    doc.setFillColor(...kpi.barColor);
    doc.rect(kX, currentY, kpiW, 1, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.2);
    doc.setTextColor(...colors.textMuted);
    doc.text(kpi.label, kX + 3.5, currentY + 4.8);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...kpi.valColor);
    doc.text(kpi.val, kX + 3.5, currentY + 10);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.2);
    doc.setTextColor(...colors.textMuted);
    doc.text(kpi.sub, kX + 3.5, currentY + 14.5);
  });

  currentY += kpiH + 5;

  // ═════════════════════════════════════════════════════════════
  // 3. EXECUTIVE GLOBAL DIAGNOSTIC CALLOUT
  // ═════════════════════════════════════════════════════════════
  const analiseGlobal = report.analise_global || "Análise consolidada da conta não informada.";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  const globalLines: string[] = doc.splitTextToSize(analiseGlobal, contentWidth - 14);

  const diagPad = 4;
  const diagTextH = globalLines.length * 3.8;
  const diagCardH = 7.5 + diagTextH + diagPad * 2;

  doc.setFillColor(...colors.bgSurface);
  doc.setDrawColor(...colors.borderLight);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, currentY, contentWidth, diagCardH, 1.8, 1.8, "FD");

  doc.setFillColor(...currentStatusTheme.bar);
  doc.roundedRect(marginX, currentY, 2.5, diagCardH, 1, 1, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...colors.navyDark);
  doc.text("DIAGNÓSTICO ESTRATÉGICO CONSOLIDADO (SÍNTESE EXECUTIVA)", marginX + 6, currentY + 5.5);

  const stBadgeW = 28;
  const stBadgeH = 4.2;
  const stBadgeX = marginX + contentWidth - stBadgeW - 4;
  const stBadgeY = currentY + 2.8;

  doc.setFillColor(...currentStatusTheme.fill);
  doc.setDrawColor(...currentStatusTheme.border);
  doc.setLineWidth(0.2);
  doc.roundedRect(stBadgeX, stBadgeY, stBadgeW, stBadgeH, 1, 1, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(...currentStatusTheme.text);
  doc.text(`STATUS: ${currentStatusTheme.label}`, stBadgeX + stBadgeW / 2, stBadgeY + 3, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...colors.navyLight);
  let gY = currentY + 9.5;
  globalLines.forEach((line) => {
    doc.text(line, marginX + 6, gY);
    gY += 3.8;
  });

  currentY += diagCardH + 5.5;

  // ═════════════════════════════════════════════════════════════
  // 4. EXECUTIVE SCORECARD TABLE (RESUMO GERAL DOS SKUs)
  // ═════════════════════════════════════════════════════════════
  if (items.length > 0) {
    const tableHeaderH = 6;
    const tableRowH = 6.2;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...colors.navyDark);
    doc.text("SCORECARD DE PERFORMANCE DOS SKUs", marginX, currentY + 3);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...colors.textMuted);
    doc.text("Visão panorâmica comparativa de métricas e diretrizes táticas", marginX + 76, currentY + 3);

    currentY += 5.5;

    // Columns: Total width 182mm
    const tCols = [
      { id: "produto", label: "PRODUTO / CANAL", w: 62, align: "left" as const },
      { id: "status", label: "STATUS", w: 20, align: "center" as const },
      { id: "gasto", label: "INVESTIMENTO", w: 23, align: "right" as const },
      { id: "pedidos", label: "PEDIDOS", w: 15, align: "center" as const },
      { id: "acos", label: "ACOS", w: 16, align: "right" as const },
      { id: "tacos", label: "TACOS", w: 16, align: "right" as const },
      { id: "acao", label: "DIRETRIZ", w: 30, align: "center" as const },
    ];

    doc.setFillColor(...colors.navyDark);
    doc.roundedRect(marginX, currentY, contentWidth, tableHeaderH, 1, 1, "F");

    let hX = marginX;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(255, 255, 255);
    tCols.forEach((col) => {
      const textX = col.align === "right" ? hX + col.w - 2.5 : col.align === "center" ? hX + col.w / 2 : hX + 2.5;
      doc.text(col.label, textX, currentY + 4.2, { align: col.align });
      hX += col.w;
    });

    currentY += tableHeaderH;

    // Rows
    items.forEach((item, rIdx) => {
      checkPageBreak(tableRowH + 2);

      const isEven = rIdx % 2 === 0;
      doc.setFillColor(...(isEven ? colors.white : colors.bgSurface));
      doc.setDrawColor(...colors.borderLight);
      doc.setLineWidth(0.15);
      doc.rect(marginX, currentY, contentWidth, tableRowH, "FD");

      const itemStatusTheme = statusThemes[normalizeStatus(item.status)] || statusThemes.Neutro;
      const m = item.metricas || {};

      let rX = marginX;

      // 1. Produto Name
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.8);
      doc.setTextColor(...colors.navyDark);
      let prodName = item.produto || "Produto";
      if (prodName.length > 38) prodName = prodName.slice(0, 36) + "...";
      doc.text(prodName, rX + 2.5, currentY + 4.2);
      rX += tCols[0].w;

      // 2. Status Badge
      const sBadgeW = 16;
      const sBadgeH = 4.2;
      const sBadgeX = rX + (tCols[1].w - sBadgeW) / 2;
      const sBadgeY = currentY + 1;
      doc.setFillColor(...itemStatusTheme.fill);
      doc.setDrawColor(...itemStatusTheme.border);
      doc.setLineWidth(0.15);
      doc.roundedRect(sBadgeX, sBadgeY, sBadgeW, sBadgeH, 0.8, 0.8, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(5.8);
      doc.setTextColor(...itemStatusTheme.text);
      doc.text(itemStatusTheme.label, sBadgeX + sBadgeW / 2, sBadgeY + 3, { align: "center" });
      rX += tCols[1].w;

      // 3. Gasto
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(...colors.navyDark);
      doc.text(formatBRL(m.investimento), rX + tCols[2].w - 2.5, currentY + 4.2, { align: "right" });
      rX += tCols[2].w;

      // 4. Pedidos
      doc.text(`${m.total_pedidos ?? "-"} un`, rX + tCols[3].w / 2, currentY + 4.2, { align: "center" });
      rX += tCols[3].w;

      // 5. ACOS
      const acosVal = m.acos != null ? `${m.acos}%` : "-";
      const acosNum = parseNum(m.acos);
      if (acosNum > 10) {
        doc.setTextColor(...statusThemes.Critico.text);
        doc.setFont("helvetica", "bold");
      } else if (acosNum > 5) {
        doc.setTextColor(...statusThemes.Atencao.text);
        doc.setFont("helvetica", "bold");
      } else {
        doc.setTextColor(...colors.navyDark);
        doc.setFont("helvetica", "normal");
      }
      doc.text(acosVal, rX + tCols[4].w - 2.5, currentY + 4.2, { align: "right" });
      rX += tCols[4].w;

      // 6. TACOS
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...colors.navyDark);
      const tacosVal = m.tacos != null ? `${m.tacos}%` : "-";
      const tacosNum = parseNum(m.tacos);
      if (tacosNum > 3) {
        doc.setTextColor(...statusThemes.Critico.text);
        doc.setFont("helvetica", "bold");
      }
      doc.text(tacosVal, rX + tCols[5].w - 2.5, currentY + 4.2, { align: "right" });
      rX += tCols[5].w;

      // 7. Diretriz Tag
      const act = detectActionBadge(item.acao_sugerida);
      if (act) {
        const pTheme = actionPillThemes[act.type] || actionPillThemes.neutral;
        const pW = 24;
        const pH = 4.2;
        const pX = rX + (tCols[6].w - pW) / 2;
        const pY = currentY + 1;

        doc.setFillColor(...pTheme.fill);
        doc.setDrawColor(...pTheme.border);
        doc.setLineWidth(0.15);
        doc.roundedRect(pX, pY, pW, pH, 0.8, 0.8, "FD");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.8);
        doc.setTextColor(...pTheme.text);
        doc.text(act.label, pX + pW / 2, pY + 3, { align: "center" });
      }

      currentY += tableRowH;
    });

    currentY += 8;
  }

  // ═════════════════════════════════════════════════════════════
  // 5. DETAILED PRODUCT DIAGNOSTIC CARDS (PAGE 2+)
  // ═════════════════════════════════════════════════════════════
  if (items.length >= 3 && currentY > 150) {
    doc.addPage();
    drawRunningHeader();
    currentY = 21;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...colors.navyDark);
  doc.text("FICHAS TÉCNICAS & DIAGNÓSTICO DETALHADO POR SKU", marginX, currentY + 2);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...colors.textMuted);
  doc.text("Auditoria técnica aprofundada, elasticidade, gargalos de conversão e comandos táticos", marginX, currentY + 6.5);

  doc.setDrawColor(...colors.borderLight);
  doc.setLineWidth(0.3);
  doc.line(marginX, currentY + 8.5, marginX + contentWidth, currentY + 8.5);
  currentY += 12;

  items.forEach((item) => {
    const itemTheme = statusThemes[normalizeStatus(item.status)] || statusThemes.Neutro;
    const m = item.metricas || {};

    // 6 Full Metrics
    const metricsGrid = [
      { label: "INVESTIMENTO", val: formatBRL(m.investimento) },
      { label: "PEDIDOS (ADS / TOT)", val: `${m.ads_pedidos ?? m.total_pedidos ?? "0"} / ${m.total_pedidos ?? "0"} un` },
      { label: "ACOS DO DIA", val: m.acos != null ? `${m.acos}%` : "-", highlight: parseNum(m.acos) > 10, warn: parseNum(m.acos) > 5 },
      { label: "TACOS DO DIA", val: m.tacos != null ? `${m.tacos}%` : "-", highlight: parseNum(m.tacos) > 3 },
      { label: "MARGEM REAL", val: m.margem != null ? `${m.margem}%` : "-", highlight: parseNum(m.margem) < 13 },
      { label: "CONV. CARRINHO", val: m.taxa_conversao_carrinho ? `${m.taxa_conversao_carrinho}` : (m.ctr != null ? `CTR: ${m.ctr}%` : "-"), highlight: parseNum(m.taxa_conversao_carrinho) < 50 && !!m.taxa_conversao_carrinho },
    ];

    // Pre-calculate texts
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    const leituraLines: string[] = item.leitura ? doc.splitTextToSize(item.leitura, contentWidth - 14) : [];
    const compLines: string[] = item.comparacao_dia_anterior ? doc.splitTextToSize(item.comparacao_dia_anterior, contentWidth - 26) : [];
    const acaoLines: string[] = item.acao_sugerida ? doc.splitTextToSize(item.acao_sugerida, contentWidth - 16) : [];
    const mktLines: string[] = item.acao_marketing ? doc.splitTextToSize(item.acao_marketing, contentWidth - 16) : [];

    // Calculate Exact Height of this Product Card
    let cardH = 8.5; // Header
    cardH += 11.5;   // 6 Metrics grid
    if (leituraLines.length > 0) cardH += 4 + leituraLines.length * 3.6 + 1.5;
    if (compLines.length > 0) cardH += 3 + compLines.length * 3.4 + 2;
    if (acaoLines.length > 0) cardH += 4 + acaoLines.length * 3.6 + 2;
    if (mktLines.length > 0) cardH += 4 + mktLines.length * 3.6 + 2;
    cardH += 3; // bottom padding

    // Page Break Check - prevents broken cards
    checkPageBreak(cardH + 4);

    const cardY = currentY;

    // Card Container (Background & Border)
    doc.setFillColor(...colors.white);
    doc.setDrawColor(...colors.borderMedium);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, cardY, contentWidth, cardH, 2, 2, "FD");

    // Left Colored Status Bar
    doc.setFillColor(...itemTheme.bar);
    doc.roundedRect(marginX, cardY, 2.2, cardH, 1, 1, "F");

    // Card Header Bar
    doc.setFillColor(...colors.bgMuted);
    doc.roundedRect(marginX + 2.2, cardY, contentWidth - 2.2, 8.5, 0, 0, "F");
    doc.setDrawColor(...colors.borderLight);
    doc.setLineWidth(0.2);
    doc.line(marginX + 2.2, cardY + 8.5, marginX + contentWidth, cardY + 8.5);

    // Product Title
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...colors.navyDark);
    let titleStr = item.produto;
    if (titleStr.length > 50) titleStr = titleStr.slice(0, 48) + "...";
    doc.text(titleStr, marginX + 6, cardY + 5.5);

    // Right Badges: Status Badge + Action Pill
    let rightCursorX = marginX + contentWidth - 4;

    // 1. Status Badge
    const badgeW = 20;
    const badgeH = 5;
    const badgeX = rightCursorX - badgeW;
    const badgeY = cardY + 1.75;

    doc.setFillColor(...itemTheme.fill);
    doc.setDrawColor(...itemTheme.border);
    doc.setLineWidth(0.2);
    doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 1, 1, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(...itemTheme.text);
    doc.text(itemTheme.label, badgeX + badgeW / 2, badgeY + 3.5, { align: "center" });

    rightCursorX -= (badgeW + 2.5);

    // 2. Action Pill next to status badge
    const actBadge = detectActionBadge(item.acao_sugerida);
    if (actBadge) {
      const pTheme = actionPillThemes[actBadge.type] || actionPillThemes.neutral;
      const aPillW = 22;
      const aPillH = 5;
      const aPillX = rightCursorX - aPillW;
      const aPillY = cardY + 1.75;

      doc.setFillColor(...pTheme.fill);
      doc.setDrawColor(...pTheme.border);
      doc.setLineWidth(0.2);
      doc.roundedRect(aPillX, aPillY, aPillW, aPillH, 1, 1, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.2);
      doc.setTextColor(...pTheme.text);
      doc.text(actBadge.label, aPillX + aPillW / 2, aPillY + 3.5, { align: "center" });
    }

    // Inner Current Y
    let innerY = cardY + 10.5;

    // Metrics Strip (6 Columns)
    const mCols = 6;
    const mGap = 1.8;
    const mW = (contentWidth - 10 - mGap * (mCols - 1)) / mCols;
    const mH = 9.5;

    metricsGrid.forEach((mg, mgIdx) => {
      const mX = marginX + 5 + mgIdx * (mW + mGap);
      doc.setFillColor(...colors.bgSurface);
      doc.setDrawColor(...colors.borderLight);
      doc.setLineWidth(0.15);
      doc.roundedRect(mX, innerY, mW, mH, 1, 1, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(5.5);
      doc.setTextColor(...colors.textMuted);
      doc.text(mg.label, mX + 2, innerY + 3.2);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      if (mg.highlight) {
        doc.setTextColor(...statusThemes.Critico.text);
      } else if (mg.warn) {
        doc.setTextColor(...statusThemes.Atencao.text);
      } else {
        doc.setTextColor(...colors.navyDark);
      }
      doc.text(mg.val, mX + 2, innerY + 7.5);
    });

    innerY += mH + 3.5;

    // 1. Leitura do Diagnóstico
    if (leituraLines.length > 0) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.2);
      doc.setTextColor(...colors.navyDark);
      doc.text("Diagnóstico Técnico & Leitura de Mercado:", marginX + 5, innerY);
      innerY += 3.5;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.8);
      doc.setTextColor(...colors.navyLight);
      leituraLines.forEach((line) => {
        doc.text(line, marginX + 5, innerY);
        innerY += 3.6;
      });
      innerY += 1.5;
    }

    // 2. Comparação com Dia Anterior
    if (compLines.length > 0) {
      const compBoxH = compLines.length * 3.4 + 3;
      doc.setFillColor(...colors.bgSurface);
      doc.setDrawColor(...colors.borderLight);
      doc.setLineWidth(0.15);
      doc.roundedRect(marginX + 5, innerY - 1, contentWidth - 10, compBoxH, 1, 1, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.8);
      doc.setTextColor(...colors.textMuted);
      doc.text("24h Anterior:", marginX + 7.5, innerY + 2.2);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      doc.setTextColor(...colors.navySlate);
      let cY = innerY + 2.2;
      compLines.forEach((line, cIdx) => {
        const lineX = cIdx === 0 ? marginX + 23 : marginX + 7.5;
        doc.text(line, lineX, cY);
        cY += 3.4;
      });

      innerY += compBoxH + 2;
    }

    // 3. Ação Recomendada de Tráfego
    if (acaoLines.length > 0) {
      const acaoBoxH = acaoLines.length * 3.6 + 4.5;
      doc.setFillColor(...itemTheme.fill);
      doc.setDrawColor(...itemTheme.border);
      doc.setLineWidth(0.2);
      doc.roundedRect(marginX + 5, innerY - 0.8, contentWidth - 10, acaoBoxH, 1, 1, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.2);
      doc.setTextColor(...itemTheme.text);
      doc.text("Ação Recomendada de Tráfego (Ads):", marginX + 7.5, innerY + 2.5);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(...colors.navyDark);
      let aY = innerY + 6;
      acaoLines.forEach((line) => {
        doc.text(line, marginX + 7.5, aY);
        aY += 3.6;
      });

      innerY += acaoBoxH + 2;
    }

    // 4. Ação de Marketing / Oferta
    if (mktLines.length > 0) {
      const mktBoxH = mktLines.length * 3.6 + 4.5;
      doc.setFillColor(245, 243, 255); // #F5F3FF
      doc.setDrawColor(221, 214, 254); // #DDD6FE
      doc.setLineWidth(0.2);
      doc.roundedRect(marginX + 5, innerY - 0.8, contentWidth - 10, mktBoxH, 1, 1, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.2);
      doc.setTextColor(...colors.brandIndigo);
      doc.text("Diretriz Estratégica de Marketing & Conversão:", marginX + 7.5, innerY + 2.5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...colors.navySlate);
      let mY = innerY + 6;
      mktLines.forEach((line) => {
        doc.text(line, marginX + 7.5, mY);
        mY += 3.6;
      });

      innerY += mktBoxH + 2;
    }

    currentY = cardY + cardH + 4;
  });

  // ═════════════════════════════════════════════════════════════
  // 6. RUNNING FOOTER ON ALL PAGES
  // ═════════════════════════════════════════════════════════════
  const totalPages = doc.getNumberOfPages();
  const generationTime = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    doc.setDrawColor(...colors.borderLight);
    doc.setLineWidth(0.25);
    doc.line(marginX, 287, marginX + contentWidth, 287);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(...colors.textLight);
    doc.text(
      `Pareto 2.0 • Relatório Confidencial de Gestão e Inteligência de Tráfego   |   Gerado por Guilhermina Megatron às ${generationTime}`,
      marginX,
      291
    );

    doc.setFont("helvetica", "bold");
    doc.text(`Página ${i} de ${totalPages}`, marginX + contentWidth, 291, { align: "right" });
  }

  const finalFileName = fileName || `Guilhermina_Analise_${dateStr || "report"}.pdf`;
  doc.save(finalFileName);
}
