import json
from datetime import date
from typing import List, Optional

from sqlmodel import Session, select
from sqlalchemy import func

from app.modules.purchase.models import PurchaseItem
from app.modules.sales.models import Sale
from app.modules.inventory.models import Inventory
from app.modules.sales.schemas import ProductMarginAnalysis

class MarginAnalyticsService:
    @staticmethod
    def calculate_margin_analysis(
        session: Session,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
    ) -> List[ProductMarginAnalysis]:
        """
        Cruza os dados de PurchaseItem (Custo CIF) com Sales (Preço de Venda Real).
        """
        # 1. Obter custo médio CIF por NOME de produto (baseado nas importações)
        # filtramos só itens com custo maior que zero para ter média real
        stmt_costs = (
            select(
                PurchaseItem.product_name,
                func.sum(PurchaseItem.unit_final_cost * PurchaseItem.quantity).label("total_cif"),
                func.sum(PurchaseItem.quantity).label("total_qty")
            )
            .where(PurchaseItem.unit_final_cost > 0)
            .group_by(PurchaseItem.product_name)
        )
        
        costs_result = session.execute(stmt_costs).all()
        
        # Mapeamento do custo por Nome: { "Saco de Boxe": 45.50 }
        product_costs_by_name = {}
        for row in costs_result:
            if row.total_qty and row.total_qty > 0:
                product_costs_by_name[row.product_name] = float(row.total_cif) / float(row.total_qty)

        # 2. Obter mapeamento de Inventário (Material ID -> Nome e SKU)
        # Para facilitar ligarmos o SKU das vendas com o nome de compra
        stmt_inventory = select(Inventory.sku, Inventory.product_name)
        inventory_result = session.execute(stmt_inventory).all()
        
        sku_to_name = {row.sku: row.product_name for row in inventory_result if row.sku}
        name_to_sku = {row.product_name: row.sku for row in inventory_result if row.sku}
        
        # 3. Processar Vendas Reais no período
        query = select(Sale)
        if start_date:
            query = query.where(Sale.issue_date >= start_date)
        if end_date:
            query = query.where(Sale.issue_date <= end_date)
            
        sales = session.execute(query).scalars().all()
        
        # Agregador de Vendas: { "product_name": { volume: x, revenue: y } }
        sales_agg = {}
        
        for sale in sales:
            try:
                items = json.loads(sale.items)
                for item in items:
                    sku = item.get("sku")
                    name_venda = item.get("name")
                    qty = int(item.get("quantity", 0))
                    total = float(item.get("total", 0.0))
                    
                    if qty <= 0:
                        continue
                        
                    # Tentativa de descobrir o nome padrão (o usado no PurchaseItem)
                    # 1. Pelo SKU no inventário
                    canonical_name = sku_to_name.get(sku)
                    
                    # 2. Se não achou, usa o nome da própria venda
                    if not canonical_name:
                        canonical_name = name_venda
                        
                    if not canonical_name:
                        continue
                        
                    if canonical_name not in sales_agg:
                        sales_agg[canonical_name] = {
                            "volume": 0,
                            "revenue": 0.0,
                            "sku": sku or name_to_sku.get(canonical_name)
                        }
                    
                    sales_agg[canonical_name]["volume"] += qty
                    sales_agg[canonical_name]["revenue"] += total

            except Exception as e:
                # Ignora erros de parse no JSON
                continue
                
        # 4. Cruzamento final e cálculo
        results = []
        
        for name, data in sales_agg.items():
            volume = data["volume"]
            revenue = data["revenue"]
            sku = data["sku"]
            
            if volume <= 0:
                continue
                
            avg_sale_price = revenue / volume
            
            # Buscar o custo na tabela de custos montada
            # Primeiro match exato
            avg_cif_cost = product_costs_by_name.get(name)
            
            # Se não achou, vamos procurar match parcial ignoring case
            if avg_cif_cost is None:
                for p_name, p_cost in product_costs_by_name.items():
                    if p_name.lower() in name.lower() or name.lower() in p_name.lower():
                        avg_cif_cost = p_cost
                        break
            
            # Se ainda não tem custo de importação real, usa custo 0 para evidenciar que não cruzou
            if avg_cif_cost is None:
                avg_cif_cost = 0.0
                
            margin_brl = avg_sale_price - avg_cif_cost
            margin_percent = (margin_brl / avg_sale_price) * 100 if avg_sale_price > 0 else 0.0
            total_revenue = revenue
            
            results.append(ProductMarginAnalysis(
                product_name=name,
                sku=sku,
                avg_cif_cost=round(avg_cif_cost, 2),
                avg_sale_price=round(avg_sale_price, 2),
                margin_brl=round(margin_brl, 2),
                margin_percent=round(margin_percent, 2),
                volume_sold=volume,
                total_revenue=round(total_revenue, 2),
                category_quadrant="" # A ser calculado abaixo
            ))
            
        # 5. Classificar em Quadrantes da Matriz (BCG Adaptada)
        if not results:
            return []
            
        # Calcular medianas
        sorted_by_volume = sorted(results, key=lambda x: x.volume_sold)
        median_volume = sorted_by_volume[len(sorted_by_volume)//2].volume_sold if results else 0
        
        sorted_by_margin = sorted(results, key=lambda x: x.margin_percent)
        median_margin = sorted_by_margin[len(sorted_by_margin)//2].margin_percent if results else 0.0
        
        for item in results:
            high_volume = item.volume_sold >= median_volume
            high_margin = item.margin_percent >= median_margin
            
            if high_volume and high_margin:
                item.category_quadrant = "Stars"
            elif not high_volume and high_margin:
                item.category_quadrant = "Cash Cows"
            elif high_volume and not high_margin:
                item.category_quadrant = "Question Marks"
            else:
                item.category_quadrant = "Dogs"

        # Ordenar por Receita Total por padrão
        results.sort(key=lambda x: x.total_revenue, reverse=True)
        
        return results
