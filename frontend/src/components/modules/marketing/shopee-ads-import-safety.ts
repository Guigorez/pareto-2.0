export interface ShopeeAdsMetricSet {
  spent: number;
  revenue: number;
  impressions: number;
  clicks: number;
  orders: number;
  items_sold?: number;
  add_to_cart?: number;
}

export interface ShopeeAdsBeforeAfterItem {
  product_sku: string;
  shopee_product_id?: string;
  tiktok_product_id?: string;
  ml_product_id?: string;
  ad_name: string;
  action:
    | "update"
    | "identical"
    | "collision_manual"
    | "collision_divergent"
    | "collision_regressive"
    | "collision_ambiguous"
    | string;
  provenance: string;
  before: ShopeeAdsMetricSet | null;
  after: ShopeeAdsMetricSet;
  diff: ShopeeAdsMetricSet | null;
}

export interface ShopeeUploadSummary {
  filename: string;
  format: string;
  report_type: string;
  period_start?: string | null;
  period_end?: string | null;
  date_source?: string | null;
  is_multi_day?: boolean;
  date_valid?: boolean;
  date_error?: string | null;
  can_import?: boolean;
  total_file_rows?: number;
  valid_data_rows?: number;
  matched_rows_count?: number;
  ignored_rows_count?: number;
  ignored_skus?: string[];
  importable_rows_count?: number;
  no_changes?: boolean;
  unmapped_rows_count?: number;
  aggregate_rows_count?: number;
  total_spent?: number;
  total_gmv?: number;
  total_impressions?: number;
  total_clicks?: number;
  total_orders?: number;
  overlap_risk_detected?: boolean;
  overlap_notes?: string[];
  has_manual_collision?: boolean;
  manual_collision_skus?: string[];
  has_divergent_collision?: boolean;
  divergent_collision_skus?: string[];
  has_updates?: boolean;
  updated_rows_count?: number;
  identical_rows_count?: number;
  has_ambiguous_collision?: boolean;
  ambiguous_collision_skus?: string[];
  has_regressive_collision?: boolean;
  regressive_collision_skus?: string[];
  before_after_preview?: ShopeeAdsBeforeAfterItem[];
}

export type ShopeeReconciliationConflictType =
  | "none"
  | "cross_source"
  | "same_source_in_merge"
  | "manual_or_unproven"
  | "distinct_confirmation_required"
  | "invalid_date"
  | string;

export interface ShopeeReconciliationRow {
  product_sku: string;
  before: ShopeeAdsMetricSet;
  after: ShopeeAdsMetricSet;
  incoming: ShopeeAdsMetricSet;
}

export interface ShopeeReconciliation {
  resolution: "update" | "merge" | "replace" | string;
  preview_token: string;
  errors: string[];
  requires_distinct_confirmation: boolean;
  conflict_type?: ShopeeReconciliationConflictType;
  cross_source_skus?: string[];
  same_source_skus?: string[];
  manual_or_unproven_skus?: string[];
  existing_sources?: string[];
  duplicate: boolean;
  skipped_count?: number;
  rows: ShopeeReconciliationRow[];
  sources: string[];
}

export interface ImportCountSummary {
  readRows: number | null;
  insertedRows: number;
  updatedRows: number;
  appliedRows: number;
  skippedRows: number;
  rejectedRows: number;
}

/**
 * Resume o que a importação leu, gravou, ignorou e rejeitou.
 * "Ignoradas" são linhas reconhecidas sem gravação (idênticas ou pausadas);
 * "sem vínculo" são anúncios que não puderam ser associados a um SKU.
 */
export function summarizeImportCounts(
  summary?: ShopeeUploadSummary | null,
  result?:
    | {
        inserted_count?: number;
        updated_count?: number;
        skipped_count?: number;
      }
    | null,
): ImportCountSummary {
  const insertedRows = Math.max(0, Number(result?.inserted_count ?? 0));
  const updatedRows = Math.max(0, Number(result?.updated_count ?? 0));
  const skippedRows = Math.max(0, Number(result?.skipped_count ?? 0));
  const readRows =
    typeof summary?.total_file_rows === "number"
      ? summary.total_file_rows
      : typeof summary?.valid_data_rows === "number"
        ? summary.valid_data_rows
        : null;

  return {
    readRows,
    insertedRows,
    updatedRows,
    appliedRows: insertedRows + updatedRows,
    skippedRows,
    rejectedRows: Math.max(0, Number(summary?.unmapped_rows_count ?? 0)),
  };
}

export interface ImportSafetyEvaluation {
  isSafe: boolean;
  noChanges?: boolean;
  blockingReason?: string;
  warningNotes: string[];
  isCollision: boolean;
  isManualCollision: boolean;
  isDivergentCollision: boolean;
  divergentSkus: string[];
  manualSkus: string[];
  guidance?: string;
  isMultiDay: boolean;
  isDateInvalid: boolean;
  hasUpdates: boolean;
  updatedSkus: string[];
  beforeAfterPreview: ShopeeAdsBeforeAfterItem[];
  conflictType?: ShopeeReconciliationConflictType;
}

/**
 * Formata com segurança o período de exibição evitando saídas como "undefined a undefined"
 */
export function formatPeriodDisplay(
  period_start?: string | null,
  period_end?: string | null,
): string {
  const start = period_start ? String(period_start).trim() : "";
  const end = period_end ? String(period_end).trim() : "";

  if (!start && !end) {
    return "Período não identificado";
  }
  if (start && (!end || start === end)) {
    return start;
  }
  if (!start && end) {
    return end;
  }
  return `${start} a ${end}`;
}

/**
 * Valida a extensão do arquivo rejeitando expressamente formatos legados (.xls)
 */
export function validateImportFileType(
  fileNameOrFile: string | { name: string },
): { valid: boolean; error?: string } {
  const name = typeof fileNameOrFile === "string" ? fileNameOrFile : fileNameOrFile?.name || "";
  const lowerName = name.toLowerCase();

  if (lowerName.endsWith(".xls") && !lowerName.endsWith(".xlsx")) {
    return {
      valid: false,
      error:
        "O formato .xls legado não é suportado. Por favor, exporte ou salve sua planilha como .xlsx ou .csv para importar.",
    };
  }

  if (!lowerName.endsWith(".xlsx") && !lowerName.endsWith(".csv")) {
    return {
      valid: false,
      error:
        "Formato não suportado. Por favor selecione uma planilha CSV ou XLSX da Shopee.",
    };
  }

  return { valid: true };
}

/**
 * Extrai e filtra itens com atualização comprovada (action === "update" ou métricas de diff presentes)
 * para exibição transparente de antes/depois sem prometer marcas temporais não comprovadas.
 */
export function extractBeforeAfterUpdates(
  summary?: ShopeeUploadSummary | null,
  rootPreview?: ShopeeAdsBeforeAfterItem[] | null,
  reconciliation?: ShopeeReconciliation | null,
): ShopeeAdsBeforeAfterItem[] {
  if (Array.isArray(reconciliation?.rows) && reconciliation.rows.length > 0) {
    const items: ShopeeAdsBeforeAfterItem[] = [];
    for (const row of reconciliation.rows) {
      if (!row?.before || !row?.after) continue;
      const diff: ShopeeAdsMetricSet = {
        spent: Number((row.after.spent - row.before.spent).toFixed(2)),
        revenue: Number((row.after.revenue - row.before.revenue).toFixed(2)),
        impressions: row.after.impressions - row.before.impressions,
        clicks: row.after.clicks - row.before.clicks,
        orders: row.after.orders - row.before.orders,
        items_sold: (row.after.items_sold ?? 0) - (row.before.items_sold ?? 0),
        add_to_cart: (row.after.add_to_cart ?? 0) - (row.before.add_to_cart ?? 0),
      };
      const hasAnyBeforeOrChange =
        row.before.spent > 0 ||
        row.before.revenue > 0 ||
        row.before.impressions > 0 ||
        row.before.clicks > 0 ||
        row.before.orders > 0;
      const hasDiff =
        diff.spent !== 0 ||
        diff.revenue !== 0 ||
        diff.impressions !== 0 ||
        diff.clicks !== 0 ||
        diff.orders !== 0 ||
        (diff.items_sold ?? 0) !== 0 ||
        (diff.add_to_cart ?? 0) !== 0;

      if (hasAnyBeforeOrChange && hasDiff) {
        items.push({
          product_sku: row.product_sku,
          ad_name: reconciliation.sources.join(" + ") || "Conciliação Shopee",
          action: "update",
          provenance: reconciliation.resolution,
          before: row.before,
          after: row.after,
          diff,
        });
      }
    }
    if (items.length > 0) {
      return items;
    }
  }

  const source =
    Array.isArray(summary?.before_after_preview) && summary.before_after_preview.length > 0
      ? summary.before_after_preview
      : Array.isArray(rootPreview)
        ? rootPreview
        : [];

  return source.filter((item) => {
    if (!item) return false;
    if (item.action === "update") return true;
    if (
      item.action === "identical" ||
      item.action === "ignore_paused_without_activity" ||
      item.action === "collision_manual" ||
      item.action === "collision_divergent" ||
      item.action === "collision_regressive" ||
      item.action === "collision_ambiguous"
    ) {
      return false;
    }
    return Boolean(item.before && item.after && item.diff);
  });
}

/**
 * Avalia se o resumo de importação atende às condições de segurança:
 * - can_import precisa ser verdadeiro
 * - Sem colisão com registros manuais
 * - Sem colisão divergente de telemetria concorrente
 * - Sem intervalo multi-dias
 * - Data válida identificada
 * - Ao menos 1 registro correspondido ou agregado presente
 */
export function evaluateImportSafety(
  summary?: ShopeeUploadSummary | null,
  hasItems: boolean = true,
  reconciliation?: ShopeeReconciliation | null,
): ImportSafetyEvaluation {
  if (!summary) {
    return {
      isSafe: false,
      blockingReason: "Nenhum dado de prévia disponível para validação.",
      warningNotes: [],
      isCollision: false,
      isManualCollision: false,
      isDivergentCollision: false,
      divergentSkus: [],
      manualSkus: [],
      isMultiDay: false,
      isDateInvalid: true,
      hasUpdates: false,
      updatedSkus: [],
      beforeAfterPreview: [],
    };
  }

  const isManualCollision = Boolean(
    summary.has_manual_collision ||
      (summary.manual_collision_skus && summary.manual_collision_skus.length > 0),
  );
  const manualSkus = Array.isArray(summary.manual_collision_skus)
    ? summary.manual_collision_skus
    : [];

  const isDivergentCollision = Boolean(
    summary.has_divergent_collision ||
      (summary.divergent_collision_skus && summary.divergent_collision_skus.length > 0),
  );
  const divergentSkus = Array.isArray(summary.divergent_collision_skus)
    ? summary.divergent_collision_skus
    : [];

  const isCollision = isManualCollision || isDivergentCollision;

  const isMultiDay = Boolean(
    summary.is_multi_day ||
      (summary.period_start &&
        summary.period_end &&
        summary.period_start.trim() !== summary.period_end.trim()),
  );

  const isDateInvalid = Boolean(
    summary.date_valid === false ||
      summary.date_error ||
      !summary.period_start ||
      summary.period_start.trim() === "",
  );

  const warningNotes = Array.isArray(summary.overlap_notes) ? summary.overlap_notes : [];

  const beforeAfterPreview = extractBeforeAfterUpdates(
    summary,
    null,
    reconciliation,
  );

  const updateItems = beforeAfterPreview;
  const updatedSkus = updateItems.map((item) => item.product_sku);
  const hasUpdates = Boolean(
    summary.has_updates ||
      (summary.updated_rows_count && summary.updated_rows_count > 0) ||
      updateItems.length > 0,
  );

  // 1. Trata Conflito Divergente de Telemetria Concorrente
  if (isDivergentCollision) {
    const divergentNote = warningNotes.find((n) =>
      /telemetria concorrente|divergente|conflito.*divergente/i.test(n),
    );
    const skusText =
      divergentSkus.length > 0
        ? ` para os SKUs: ${divergentSkus.join(", ")}`
        : "";

    const blockingReason =
      divergentNote ||
      `Gravação bloqueada: Conflito divergente de telemetria concorrente detectado${skusText}. Já existem registros consolidados para a mesma data com valores distintos (ex: GMV Max vs Dados Gerais/CPC). A importação foi interrompida para impedir sobrescrita destrutiva (last-write-wins).`;

    const guidance =
      "Verifique se a planilha exportada corresponde à versão final do período ou se as métricas dos SKUs indicados já foram consolidadas em outro relatório. Mantenha os registros existentes e revise os dados de origem antes de tentar nova importação.";

    return {
      isSafe: false,
      blockingReason,
      warningNotes,
      isCollision: true,
      isManualCollision,
      isDivergentCollision: true,
      divergentSkus,
      manualSkus,
      guidance,
      isMultiDay,
      isDateInvalid,
      hasUpdates,
      updatedSkus,
      beforeAfterPreview,
    };
  }

  // 2. Trata Colisão com Registros Manuais Pré-existentes
  if (isManualCollision) {
    const collisionNote = warningNotes.find(
      (n) => /colis[aã]o.*manual/i.test(n) || /colis[aã]o/i.test(n),
    );
    const skusText =
      manualSkus.length > 0
        ? ` para os SKUs: ${manualSkus.join(", ")}`
        : "";

    const blockingReason =
      collisionNote ||
      `Gravação bloqueada: Colisão detectada com registros manuais pré-existentes${skusText}. Os lançamentos manuais têm prioridade sobre o upload automatizado.`;

    const guidance =
      "Lançamentos manuais possuem precedência operacional. Para alinhar os valores, valide os registros manuais no módulo de planejamento antes de reenviar a planilha.";

    return {
      isSafe: false,
      blockingReason,
      warningNotes,
      isCollision: true,
      isManualCollision: true,
      isDivergentCollision: false,
      divergentSkus: [],
      manualSkus,
      guidance,
      isMultiDay,
      isDateInvalid,
      hasUpdates,
      updatedSkus,
      beforeAfterPreview,
    };
  }

  // 3. Intervalo com múltiplos dias
  if (isMultiDay) {
    return {
      isSafe: false,
      blockingReason:
        summary.date_error ||
        "Relatório contém intervalo de múltiplos dias. A importação diária aceita apenas arquivos correspondentes a uma única data.",
      warningNotes,
      isCollision: false,
      isManualCollision: false,
      isDivergentCollision: false,
      divergentSkus: [],
      manualSkus,
      guidance: "Filtre um único dia por vez ao exportar o relatório de anúncios no painel da Shopee.",
      isMultiDay: true,
      isDateInvalid,
      hasUpdates,
      updatedSkus,
      beforeAfterPreview,
    };
  }

  // 4. Data inválida ou ausente
  if (isDateInvalid) {
    return {
      isSafe: false,
      blockingReason:
        summary.date_error ||
        "Data do relatório inválida ou não identificada. Verifique se o arquivo possui data válida.",
      warningNotes,
      isCollision: false,
      isManualCollision: false,
      isDivergentCollision: false,
      divergentSkus: [],
      manualSkus,
      guidance: "Confirme se o arquivo da Shopee possui o cabeçalho original com o período do relatório.",
      isMultiDay: false,
      isDateInvalid: true,
      hasUpdates,
      updatedSkus,
      beforeAfterPreview,
    };
  }

  // A recognized report or paused CPC report can have nothing new to write. It remains
  // non-writable, but it is not a divergent or destructive import attempt.
  if (
    summary.no_changes === true && summary.can_import === false
    && (
      reconciliation?.duplicate === true
      || (
        summary.importable_rows_count === 0 && (summary.ignored_rows_count ?? 0) > 0
        && summary.ignored_rows_count === summary.matched_rows_count && summary.unmapped_rows_count === 0
      )
    )
  ) {
    return {
      isSafe: false, noChanges: true, warningNotes,
      isCollision: false, isManualCollision: false, isDivergentCollision: false,
      divergentSkus: [], manualSkus: [],
      guidance: reconciliation?.duplicate
        ? "Todos os valores desta planilha já estão gravados para esta origem e data. Reenvios repetidos não duplicam os dados."
        : "Os anúncios deste arquivo estão pausados e sem atividade além de impressões. Os resultados já registrados do GMV Max serão preservados; não há novos dados para gravar.",
      isMultiDay: false, isDateInvalid: false, hasUpdates: false, updatedSkus: [], beforeAfterPreview,
      conflictType: reconciliation?.conflict_type ?? "none",
    };
  }

  // 5. Bloqueios explícitos da conciliação por origem (AdsImportService)
  if (reconciliation && reconciliation.errors.length > 0 && summary.can_import === false) {
    const cType = reconciliation.conflict_type || "none";
    const crossSkus = Array.isArray(reconciliation.cross_source_skus)
      ? reconciliation.cross_source_skus
      : [];
    const sameSkus = Array.isArray(reconciliation.same_source_skus)
      ? reconciliation.same_source_skus
      : [];
    const manualOrUnprovenSkus = Array.isArray(reconciliation.manual_or_unproven_skus)
      ? reconciliation.manual_or_unproven_skus
      : [];
    const existingLabel = reconciliation.existing_sources?.join(", ") || "outra campanha";

    const guidanceByType: Record<string, string> = {
      cross_source:
        `Estes SKUs já possuem registro de ${existingLabel} nesta data. Escolha abaixo se deseja Unificar os dois relatórios (campanhas diferentes) ou Sobrescrever com os dados desta planilha.`,
      distinct_confirmation_required:
        "Confirme no quadro abaixo que as duas planilhas pertencem a campanhas distintas sem valores sobrepostos para liberar a gravação unificada.",
      same_source_in_merge:
        "Esta origem já foi importada nesta data. Use o modo Atualizar para substituir apenas esta parcela sem somar novamente.",
      manual_or_unproven:
        "Lançamentos manuais ou registros sem vínculo comprovável não podem ser sobrescritos automaticamente. Revise o lançamento antes de importar.",
    };

    return {
      isSafe: false,
      blockingReason: reconciliation.errors.join(" "),
      warningNotes,
      isCollision: cType !== "none",
      isManualCollision: cType === "manual_or_unproven",
      isDivergentCollision: cType === "cross_source" || cType === "same_source_in_merge" || cType === "distinct_confirmation_required",
      divergentSkus: crossSkus.length > 0 ? crossSkus : sameSkus,
      manualSkus: manualOrUnprovenSkus,
      guidance: guidanceByType[cType] || "Revise os dados e a opção de conciliação antes de gravar.",
      isMultiDay: false,
      isDateInvalid: false,
      hasUpdates,
      updatedSkus,
      beforeAfterPreview,
      conflictType: cType,
    };
  }

  // 6. Backend can_import === false
  if (summary.can_import === false) {
    const noMappedIds = summary.matched_rows_count === 0 && (summary.unmapped_rows_count ?? 0) > 0;
    return {
      isSafe: false,
      blockingReason:
        summary.date_error ||
        (noMappedIds
          ? "Nenhum ID de produto da Shopee foi vinculado a um SKU ou grupo de produtos do catálogo."
          : "Gravação bloqueada pelo backend para proteger a consistência dos dados de marketing."),
      warningNotes,
      isCollision: false,
      isManualCollision: false,
      isDivergentCollision: false,
      divergentSkus: [],
      manualSkus,
      guidance: noMappedIds
        ? "Confira os IDs da lista no Catálogo. Para produtos 127 V/220 V, cadastre o ID da Shopee no grupo que reúne as duas voltagens e gere a prévia novamente."
        : "Verifique os registros do arquivo ou contate a administração técnica se a restrição persistir.",
      isMultiDay: false,
      isDateInvalid: false,
      hasUpdates,
      updatedSkus,
      beforeAfterPreview,
    };
  }

  // 6. Ausência de itens
  if (!hasItems) {
    return {
      isSafe: false,
      blockingReason:
        "Nenhum anúncio correspondido ou linha agregada válida encontrada no arquivo.",
      warningNotes,
      isCollision: false,
      isManualCollision: false,
      isDivergentCollision: false,
      divergentSkus: [],
      manualSkus,
      guidance: "Certifique-se de que a planilha contenha anúncios com identificadores ou SKUs cadastrados no catálogo.",
      isMultiDay: false,
      isDateInvalid: false,
      hasUpdates,
      updatedSkus,
      beforeAfterPreview,
    };
  }

  return {
    isSafe: true,
    warningNotes,
    isCollision: false,
    isManualCollision: false,
    isDivergentCollision: false,
    divergentSkus,
    manualSkus,
    isMultiDay: false,
    isDateInvalid: false,
    hasUpdates,
    updatedSkus,
    beforeAfterPreview,
  };
}
