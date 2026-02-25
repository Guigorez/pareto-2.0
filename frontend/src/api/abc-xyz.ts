const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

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
    const url = `${API_URL}/inventory/abc-xyz-analysis?months=${months}`;

    const response = await fetch(url, {
        headers: {
            "Content-Type": "application/json",
        },
        credentials: "include",
        cache: 'no-store'
    });

    if (!response.ok) {
        throw new Error("Falha ao buscar análise ABC/XYZ");
    }

    return response.json();
}
