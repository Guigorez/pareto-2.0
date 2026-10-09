export type SalesMetricType = 'revenue' | 'orders' | 'ticket' | 'freight';

export type ViewLevelType = 'estados' | 'regioes' | 'cidades';

export interface StateSalesMetric {
  uf: string;
  name: string;
  region: 'Norte' | 'Nordeste' | 'Centro-Oeste' | 'Sudeste' | 'Sul' | 'Exterior';
  ibgeCode: string;
  revenue: number;
  orders: number;
  avgTicket: number;
  avgFreight: number;
  freightShare: number;
  sharePercent: number;
  rank: number;
  growthPercent?: number;
  topChannel?: string;
  topCity?: string;
  cities?: {
    name: string;
    revenue: number;
    orders: number;
    sharePercent: number;
  }[];
}

export interface RegionSalesMetric {
  regionName: 'Norte' | 'Nordeste' | 'Centro-Oeste' | 'Sudeste' | 'Sul' | 'Exterior';
  revenue: number;
  orders: number;
  avgTicket: number;
  avgFreight: number;
  freightShare: number;
  sharePercent: number;
  statesCount: number;
  states: string[];
  color: string;
}

export interface TimelineCheckpoint {
  timeLabel: string;
  timestamp: string;
  formattedDate: string;
  nationalRevenue: number;
  nationalOrders: number;
  stateRevenues: Record<string, number>;
  regionRevenues: Record<string, number>;
}

export interface SmartInsight {
  id: string;
  type: 'leader' | 'growth' | 'ticket' | 'logistics' | 'opportunity';
  title: string;
  description: string;
  badge?: string;
}

export interface RegionalSalesState {
  metrics: {
    totalRevenue: number;
    totalOrders: number;
    avgTicket: number;
    avgFreight: number;
    activeStatesCount: number;
    growthPercent: number;
  };
  stateMap: Record<string, StateSalesMetric>;
  statesList: StateSalesMetric[];
  regionsList: RegionSalesMetric[];
  timeline: TimelineCheckpoint[];
  insights: SmartInsight[];
  isLoading: boolean;
  isUpdating: boolean;
}
