export const MOCK_SUMMARY = {
  total_revenue: 145000.50,
  total_freight: 12500.00,
  total_commissions: 28400.00,
  total_profit: 104100.50,
  marketplaces: [
    { name: "Shopee", revenue: 45000, frete: 4000, comissao: 9000, lucro: 32000 },
    { name: "Amazon", revenue: 65000, frete: 5000, comissao: 12000, lucro: 48000 },
    { name: "Mercado Livre", revenue: 35000, frete: 3500, comissao: 7400, lucro: 24100 },
  ]
};

export const MOCK_UPLOAD_RESULT = {
  total_records: 1254,
  faturamento: 45000.00,
  frete: 4000.00,
  comissoes: 9000.00,
  lucro: 32000.00,
};

export const MOCK_UPLOAD_TABLE = [
  { id: 1, produto: "Kit 3 Calças Moletom", sku: "KIT-MOL-3", faturamento: 120.00, frete: 15.00, comissoes: -18.00, lucro: 87.00, periodo: "05/2026", empresa: "Loja Principal" },
  { id: 2, produto: "Jaqueta Corta Vento", sku: "JAQ-CV-PRETA", faturamento: 150.00, frete: 0.00, comissoes: -22.50, lucro: 127.50, periodo: "05/2026", empresa: "Loja Principal" },
  { id: 3, produto: "Tênis Esportivo Casual", sku: "TENIS-ESP-01", faturamento: 199.90, frete: 20.00, comissoes: -29.98, lucro: 149.92, periodo: "05/2026", empresa: "Filial SP" },
  { id: 4, produto: "Boné Aba Reta Preto", sku: "BONE-AR-PRT", faturamento: 45.00, frete: 10.00, comissoes: -6.75, lucro: 28.25, periodo: "05/2026", empresa: "Filial SP" },
  { id: 5, produto: "Camiseta Básica Algodão", sku: "CAM-BAS-BCO", faturamento: 35.00, frete: 12.00, comissoes: -5.25, lucro: 17.75, periodo: "05/2026", empresa: "Loja Principal" },
];

export const MOCK_CONSOLIDATION_TABLE = [
  { id: 1, match: true, data: "2026-05-10", pedido_erp: "PED-9012", canal: "Shopee", comissao: 18.00, frete: 15.00, dif_comissao: 0, dif_frete: 0 },
  { id: 2, match: true, data: "2026-05-11", pedido_erp: "PED-9013", canal: "Shopee", comissao: 22.50, frete: 0, dif_comissao: -2.50, dif_frete: 0 },
  { id: 3, match: false, data: "2026-05-12", pedido_erp: "N/A", canal: "Shopee", comissao: 29.98, frete: 20.00, dif_comissao: 29.98, dif_frete: 20.00 },
  { id: 4, match: true, data: "2026-05-13", pedido_erp: "PED-9015", canal: "Shopee", comissao: 6.75, frete: 10.00, dif_comissao: 0, dif_frete: 0 },
];

export const MOCK_GAP_REPORT = {
  total_erp_sales: 1500,
  consolidated_sales: 1250,
  gap_sales: 250,
  items: [
    { id: 1, data_erp: "2026-05-01", pedido_erp: "109283", pedido_mkp: "BR29381920", status_erp: "Enviado", valor: 145.90 },
    { id: 2, data_erp: "2026-05-03", pedido_erp: "109305", pedido_mkp: "BR29381999", status_erp: "Faturado", valor: 89.90 },
    { id: 3, data_erp: "2026-05-04", pedido_erp: "109312", pedido_mkp: null, status_erp: "Aguardando Pagamento", valor: 250.00 },
  ]
};
