import math
from collections import defaultdict
from datetime import date, timedelta

from sqlmodel import Session, select

from app.modules.inventory.models import Inventory
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.models import Sale


class ABCXYZService:
    @staticmethod
    def calculate_abc_xyz(session: Session, months: int = 6, company_id: int = None):
        """
        Calcula a classificação ABC (por receita) e XYZ (por variabilidade) dos produtos.
        """
        if company_id is None:
             raise ValueError("company_id is required for ABC/XYZ analysis")

        # 1. Datas de referência
        end_date = date.today()
        start_date = end_date - timedelta(days=months * 30)
        
        # 2. Buscar vendas e estoque
        query_sales = select(Sale).where(Sale.company_id == company_id, Sale.issue_date >= start_date)
        sales = session.exec(query_sales).all()
        
        inventory_items = session.exec(select(Inventory).where(Inventory.company_id == company_id)).all()

        inventory_dict = {}
        for item in inventory_items:
            inventory_dict[str(item.material_id)] = item
            if item.product_name:
                inventory_dict[item.product_name.strip()] = item

        # Hidden products filter
        from app.modules.inventory.hidden_filter import get_hidden_material_ids
        _hidden_ids = get_hidden_material_ids(session, company_id)

        # 3. Agregação de Receita e Séries Semanais
        # Estrutura: { item_key: { "revenue": 0.0, "weekly_sales": { week_index: qty } } }
        product_data = defaultdict(lambda: {
            "name": "",
            "revenue": 0.0,
            "weekly_sales": defaultdict(float),
            "total_qty": 0
        })
        
        # Bulk-fetch SaleItem rows
        sale_ids = [s.id for s in sales if s.id is not None]
        sale_items_map = AnalyticsService._get_sale_items_map(session, sale_ids, company_id)

        for sale in sales:
            # Calcular índice da semana relativo ao start_date
            days_diff = (sale.issue_date - start_date).days
            week_index = days_diff // 7
            
            sale_item_rows = sale_items_map.get(sale.id or 0, [])
            use_raw = not sale_item_rows
            rows_to_iter = AnalyticsService._parse_sale_items(sale) if use_raw else sale_item_rows
            
            for item in rows_to_iter:
                if use_raw:
                    sku = str(item.get("code") or "").strip()
                    name = (item.get("name") or "Produto Desconhecido").strip()
                    revenue = float(item.get("total") or 0) or (float(item.get("price") or 0) * float(item.get("quantity") or 0))
                    qty = float(item.get("quantity") or 0)
                else:
                    sku = str(item.code or "").strip()
                    name = (item.name or "Produto Desconhecido").strip()
                    revenue = float(item.price or 0) * float(item.quantity or 0)
                    qty = float(item.quantity or 0)

                key = sku if sku else name

                # Skip hidden products
                if key in _hidden_ids:
                    continue
                
                stats = product_data[key]
                if not stats["name"]:
                    stats["name"] = name
                
                stats["revenue"] += revenue
                stats["total_qty"] += qty
                stats["weekly_sales"][week_index] += qty
                
        # 4. Cálculo ABC (Por Receita)
        sorted_by_revenue = sorted(
            product_data.items(), 
            key=lambda x: x[1]["revenue"], 
            reverse=True
        )
        
        total_revenue = sum(d["revenue"] for d in product_data.values())
        accumulated_revenue = 0.0
        
        # 5. Cálculo XYZ (Por Coeficiente de Variação)
        # Total de semanas no período
        total_weeks = (end_date - start_date).days // 7 + 1
        
        results = []
        for key, stats in sorted_by_revenue:
            # ABC
            accumulated_revenue += stats["revenue"]
            share = accumulated_revenue / total_revenue if total_revenue > 0 else 1.0
            
            if share <= 0.80:
                abc = "A"
            elif share <= 0.95:
                abc = "B"
            else:
                abc = "C"
                
            # XYZ - Cálculo de variabilidade semanal
            weekly_volumes = [stats["weekly_sales"][w] for w in range(total_weeks)]
            
            # Coeficiente de Variação (CV)
            avg = sum(weekly_volumes) / len(weekly_volumes)
            if avg > 0:
                variance = sum((x - avg) ** 2 for x in weekly_volumes) / len(weekly_volumes)
                std_dev = math.sqrt(variance)
                cv = (std_dev / avg) * 100
            else:
                cv = 999.0 # Max variability for items with no sales in period (though here they have some)
                
            if cv < 50:
                xyz = "X"
            elif cv < 100:
                xyz = "Y"
            else:
                xyz = "Z"
                
            # Buscar dados de inventário
            inv_item = inventory_dict.get(key)
            stock_qty = inv_item.quantity if inv_item else 0
            stock_value = stock_qty * (inv_item.cost_price if inv_item else 0)
            
            # Recomendação Estratégica
            strategy = ABCXYZService._get_strategy(abc, xyz)
            
            results.append({
                "sku": key,
                "name": stats["name"],
                "revenue": round(stats["revenue"], 2),
                "revenue_share": round((stats["revenue"] / total_revenue * 100), 2) if total_revenue > 0 else 0,
                "avg_weekly_qty": round(avg, 2),
                "cv_percentage": round(cv, 1),
                "abc": abc,
                "xyz": xyz,
                "stock_qty": stock_qty,
                "stock_value": round(stock_value, 2),
                "strategy": strategy
            })
            
        return results

    @staticmethod
    def _get_strategy(abc: str, xyz: str) -> str:
        strategies = {
            "AX": "Estoque alto, recompra automática",
            "AY": "Estoque médio, monitorar quinzenal",
            "AZ": "Estoque sob demanda com buffer de segurança",
            "BX": "Estoque médio, recompra periódica",
            "BY": "Revisar quinzenalmente",
            "BZ": "Estoque sob demanda",
            "CX": "Estoque mínimo",
            "CY": "Estoque sob demanda",
            "CZ": "Avaliar descontinuação (baixo giro e errático)"
        }
        return strategies.get(f"{abc}{xyz}", "Sem estratégia definida")
