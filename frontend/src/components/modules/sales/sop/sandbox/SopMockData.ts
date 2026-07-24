export interface MockMonthData {
  year: number;
  month: number;
  target_qty: number;
  forecast_qty: number;
  consolidated_qty: number;
  planned_purchase_qty: number;
  physical_stock: number;
  projected_stock: number;
}

export interface MockSopRow {
  material_id: number;
  material_sku: string;
  material_name: string;
  family: string;
  category: string;
  initial_stock: number;
  months: MockMonthData[];
}

// Generate 12 months for 2026
const generateMonths = (startStock: number, baseSales: number): MockMonthData[] => {
  const months: MockMonthData[] = [];
  let currentStock = startStock;
  
  for (let m = 1; m <= 12; m++) {
    // Add some randomness
    const variance = 1 + (Math.random() * 0.4 - 0.2); // +/- 20%
    const sales = Math.round(baseSales * variance);
    const target = Math.round(baseSales * 1.1);
    
    // Plan purchases if stock runs low
    let purchase = 0;
    if (currentStock - sales < baseSales * 2) {
      purchase = baseSales * 3; // buy 3 months worth
    }
    
    const isPast = m < 7; // Assuming current month is July (7)
    
    months.push({
      year: 2026,
      month: m,
      target_qty: target,
      forecast_qty: sales,
      consolidated_qty: isPast ? sales : 0,
      planned_purchase_qty: purchase,
      physical_stock: currentStock,
      projected_stock: currentStock - sales + purchase
    });
    
    currentStock = currentStock - sales + purchase;
  }
  return months;
};

export const MOCK_SOP_DATA: MockSopRow[] = [
  {
    material_id: 1,
    material_sku: "WHEY-ISO-900-CHO",
    material_name: "Whey Protein Isolado 900g Chocolate",
    family: "Suplementos Base",
    category: "Proteínas",
    initial_stock: 4500,
    months: generateMonths(4500, 1500)
  },
  {
    material_id: 2,
    material_sku: "WHEY-ISO-900-BAU",
    material_name: "Whey Protein Isolado 900g Baunilha",
    family: "Suplementos Base",
    category: "Proteínas",
    initial_stock: 2000,
    months: generateMonths(2000, 1200)
  },
  {
    material_id: 3,
    material_sku: "CREA-MONO-300",
    material_name: "Creatina Monohidratada 300g",
    family: "Performance",
    category: "Aminoácidos",
    initial_stock: 8000,
    months: generateMonths(8000, 3000)
  },
  {
    material_id: 4,
    material_sku: "PRE-WORK-FRUTAS",
    material_name: "Pré-Treino Frutas Vermelhas 200g",
    family: "Performance",
    category: "Pré-treinos",
    initial_stock: 1200,
    months: generateMonths(1200, 600)
  },
  {
    material_id: 5,
    material_sku: "BCAA-2-1-1-CAPS",
    material_name: "BCAA 2:1:1 120 Cápsulas",
    family: "Recuperação",
    category: "Aminoácidos",
    initial_stock: 3500,
    months: generateMonths(3500, 800)
  }
];
