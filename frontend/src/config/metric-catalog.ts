export type ChartType =
  | 'line'
  | 'bar'
  | 'area'
  | 'pie'
  | 'kpi'
  | 'table'
  | 'bar-horizontal'
  | 'stacked-bar';

export type MetricCategory = 'Vendas' | 'Financeiro' | 'Estoque';

export type TimePeriod =
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'last_6_months'
  | 'this_year'
  | 'last_12_months';

export interface MetricDefinition {
  key: string;
  label: string;
  category: MetricCategory;
  availableCharts: ChartType[];
  description: string;
}

export interface WidgetConfig {
  id: string; // UUID
  metricKey: string;
  chartType: ChartType;
  period: TimePeriod;
  title?: string;
  w: number; // width span (e.g., 1 to 4)
  h: number; // height span
}

export const METRIC_CATALOG: MetricDefinition[] = [
  // ---------------------------------------------------------
  // 📦 VENDAS
  // ---------------------------------------------------------
  {
    key: 'faturamento_evolucao',
    label: 'Evolução do Faturamento',
    category: 'Vendas',
    availableCharts: ['line', 'area', 'bar'],
    description: 'Acompanhamento diário ou mensal da receita gerada.',
  },
  {
    key: 'pedidos_evolucao',
    label: 'Evolução de Pedidos',
    category: 'Vendas',
    availableCharts: ['line', 'bar'],
    description: 'Quantidade de pedidos realizados no período.',
  },
  {
    key: 'ticket_medio_evolucao',
    label: 'Evolução do Ticket Médio',
    category: 'Vendas',
    availableCharts: ['line', 'area', 'kpi'],
    description: 'Valor médio gasto por pedido ao longo do tempo.',
  },
  {
    key: 'faturamento_por_canal',
    label: 'Faturamento por Canal',
    category: 'Vendas',
    availableCharts: ['bar', 'pie', 'bar-horizontal'],
    description: 'Distribuição da receita entre Mercado Livre, Shopee, Site, etc.',
  },
  {
    key: 'margem_por_produto',
    label: 'Margem de Contribuição por Produto',
    category: 'Vendas',
    availableCharts: ['table', 'bar-horizontal'],
    description: 'Lista de produtos com sua respectiva margem de lucro real.',
  },
  {
    key: 'top_produtos_receita',
    label: 'Top Produtos por Receita',
    category: 'Vendas',
    availableCharts: ['bar-horizontal', 'table'],
    description: 'Os produtos que mais geraram faturamento bruto.',
  },
  {
    key: 'frete_medio',
    label: 'Frete Médio',
    category: 'Vendas',
    availableCharts: ['line', 'kpi'],
    description: 'Valor médio pago de frete por pedido.',
  },

  // ---------------------------------------------------------
  // 💰 FINANCEIRO
  // ---------------------------------------------------------
  {
    key: 'receitas_vs_despesas',
    label: 'Receitas vs Despesas',
    category: 'Financeiro',
    availableCharts: ['stacked-bar', 'line', 'bar'],
    description: 'Comparativo do fluxo de caixa: o que entrou vs o que saiu.',
  },
  {
    key: 'despesas_por_categoria',
    label: 'Despesas por Categoria',
    category: 'Financeiro',
    availableCharts: ['pie', 'bar-horizontal', 'table'],
    description: 'Onde o dinheiro está sendo gasto (Marketing, Salários, Impostos).',
  },
  {
    key: 'dre_lucro_liquido',
    label: 'DRE — Lucro Líquido',
    category: 'Financeiro',
    availableCharts: ['kpi', 'bar', 'line'],
    description: 'O resultado final do exercício (bottom line).',
  },
  {
    key: 'dre_ebitda',
    label: 'DRE — EBITDA',
    category: 'Financeiro',
    availableCharts: ['kpi', 'bar', 'line'],
    description: 'Lucro antes de juros, impostos, depreciação e amortização.',
  },
  {
    key: 'dre_margem_bruta',
    label: 'DRE — Margem Bruta',
    category: 'Financeiro',
    availableCharts: ['kpi', 'line'],
    description: 'Percentual de lucro após descontar os custos diretos.',
  },

  // ---------------------------------------------------------
  // 🏪 ESTOQUE
  // ---------------------------------------------------------
  {
    key: 'investimento_estoque',
    label: 'Investimento em Estoque',
    category: 'Estoque',
    availableCharts: ['kpi'],
    description: 'Valor total empatado financeiramente no estoque atual.',
  },
  {
    key: 'aging_estoque',
    label: 'Envelhecimento do Estoque',
    category: 'Estoque',
    availableCharts: ['bar', 'pie'],
    description: 'Distribuição do valor em estoque por tempo de permanência (0-30 dias, 30-90 dias, etc).',
  },
  {
    key: 'sell_through',
    label: 'Taxa de Sell-Through',
    category: 'Estoque',
    availableCharts: ['kpi'],
    description: 'Percentual do estoque recebido que foi efetivamente vendido.',
  },
  {
    key: 'gmroi',
    label: 'GMROI (Retorno do Estoque)',
    category: 'Estoque',
    availableCharts: ['kpi'],
    description: 'Retorno sobre o Investimento em Margem Bruta de Estoque.',
  },
];

export const getMetricDefinition = (key: string): MetricDefinition | undefined => {
  return METRIC_CATALOG.find((m) => m.key === key);
};
