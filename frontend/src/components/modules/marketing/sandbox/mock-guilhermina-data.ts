export interface MockProductRecommendation {
  id: string;
  name: string;
  sku: string;
  currentDecision: "Manter" | "Escalar" | "Aumentar" | "Reduzir" | "Pausar";
  suggestedDecision: "Escalar" | "Aumentar" | "Manter" | "Reduzir" | "Pausar";
  reason: string;
  leitura: string;
  comparacao_dia_anterior?: string;
  acao_marketing?: string;
  status: "Critico" | "Atencao" | "Positivo" | "Neutro";
  spend: number;
  orders: number;
  acos: number;
  tacos: number;
  revenue: number;
  ctr: number;
  carrinho: number;
}

export interface MockAgentLog {
  time: string;
  color: "blue" | "purple" | "amber" | "emerald";
  agent: string;
  text: string;
  agentStep: number;
  progress: number;
}

export const MOCK_RECOMMENDATIONS: MockProductRecommendation[] = [
  {
    id: "rec-1",
    name: "Air Fryer 4,5 Litros Analógica Inox",
    sku: "FRY-45L-INX",
    currentDecision: "Manter",
    suggestedDecision: "Escalar",
    reason: "Aumentar teto de lance em +15% para horários de pico (19h-23h).",
    leitura: "Alta tração orgânica combinada com ACOS de 5,8% (meta: 10%). Taxa de conversão de carrinho em 68%, com 17 pedidos gerados no dia.",
    comparacao_dia_anterior: "+24% em pedidos e redução de 1.2 pp no ACOS.",
    acao_marketing: "Acelerar investimento para defender Buy Box principal no Mercado Livre.",
    status: "Positivo",
    spend: 140.0,
    orders: 17,
    acos: 5.8,
    tacos: 3.2,
    revenue: 2413.8,
    ctr: 3.4,
    carrinho: 25,
  },
  {
    id: "rec-2",
    name: "Fritadeira Digital Touch Screen 5,5L Black",
    sku: "FRY-55L-BLK",
    currentDecision: "Manter",
    suggestedDecision: "Reduzir",
    reason: "Reduzir lance em -20% e negativar palavras-chave com CTR abaixo de 0.8%.",
    leitura: "Investimento acelerado (R$ 320,00) sem retorno correspondente. ACOS subiu para 18,4% (teto estipulado: 12%), com apenas 4 pedidos diretos de ads.",
    comparacao_dia_anterior: "Gasto +45% com estagnação de vendas.",
    acao_marketing: "Pausar termos genéricos de cauda longa que estão drenando o orçamento.",
    status: "Critico",
    spend: 320.0,
    orders: 4,
    acos: 18.4,
    tacos: 9.1,
    revenue: 1739.1,
    ctr: 0.9,
    carrinho: 8,
  },
  {
    id: "rec-3",
    name: "Panela de Pressão Elétrica Digital 5L Inox",
    sku: "PAN-05L-DIG",
    currentDecision: "Manter",
    suggestedDecision: "Manter",
    reason: "Manter os lances atuais. Desempenho dentro do equilíbrio financeiro esperado.",
    leitura: "ACOS estável em 8,1% com 11 pedidos no dia. TACOS equilibrado em 4,5%. Curva de cliques saudável e margem operacional preservada.",
    comparacao_dia_anterior: "Variação menor que 3% em volume e receita.",
    acao_marketing: "Acompanhar estoque para reposição no final da semana.",
    status: "Neutro",
    spend: 210.0,
    orders: 11,
    acos: 8.1,
    tacos: 4.5,
    revenue: 2592.6,
    ctr: 2.1,
    carrinho: 16,
  },
  {
    id: "rec-4",
    name: "Liquidificador Turbo 1200W Copo Vidro",
    sku: "LIQ-1200-VDR",
    currentDecision: "Manter",
    suggestedDecision: "Pausar",
    reason: "Pausar campanha temporariamente. Indicativo de perda de relevância e margem zerada.",
    leitura: "Consumiu R$ 180,00 gerando apenas 1 pedido. ACOS disparou para 24,5% e taxa de abandono no carrinho em 88%.",
    comparacao_dia_anterior: "Queda acentuada de conversão pelo segundo dia consecutivo.",
    acao_marketing: "Revisar fotos do anúncio e preço antes de reativar lances.",
    status: "Critico",
    spend: 180.0,
    orders: 1,
    acos: 24.5,
    tacos: 12.0,
    revenue: 734.7,
    ctr: 0.6,
    carrinho: 9,
  },
  {
    id: "rec-5",
    name: "Batedeira Planetária 800W 12 Velocidades",
    sku: "BAT-800W-PLN",
    currentDecision: "Manter",
    suggestedDecision: "Aumentar",
    reason: "Incrementar lance em +10% nas campanhas automáticas.",
    leitura: "Excelente margem de contribuição com ACOS controlado de 6,2% e 8 pedidos. Estoque alto com giro prioritário.",
    comparacao_dia_anterior: "Aumento de 15% na taxa de conversão direta.",
    acao_marketing: "Aproveitar momento de baixa concorrência na categoria para ganhar impressões.",
    status: "Positivo",
    spend: 95.0,
    orders: 8,
    acos: 6.2,
    tacos: 3.8,
    revenue: 1532.2,
    ctr: 2.8,
    carrinho: 12,
  },
  {
    id: "rec-6",
    name: "Sanduicheira e Grill Duplo Antiaderente",
    sku: "SND-GRIL-2X",
    currentDecision: "Manter",
    suggestedDecision: "Manter",
    reason: "Preservar estratégia atual. ACOS em 7,4% dentro da meta.",
    leitura: "Volume estável com 6 pedidos e TACOS de 3,9%. Nenhuma anomalia de clique ou de concorrência detectada.",
    status: "Neutro",
    spend: 65.0,
    orders: 6,
    acos: 7.4,
    tacos: 3.9,
    revenue: 878.4,
    ctr: 1.8,
    carrinho: 9,
  },
];

export const MOCK_REPORT_SUMMARY = {
  status_conta: "Atencao" as const,
  analise_global:
    "A conta operou com ACOS médio consolidado de 9.4% e TACOS de 4.8%, com investimento total de R$ 1.010,00 gerando 47 pedidos. O produto Air Fryer 4,5L e Batedeira Planetária são os principais motores de escala lucrativa, enquanto Liquidificador Turbo e Fritadeira 5,5L acumulam R$ 500,00 com queima excessiva de margem que deve ser estancada hoje.",
  totalSpend: 1010.0,
  totalOrders: 47,
  totalRevenue: 9890.7,
  avgAcos: 9.4,
  avgTacos: 4.8,
};

export const MOCK_AGENT_LOGS: MockAgentLog[] = [
  {
    time: "18:45:01",
    color: "blue",
    agent: "Triagem",
    text: "Conexão estabelecida com API de Ads. 6 SKUs elegíveis identificados para a data 05/09/2026.",
    agentStep: 0,
    progress: 15,
  },
  {
    time: "18:45:02",
    color: "blue",
    agent: "Triagem",
    text: "Coleta concluída: R$ 1.010,00 investidos, 47 pedidos totais, 63 adições ao carrinho mapeadas.",
    agentStep: 0,
    progress: 25,
  },
  {
    time: "18:45:03",
    color: "purple",
    agent: "Analista",
    text: "Auditoria de ACOS/TACOS iniciada. Calculando desvios em relação às metas de margem de contribuição.",
    agentStep: 1,
    progress: 40,
  },
  {
    time: "18:45:04",
    color: "purple",
    agent: "Analista",
    text: "Anomalia detectada em 'Liquidificador Turbo 1200W' (ACOS 24.5% vs teto de 10%). Sinalizando risco crítico.",
    agentStep: 1,
    progress: 55,
  },
  {
    time: "18:45:05",
    color: "amber",
    agent: "Estrategista",
    text: "Otimizando curvas de lances. Identificado potencial de tração de +15% para 'Air Fryer 4,5L'.",
    agentStep: 2,
    progress: 70,
  },
  {
    time: "18:45:06",
    color: "amber",
    agent: "Estrategista",
    text: "Ajuste preventivo: recomendação de corte de 20% em 'Fritadeira 5,5L' e pausa imediata no Liquidificador.",
    agentStep: 2,
    progress: 85,
  },
  {
    time: "18:45:07",
    color: "emerald",
    agent: "Revisor",
    text: "Verificação de consistência orçamentária finalizada. 5 recomendações validadas com sucesso.",
    agentStep: 3,
    progress: 100,
  },
];
