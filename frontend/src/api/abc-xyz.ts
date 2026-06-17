import api from "@/services/api";

export interface ABCXYZProduct {
    sku: string
    name: string
    revenue: number
    revenue_share: number
    avg_weekly_qty: number
    cv_percentage: number
    abc: 'A' | 'B' | 'C'
    xyz: 'X' | 'Y' | 'Z'
    stock_qty: number
    stock_value: number
    strategy: string
}

export const fetchABCXYZAnalysis = async (months: number = 6): Promise<ABCXYZProduct[]> => {
    const response = await api.get(`/inventory/abc-xyz-analysis?months=${months}`);
    return response.data;
}
