"use client";

import { Package, Truck, Clock } from "lucide-react";
import { InventoryItem } from "@/types/inventory";
import { useProductProfileCatalog } from "@/hooks/use-product-profile";
import { useSearchParams } from "next/navigation";
import { useProductChannelStats } from "@/hooks/use-sales";

interface ProductDetailSidebarProps {
  product?: InventoryItem | null;
}

export function ProductDetailSidebar({ product }: ProductDetailSidebarProps) {
  const searchParams = useSearchParams();
  const startDateStr = searchParams.get('start_date');
  const endDateStr = searchParams.get('end_date');
  const startDate = startDateStr ? new Date(startDateStr) : undefined;
  const endDate = endDateStr ? new Date(endDateStr) : undefined;

  // Fetch profile to get image_url based on selected product SKU
  const { data: profiles } = useProductProfileCatalog(product?.sku, true);
  const profile = profiles?.find((p) => p.product_sku === product?.sku) || profiles?.[0];
  const imageUrl = profile?.image_url;

  // Fetch channel stats to get total orders count
  const { data: channelStats } = useProductChannelStats(product?.sku || "", startDate, endDate);
  const totalOrders = channelStats?.reduce((acc, curr) => acc + curr.orders_count, 0) || 0;
  const totalItemsSold = channelStats?.reduce((acc, curr) => acc + curr.items_sold, 0) || 0;

  const daysDiff = startDate && endDate 
    ? Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)))
    : 30;
  const dailySales = totalItemsSold / daysDiff;
  const stockDays = Math.round((product?.quantity || 0) / (dailySales || 1));

  if (!product) return null;

  return (
    <div className="flex flex-col h-full bg-white border border-slate-200">
      {/* Header */}
      <div className="p-4 border-b border-slate-100 bg-slate-50/50">
        <h2 className="font-bold text-slate-900 tracking-tight flex items-center justify-between">
          <span>Informações do Produto</span>
        </h2>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-6 items-center">
        {/* Topo: Imagem e Nome */}
        <div className="w-full flex flex-col items-center gap-4 pb-6 border-b border-slate-100">
          <div className="relative w-full aspect-square max-w-[200px] bg-slate-50 rounded-lg border border-slate-100 flex items-center justify-center p-4 overflow-hidden">
            {imageUrl ? (
              <img src={imageUrl} alt={product.product_name} className="w-full h-full object-contain" />
            ) : (
              <div className="text-slate-400 flex flex-col items-center gap-2">
                <Package className="h-12 w-12 stroke-1" />
                <span className="text-xs font-medium text-center">Imagem do Produto</span>
              </div>
            )}
          </div>
          
          <div className="text-center mt-2">
            <h3 className="font-bold text-slate-900 text-lg leading-tight">{product.product_name}</h3>
            <p className="font-mono text-xs text-slate-500 mt-1">SKU: {product.sku || "N/A"}</p>
          </div>
        </div>

        {/* Base: KPIs e Estoque Full */}
        <div className="w-full flex flex-col gap-6">
          {/* Métricas Principais */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-slate-500 mb-1">
                <Package className="h-3 w-3" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Estoque Padrão</span>
              </div>
              <span className="text-lg font-bold text-slate-900 leading-none">{new Intl.NumberFormat('pt-BR').format(product.quantity)}</span>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-slate-500 mb-1">
                <Clock className="h-3 w-3" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Tempo de estoque</span>
              </div>
              <span className="text-lg font-bold text-slate-900 leading-none">{stockDays} Dias</span>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-slate-500 mb-1">
                <Truck className="h-3 w-3" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Pedido + Fulls</span>
              </div>
              <span className="text-lg font-bold text-slate-900 leading-none">{new Intl.NumberFormat('pt-BR').format(product.reserved || 0)}</span>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-slate-500 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider">Qtd. Pedidos</span>
              </div>
              <span className="text-lg font-bold text-slate-900 leading-none">{new Intl.NumberFormat('pt-BR').format(totalOrders)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
