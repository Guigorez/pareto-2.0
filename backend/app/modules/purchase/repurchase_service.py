"""
Service to calculate automatic repurchase recommendations.
Crosses Forecast Demand (30 days) with Current Inventory and Average CIF Cost.
"""
from typing import List, Dict, Any, Optional
from datetime import date
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.modules.forecasting.service import _list_skus_with_sales, get_sku_forecast
from app.modules.inventory.models import Inventory
from app.modules.purchase.models import PurchaseItem

async def calculate_repurchase_suggestions(
    db: AsyncSession,
    min_urgency: Optional[str] = None
) -> List[Dict[str, Any]]:
    """
    Scans all SKUs with sales, calculates the gap between 30-day forecast and current stock.
    Suggests a repurchase quantity (gap + 20% margin) and estimates the cost using average CIF.
    """
    
    # 1. Obter Custo CIF Médio por SKU (das importações)
    # Procuramos pelo latest CIF cost ou average CIF cost.
    # Como purchase_item tem product_name e ncm_code, cruzaremos pelo product_name preferencialmente.
    stmt_costs = (
        select(
            PurchaseItem.product_name,
            func.avg(PurchaseItem.unit_final_cost).label("avg_cif")
        )
        .where(PurchaseItem.unit_final_cost > 0)
        .group_by(PurchaseItem.product_name)
    )
    costs_result = await db.execute(stmt_costs)
    cif_cost_map = {row.product_name: float(row.avg_cif) for row in costs_result.all()}

    # 2. Listar os SKUs que possuem histórico de vendas
    skus = await _list_skus_with_sales(db, limit=1000)
    
    suggestions = []

    for sku in skus:
        # Pular skus vazios
        if not sku or sku.strip() == "":
            continue

        try:
            # 3. Obter Forecast do SKU (já inclui current_stock e stockout calculations)
            forecast_data = await get_sku_forecast(sku, db)
            
            if "error" in forecast_data:
                continue

            current_stock = forecast_data.get("current_stock", 0.0)
            forecast_30d = forecast_data.get("totals", {}).get("forecast_30d", 0.0)
            
            # 4. Calcular o GAP (Falta de estoque)
            # Consideramos que o current_stock já foi descontado o reserved (isso depende do get_current_stock, vamos assumir o que vem do forecast)
            # No forecasting/service.py: current_stock = info.quantity - info.reserved
            
            gap = forecast_30d - current_stock
            
            # Só sugere recompra se houver gap ou se for muito próximo
            if gap > 0:
                # Sugere o GAP + 20% de margem de segurança
                suggested_qty = int(gap * 1.2)
                
                # Para saber o product_name exato do Inventory
                stmt_inv = select(Inventory.product_name).where(Inventory.sku == sku)
                inv_res = await db.execute(stmt_inv)
                product_name_row = inv_res.first()
                product_name = product_name_row[0] if product_name_row else sku
                
                # Tentar achar o custo CIF
                # Primeiro por NOME exato
                avg_cif = cif_cost_map.get(product_name, 0.0)
                
                # Se não achar por nome exato, faz um fuzzy match simples? 
                # (Para simplificar, vamos deixar como 0.0 se não achar, ou usar um default pra não zerar o custo, mas 0 indica "custo desconhecido")
                
                estimated_cost = suggested_qty * avg_cif
                
                # Urgência baseada no stockout
                stockout = forecast_data.get("stockout", {})
                days_to_stockout = stockout.get("days_until_stockout", 999)
                
                if days_to_stockout is not None and days_to_stockout <= 15:
                    urgency = "Crítico"
                elif days_to_stockout is not None and days_to_stockout <= 30:
                    urgency = "Atenção"
                else:
                    urgency = "Planejável"
                    
                # Filtro de urgência: se o usuário pediu 'Crítico', mostra só 'Crítico'.
                # Se pediu 'Atenção', mostra 'Crítico' e 'Atenção'.
                if min_urgency:
                    if min_urgency == "Crítico" and urgency != "Crítico":
                        continue
                    if min_urgency == "Atenção" and urgency not in ["Crítico", "Atenção"]:
                        continue
                    if min_urgency == "Planejável" and urgency != "Planejável":
                        continue

                suggestions.append({
                    "sku": sku,
                    "product_name": product_name,
                    "current_stock": round(current_stock, 1),
                    "forecast_30d": round(forecast_30d, 1),
                    "gap": round(gap, 1),
                    "suggested_quantity": suggested_qty,
                    "avg_cif_cost": round(avg_cif, 2),
                    "estimated_cost": round(estimated_cost, 2),
                    "days_until_stockout": days_to_stockout,
                    "urgency": urgency
                })

        except Exception as e:
            # Em caso de erro num SKU específico, logar e continuar
            print(f"Erro calculando recompra para {sku}: {str(e)}")
            continue

    # Ordernar por Urgência (Crítico primeiro) e depois por Custo Estimado (maiores volumes $)
    urgency_order = {"Crítico": 1, "Atenção": 2, "Planejável": 3}
    suggestions.sort(key=lambda x: (urgency_order.get(x["urgency"], 4), -x["estimated_cost"]))

    return suggestions
