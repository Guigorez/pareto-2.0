export interface MockInventoryProduct {
    id: string;
    sku: string;
    name: string;
    imageUrl: string;
    stock: number;
    reserved: number;
    leadTime: number; // in days
    coverageDays: number; // in days
    costPrice: number;
    sellPrice: number;
    marginPercent: number;
    abcClass: 'A' | 'B' | 'C';
    xyzClass: 'X' | 'Y' | 'Z';
    status: 'Healthy' | 'Overstock' | 'Out of Stock' | 'Reorder';
    monthlySales: number;
    velocity: number; // units per day
}

export const formatBRL = (value: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
};

export const MOCK_INVENTORY_TOTALS = {
    totalValue: 1450000, // Total inventory value
    totalItems: 12500, // Total units in stock
    healthyPercent: 65,
    overstockPercent: 20,
    reorderPercent: 10,
    outOfStockPercent: 5,
};

export const MOCK_INVENTORY_PRODUCTS: MockInventoryProduct[] = [
    {
        id: "p1",
        sku: "SKU-AIRF-001",
        name: "Air Fryer 4.5L Analógica RA430M",
        imageUrl: "https://images.unsplash.com/photo-1626806819282-2c1dc01a5e0c?q=80&w=200&auto=format&fit=crop",
        stock: 45,
        reserved: 12,
        leadTime: 30,
        coverageDays: 14,
        costPrice: 150.00,
        sellPrice: 299.90,
        marginPercent: 49.9,
        abcClass: 'A',
        xyzClass: 'X',
        status: 'Reorder',
        monthlySales: 120,
        velocity: 4,
    },
    {
        id: "p2",
        sku: "SKU-SMART-002",
        name: "Smartphone X Pro 256GB",
        imageUrl: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?q=80&w=200&auto=format&fit=crop",
        stock: 250,
        reserved: 5,
        leadTime: 45,
        coverageDays: 90,
        costPrice: 2000.00,
        sellPrice: 3500.00,
        marginPercent: 42.8,
        abcClass: 'A',
        xyzClass: 'Y',
        status: 'Overstock',
        monthlySales: 80,
        velocity: 2.6,
    },
    {
        id: "p3",
        sku: "SKU-HEAD-003",
        name: "Headphone Bluetooth Noise Cancelling",
        imageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?q=80&w=200&auto=format&fit=crop",
        stock: 0,
        reserved: 10, // Backorders
        leadTime: 20,
        coverageDays: 0,
        costPrice: 80.00,
        sellPrice: 199.90,
        marginPercent: 59.9,
        abcClass: 'B',
        xyzClass: 'X',
        status: 'Out of Stock',
        monthlySales: 300,
        velocity: 10,
    },
    {
        id: "p4",
        sku: "SKU-CASE-004",
        name: "Capa Protetora Silicone Transparente",
        imageUrl: "https://images.unsplash.com/photo-1603313011101-320f26a4f6f6?q=80&w=200&auto=format&fit=crop",
        stock: 1200,
        reserved: 50,
        leadTime: 10,
        coverageDays: 45,
        costPrice: 5.00,
        sellPrice: 29.90,
        marginPercent: 83.2,
        abcClass: 'C',
        xyzClass: 'Z',
        status: 'Healthy',
        monthlySales: 800,
        velocity: 26.6,
    }
];

export const MOCK_STOCK_TREND = [
    { date: "01/06", stock: 120, sales: 5 },
    { date: "02/06", stock: 115, sales: 8 },
    { date: "03/06", stock: 107, sales: 12 },
    { date: "04/06", stock: 95, sales: 6 },
    { date: "05/06", stock: 89, sales: 4 },
    { date: "06/06", stock: 85, sales: 9 },
    { date: "07/06", stock: 76, sales: 15 },
    { date: "08/06", stock: 61, sales: 3 },
    { date: "09/06", stock: 58, sales: 5 },
    { date: "10/06", stock: 53, sales: 8 },
    { date: "11/06", stock: 45, sales: 0 },
];
