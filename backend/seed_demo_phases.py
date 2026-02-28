
import asyncio
import sys
import os
from datetime import datetime, timezone, timedelta

# Ensure backend is in path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.core.database import async_session_factory
from app.modules.purchase.models import PurchaseOrder, ImportOperation, NcmTax
from app.modules.purchase import service
from app.modules.purchase.schemas import PurchaseOrderCreate, PurchaseItemCreate
from sqlalchemy import select

async def seed_demo_data():
    async with async_session_factory() as db:
        print("=" * 60)
        print("CRIANDO OPERACOES DE DEMONSTRACAO")
        print("=" * 60)
        
        # Dados das fases
        phases_data = [
            {
                "status": "negociacao",
                "operation_name": "Cotacao China - Mobiliario",
                "container_name": "CTN-NG-2024-001",
                "supplier": "Guangzhou Furniture Co.",
                "description": "Negociacao inicial com fornecedor chines para mobiliario de escritorio",
                "value_range": (150000, 250000),
                "days_ago": 5,
            },
            {
                "status": "fabricacao",
                "operation_name": "Producao Eletronicos - Shenzhen",
                "container_name": "CTN-FB-2024-002",
                "supplier": "Shenzhen Tech Electronics",
                "description": "Produtos em fase de fabricacao na fabrica de Shenzhen",
                "value_range": (300000, 450000),
                "days_ago": 15,
            },
            {
                "status": "estufagem",
                "operation_name": "Carga Brasil - Importadora ABC",
                "container_name": "CTN-ES-2024-003",
                "supplier": "Importadora ABC Ltda",
                "description": "Container sendo carregado no porto de Santos",
                "value_range": (180000, 280000),
                "days_ago": 3,
            },
            {
                "status": "embarcado",
                "operation_name": "Navio MSC - Rota Asia",
                "container_name": "CTN-EM-2024-004",
                "supplier": "Shanghai Trade Co.",
                "description": "Navio MSC Oscar partiu de Shanghai com destino a Santos",
                "value_range": (500000, 750000),
                "days_ago": 7,
            },
            {
                "status": "transito",
                "operation_name": "Transatlantico - Oceano Pacifico",
                "container_name": "CTN-TR-2024-005",
                "supplier": "Pacific Logistics",
                "description": "Em transito pelo Oceano Pacifico, chegada prevista em 12 dias",
                "value_range": (420000, 580000),
                "days_ago": 18,
            },
            {
                "status": "aduana",
                "operation_name": "Desembaraco - Receita Federal",
                "container_name": "CTN-AD-2024-006",
                "supplier": "Despachante Silva & Cia",
                "description": "Em processo de desembaraco aduaneiro no porto de Santos",
                "value_range": (350000, 480000),
                "days_ago": 25,
            },
            {
                "status": "entregue",
                "operation_name": "Entrega Final - Armazem SP",
                "container_name": "CTN-EN-2024-007",
                "supplier": "Transportadora Rapida",
                "description": "Container entregue e descarregado no armazem de Sao Paulo",
                "value_range": (280000, 390000),
                "days_ago": 32,
            },
        ]
        
        # Criar NCMs se nao existirem
        print("\nVerificando NCMs...")
        ncms = [
            {"ncm_code": "3926.90.90", "ii_rate": 0.10, "ipi_rate": 0.10, "pis_rate": 0.0365, "cofins_rate": 0.1712, "description": "Artigos de Plastico"},
            {"ncm_code": "8215.20.00", "ii_rate": 0.14, "ipi_rate": 0.10, "pis_rate": 0.0365, "cofins_rate": 0.1712, "description": "Utensilios de Mesa"},
            {"ncm_code": "6911.10.10", "ii_rate": 0.12, "ipi_rate": 0.10, "pis_rate": 0.0365, "cofins_rate": 0.1712, "description": "Louca Ceramica"},
            {"ncm_code": "8211.91.00", "ii_rate": 0.14, "ipi_rate": 0.10, "pis_rate": 0.0365, "cofins_rate": 0.1712, "description": "Facas"},
            {"ncm_code": "9403.60.00", "ii_rate": 0.20, "ipi_rate": 0.05, "pis_rate": 0.0365, "cofins_rate": 0.1712, "description": "Moveis de Madeira"},
            {"ncm_code": "8517.62.00", "ii_rate": 0.16, "ipi_rate": 0.10, "pis_rate": 0.0365, "cofins_rate": 0.1712, "description": "Equipamentos de Comunicacao"},
        ]
        
        for ncm_data in ncms:
            existing = await service.get_ncm_tax_by_code(db, ncm_data["ncm_code"])
            if not existing:
                from app.modules.purchase.schemas import NcmTaxCreate
                await service.create_ncm_tax(db, NcmTaxCreate(**ncm_data))
                print(f"  [OK] Criado NCM {ncm_data['ncm_code']}")
        
        # Produtos de exemplo por tipo
        product_templates = [
            {
                "product_name": "Garrafa Termica 500ml",
                "ncm_code": "3926.90.90",
                "quantity": 1200,
                "unit_exw": 2.50,
                "unit_fob": 2.65,
                "quantity_per_carton": 24,
                "carton_length": 0.50,
                "carton_width": 0.40,
                "carton_height": 0.30,
                "carton_gross_weight": 12.5,
                "sale_price": 45.90
            },
            {
                "product_name": "Jogo de Facas Chef 6pc",
                "ncm_code": "8211.91.00",
                "quantity": 500,
                "unit_exw": 8.00,
                "unit_fob": 8.20,
                "quantity_per_carton": 12,
                "carton_length": 0.40,
                "carton_width": 0.30,
                "carton_height": 0.25,
                "carton_gross_weight": 8.0,
                "sale_price": 129.90
            },
            {
                "product_name": "Prato Ceramica 27cm",
                "ncm_code": "6911.10.10",
                "quantity": 2000,
                "unit_exw": 1.80,
                "unit_fob": 1.95,
                "quantity_per_carton": 10,
                "carton_length": 0.30,
                "carton_width": 0.30,
                "carton_height": 0.20,
                "carton_gross_weight": 15.0,
                "sale_price": 39.90
            },
        ]
        
        # Criar operacoes e containers para cada fase
        print(f"\nCriando {len(phases_data)} operacoes de demonstracao...\n")
        
        for i, phase_data in enumerate(phases_data, 1):
            print(f"[{i}/{len(phases_data)}] {phase_data['status'].upper()}")
            
            # Criar operacao
            created_at = datetime.now(timezone.utc) - timedelta(days=phase_data['days_ago'])
            
            operation = ImportOperation(
                name=phase_data['operation_name'],
                description=phase_data['description'],
                status="planning" if phase_data['status'] in ['negociacao', 'fabricacao'] else "in_transit",
                exchange_rate=5.15,
                freight_value=3500.0,
                insurance_value=1200.0,
                thc_value=850.0,
                siscomex_value=185.0,
                freight_agent_fee=450.0,
                merchant_marine_tax=25.0,
                storage_fee=850.0,
                li_licensing_fee=120.0,
                li_emission_fee=80.0,
                pro_employment_fund=150.0,
                customs_broker_fee=1200.0,
                national_transport_cost=2500.0,
                lisa_reception_fee=65.0,
                inspection_fee=200.0,
                advisory_fee=500.0,
                icms_fixed_cost=17.0,
                created_at=created_at,
                updated_at=created_at
            )
            
            db.add(operation)
            await db.commit()
            await db.refresh(operation)
            print(f"  [OK] Operacao: {operation.name}")
            
            # Criar container (PurchaseOrder)
            order = PurchaseOrder(
                name=phase_data['container_name'],
                description=phase_data['description'],
                status=phase_data['status'],
                supplier=phase_data['supplier'],
                exchange_rate=5.15,
                operation_id=operation.id,
                created_at=created_at,
                updated_at=created_at,
                total_products_value=0.0,
                total_freight=0.0,
                total_insurance=0.0,
                total_cif=0.0,
                total_ii=0.0,
                total_ipi=0.0,
                total_pis=0.0,
                total_cofins=0.0,
                total_siscomex=0.0,
                total_di_taxes=0.0,
                total_handling=0.0,
                total_import_cost=0.0,
                final_total_cost=0.0
            )
            
            db.add(order)
            await db.commit()
            await db.refresh(order)
            print(f"  [OK] Container: {order.name}")
            
            # Adicionar 2-3 produtos
            num_products = min(len(product_templates), 3)
            for j, item_template in enumerate(product_templates[:num_products]):
                # Ajustar quantidade baseada na fase
                item_data = {**item_template}
                if phase_data['status'] == 'negociacao':
                    item_data['quantity'] = int(item_data['quantity'] * 0.5)  # Menos itens em negociacao
                elif phase_data['status'] == 'entregue':
                    item_data['quantity'] = int(item_data['quantity'] * 1.2)  # Mais itens entregues
                
                await service.create_purchase_item(db, PurchaseItemCreate(order_id=order.id, **item_data))
            
            print(f"  [OK] {num_products} produtos adicionados")
            
            # Recalcular order
            await service.recalculate_order(db, order.id)
            await db.refresh(order)
            
            # Atualizar valores ficticios para ficarem na faixa desejada
            min_val, max_val = phase_data['value_range']
            order.final_total_cost = min_val + (max_val - min_val) * 0.6  # Valor intermediario
            order.total_cif = order.final_total_cost * 0.85
            await db.commit()
            
            print(f"  [OK] Valor: R$ {order.final_total_cost:,.0f}\n")
        
        print("=" * 60)
        print("DADOS DE DEMONSTRACAO CRIADOS COM SUCESSO!")
        print("=" * 60)
        print(f"\nTotal de operacoes criadas: {len(phases_data)}")
        print("\nFases criadas:")
        for phase in phases_data:
            print(f"  - {phase['status']}: {phase['container_name']}")
        print("\nAcesse http://localhost:3000/purchases para visualizar!")

if __name__ == "__main__":
    asyncio.run(seed_demo_data())
