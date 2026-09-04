/**
 * Módulo Central de Constantes e Métricas de Cubagem (CBM) e Paletes
 * =================================================================
 * Fonte Oficial: Planilha 'Fluxo de Caixa Novoon - Análise 2026' (Aba Cálculo de Paletes)
 * Volume Útil de Estufagem Padrão Contêiner 40HC: 65.0 m³ (faixa prática de 64-65 CBM)
 */

export const CONTAINER_40HC_CAPACITY_CBM = 65.0;

export interface ProductCbmData {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  unitCbm: number;
  unitsPerPallet: number;
}

/**
 * Tabela Oficial de Dimensões e Cubagem por SKU / Nome da Novoon
 */
export const NOVOON_CBM_CATALOG: Record<string, ProductCbmData> = {
  // --- MIXERS (Fonte: RUNCHEN Packing List Oficial) ---
  "5008": { lengthCm: 32.0, widthCm: 24.0, heightCm: 39.0, unitCbm: 0.002496, unitsPerPallet: 732 }, // Single Mixer Plastic 127V (12 un/caixa)
  "5009": { lengthCm: 32.0, widthCm: 24.0, heightCm: 39.0, unitCbm: 0.002496, unitsPerPallet: 732 }, // Single Mixer Plastic 220V (12 un/caixa)
  "5004": { lengthCm: 32.0, widthCm: 24.0, heightCm: 41.0, unitCbm: 0.002624, unitsPerPallet: 696 }, // Single Mixer Metal 127V (12 un/caixa)
  "5005": { lengthCm: 32.0, widthCm: 24.0, heightCm: 41.0, unitCbm: 0.002624, unitsPerPallet: 696 }, // Single Mixer Metal 220V (12 un/caixa)
  "5010": { lengthCm: 50.0, widthCm: 31.0, heightCm: 46.0, unitCbm: 0.0089125, unitsPerPallet: 256 }, // Kit Mixer Plastic 127V (8 un/caixa)
  "5011": { lengthCm: 50.0, widthCm: 31.0, heightCm: 46.0, unitCbm: 0.0089125, unitsPerPallet: 256 }, // Kit Mixer Plastic 220V (8 un/caixa)
  "5006": { lengthCm: 50.0, widthCm: 31.0, heightCm: 46.0, unitCbm: 0.0089125, unitsPerPallet: 200 }, // Kit Mixer Metal 127V (8 un/caixa)
  "5007": { lengthCm: 50.0, widthCm: 31.0, heightCm: 46.0, unitCbm: 0.0089125, unitsPerPallet: 200 }, // Kit Mixer Metal 220V (8 un/caixa)

  // --- AIR FRYERS (Fonte: RUNCHEN Factory Spec Sheet Oficial) ---
  "5018": { lengthCm: 24.4, widthCm: 24.4, heightCm: 27.9, unitCbm: 0.01661078, unitsPerPallet: 109 }, // Mini Air Fryer 2L 127V (3.680 un / 40HQ)
  "5019": { lengthCm: 24.4, widthCm: 24.4, heightCm: 27.9, unitCbm: 0.01661078, unitsPerPallet: 109 }, // Mini Air Fryer 2L 220V (3.680 un / 40HQ)
  "5012": { lengthCm: 31.4, widthCm: 24.0, heightCm: 28.3, unitCbm: 0.02132688, unitsPerPallet: 84 }, // Air Fryer 2.5L 127V (2.914 un / 40HQ)
  "5013": { lengthCm: 31.4, widthCm: 24.0, heightCm: 28.3, unitCbm: 0.02132688, unitsPerPallet: 84 }, // Air Fryer 2.5L 220V (2.914 un / 40HQ)
  "5002": { lengthCm: 31.5, widthCm: 31.5, heightCm: 33.5, unitCbm: 0.03323963, unitsPerPallet: 54 }, // Air Fryer 4.5L Digital 127V (1.880 un / 40HQ)
  "5003": { lengthCm: 31.5, widthCm: 31.5, heightCm: 33.5, unitCbm: 0.03323963, unitsPerPallet: 54 }, // Air Fryer 4.5L Digital 220V (1.880 un / 40HQ)
  "5016": { lengthCm: 31.5, widthCm: 31.5, heightCm: 33.5, unitCbm: 0.03323963, unitsPerPallet: 54 }, // Air Fryer 4.5L Analógica 127V (1.880 un / 40HQ)
  "5017": { lengthCm: 31.5, widthCm: 31.5, heightCm: 33.5, unitCbm: 0.03323963, unitsPerPallet: 54 }, // Air Fryer 4.5L Analógica 220V (1.880 un / 40HQ)
  "5014": { lengthCm: 42.7, widthCm: 35.5, heightCm: 34.5, unitCbm: 0.05229683, unitsPerPallet: 34 }, // Air Fryer 8L 127V (1.240 un / 40HQ)
  "5015": { lengthCm: 42.7, widthCm: 35.5, heightCm: 34.5, unitCbm: 0.05229683, unitsPerPallet: 34 }, // Air Fryer 8L 220V (1.240 un / 40HQ)
  "5000": { lengthCm: 39.7, widthCm: 35.3, heightCm: 43.3, unitCbm: 0.06068106, unitsPerPallet: 29 }, // Air Fryer 12L 127V (1.128 un / 40HQ)
  "5001": { lengthCm: 39.7, widthCm: 35.3, heightCm: 43.3, unitCbm: 0.06068106, unitsPerPallet: 29 }, // Air Fryer 12L 220V (1.128 un / 40HQ)

  // --- NOVOS PRODUTOS / PANELAS ---
  "16L": { lengthCm: 40.0, widthCm: 39.6, heightCm: 45.8, unitCbm: 0.0725472, unitsPerPallet: 24 },
  "4.5L_DUPLA": { lengthCm: 50.5, widthCm: 39.7, heightCm: 33.5, unitCbm: 0.06716248, unitsPerPallet: 26 },
  "VIDRO_4L": { lengthCm: 37.5, widthCm: 33.3, heightCm: 28.5, unitCbm: 0.03558938, unitsPerPallet: 50 },
  "VIDRO_6L": { lengthCm: 37.5, widthCm: 33.3, heightCm: 28.5, unitCbm: 0.03558938, unitsPerPallet: 50 },
  "PANELA_PRESSAO_5L": { lengthCm: 64.5, widthCm: 33.0, heightCm: 34.2, unitCbm: 0.0727947, unitsPerPallet: 24 },
  "PANELA_ARROZ_1.5L": { lengthCm: 48.7, widthCm: 25.1, heightCm: 51.5, unitCbm: 0.06295206, unitsPerPallet: 28 },
};

/**
 * Helper inteligente para recuperar cubagem e paletes a partir do SKU, ID ou Nome
 */
export function getProductCbmMetrics(
  materialId?: number,
  sku?: string,
  productName?: string,
  overrideUnitCbm?: number,
  overrideUnitsPerPallet?: number
): ProductCbmData {
  if (overrideUnitCbm && overrideUnitCbm > 0) {
    return {
      lengthCm: 0,
      widthCm: 0,
      heightCm: 0,
      unitCbm: overrideUnitCbm,
      unitsPerPallet: overrideUnitsPerPallet || 50,
    };
  }

  const cleanSku = (sku || "").trim();
  if (cleanSku && NOVOON_CBM_CATALOG[cleanSku]) {
    return NOVOON_CBM_CATALOG[cleanSku];
  }

  // Busca por nome
  const name = (productName || "").toLowerCase();
  if (name.includes("2.5l") || name.includes("2,5l") || name.includes("ra311m")) {
    return NOVOON_CBM_CATALOG["5012"];
  }
  if (name.includes("2l") || name.includes("ra220m") || name.includes("mini")) {
    return NOVOON_CBM_CATALOG["5018"];
  }
  if (name.includes("4.5l digital") || name.includes("4,5l digital") || name.includes("ra430dv")) {
    return NOVOON_CBM_CATALOG["5002"];
  }
  if (name.includes("4.5l anal") || name.includes("4,5l anal") || name.includes("ra430m")) {
    return NOVOON_CBM_CATALOG["5016"];
  }
  if (name.includes("8l") || name.includes("ra861d")) {
    return NOVOON_CBM_CATALOG["5014"];
  }
  if (name.includes("12l") || name.includes("rc008")) {
    return NOVOON_CBM_CATALOG["5000"];
  }
  if (name.includes("kit mix") && (name.includes("inox") || name.includes("801c"))) {
    return NOVOON_CBM_CATALOG["5006"];
  }
  if (name.includes("kit mix")) {
    return NOVOON_CBM_CATALOG["5010"];
  }
  if (name.includes("mix") && (name.includes("inox") || name.includes("801c"))) {
    return NOVOON_CBM_CATALOG["5004"];
  }
  if (name.includes("mix")) {
    return NOVOON_CBM_CATALOG["5008"];
  }
  if (name.includes("press") && name.includes("5l")) {
    return NOVOON_CBM_CATALOG["PANELA_PRESSAO_5L"];
  }
  if (name.includes("arroz")) {
    return NOVOON_CBM_CATALOG["PANELA_ARROZ_1.5L"];
  }

  // Fallback padrão
  return {
    lengthCm: 35.0,
    widthCm: 30.0,
    heightCm: 35.0,
    unitCbm: 0.035,
    unitsPerPallet: 50,
  };
}

/**
 * Estrutura de cálculo de compra em tempo real
 */
export interface PurchaseCbmCalculation {
  quantity: number;
  unitCbm: number;
  totalCbm: number;
  container40hcPct: number;
  containersCountExact: number;
  unitsPerPallet: number;
  totalPallets: number;
  unitCost: number;
  totalCost: number;
}

/**
 * Realiza o cálculo em tempo real de uma compra planejada
 */
export function calculatePurchaseCbm(
  quantity: number,
  metrics: ProductCbmData,
  unitCost: number = 0
): PurchaseCbmCalculation {
  const qty = Math.max(0, quantity || 0);
  const totalCbm = qty * metrics.unitCbm;
  const container40hcPct = (totalCbm / CONTAINER_40HC_CAPACITY_CBM) * 100;
  const containersCountExact = totalCbm / CONTAINER_40HC_CAPACITY_CBM;
  const totalPallets = metrics.unitsPerPallet > 0 ? qty / metrics.unitsPerPallet : 0;
  const totalCost = qty * unitCost;

  return {
    quantity: qty,
    unitCbm: metrics.unitCbm,
    totalCbm,
    container40hcPct,
    containersCountExact,
    unitsPerPallet: metrics.unitsPerPallet,
    totalPallets,
    unitCost,
    totalCost,
  };
}
