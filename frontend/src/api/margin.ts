const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'

export interface ProductMarginAnalysis {
    product_name: string
    sku?: string
    avg_cif_cost: number
    avg_sale_price: number
    margin_brl: number
    margin_percent: number
    volume_sold: number
    total_revenue: number
    category_quadrant: string
}

export async function fetchMarginAnalysis(
    startDate?: string,
    endDate?: string
): Promise<ProductMarginAnalysis[]> {
    const params = new URLSearchParams()
    if (startDate) params.append('start_date', startDate)
    if (endDate) params.append('end_date', endDate)

    const url = `${API_URL}/sales/margin-analysis${params.toString() ? `?${params.toString()}` : ''}`

    const response = await fetch(url, {
        headers: {
            'Content-Type': 'application/json',
        },
        credentials: 'include',
        cache: 'no-store'
    })

    if (!response.ok) {
        throw new Error('Falha ao buscar análise de margem real')
    }

    return response.json()
}
