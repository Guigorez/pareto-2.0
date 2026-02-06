from app.modules.sales.schemas import (
    ChannelPerformance,
    DashboardKPIs,
    DashboardResponse,
)


class SalesAnalyticsService:
    @staticmethod
    def get_dashboard_metrics(
        sales_data: list, top_products_data: list = None
    ) -> DashboardResponse:
        """
        Recebe lista de vendas (para KPIs e Gráficos) e lista de Top Produtos (já agregada).
        """
        # 1. Verificar se há dados
        if not sales_data and not top_products_data:
            return DashboardResponse(
                kpis=DashboardKPIs(
                    total_revenue=0.0,
                    total_orders=0,
                    average_ticket=0.0,
                    average_cost=0.0,
                    gross_margin_percent=0.0,
                ),
                top_products=[],
                channel_performance=[],
            )

        # 2. Calcular KPIs Gerais
        total_revenue = sum(sale.total_value for sale in sales_data)
        # Nota: Por enquanto não temos custo real na query do repository, assumindo 0 ou estimativa se necessário.
        # Para evitar erros, vamos zerar custo se não tiver atributo (SaleBase atual não tem cost na query simplificada)
        total_cost = 0.0

        total_orders = len(sales_data)
        average_ticket = total_revenue / total_orders if total_orders > 0 else 0
        average_cost = total_cost / total_orders if total_orders > 0 else 0

        gross_margin = 0.0
        if total_revenue > 0:
            gross_margin = ((total_revenue - total_cost) / total_revenue) * 100

        kpis = DashboardKPIs(
            total_revenue=round(total_revenue, 2),
            total_orders=total_orders,
            average_ticket=round(average_ticket, 2),
            average_cost=round(average_cost, 2),
            gross_margin_percent=round(gross_margin, 2),
        )

        # 3. Top Produtos (Convert Dict to Schema)
        top_products = []
        if top_products_data:
            from app.modules.sales.schemas import ProductPerformance

            for p in top_products_data:
                top_products.append(
                    ProductPerformance(
                        product_name=p["product_name"],
                        orders_count=p["orders_count"],
                        items_sold=p["items_sold"],
                        total_revenue=p["total_revenue"],
                        margin_percent=p["margin_percent"],
                    )
                )

        # 4. Performance por Canal
        channels_map = {}
        for sale in sales_data:
            # Limpar nome do marketplace (Remover sufixo redundante)
            # Limpar nome do marketplace (Remover sufixo redundante)
            c_name = sale.channel.replace(" ANIMO SHOP", "").strip()
            if c_name not in channels_map:
                channels_map[c_name] = {"revenue": 0.0, "volume": 0}
            channels_map[c_name]["revenue"] += sale.total_value
            channels_map[c_name]["volume"] += getattr(sale, "items_count", 1) # Fallback to 1 if items_count unknown

        sorted_channels = sorted(channels_map.items(), key=lambda x: x[1]["revenue"], reverse=True)

        channel_performance = []
        for c_name, data in sorted_channels:
            c_revenue = data["revenue"]
            c_volume = data["volume"]
            share = (c_revenue / total_revenue) * 100 if total_revenue > 0 else 0
            channel_performance.append(
                ChannelPerformance(
                    channel_name=c_name,
                    revenue=round(c_revenue, 2),
                    volume=c_volume,
                    share_percent=round(share, 2),
                )
            )

        return DashboardResponse(
            kpis=kpis,
            top_products=top_products,
            channel_performance=channel_performance,
        )
