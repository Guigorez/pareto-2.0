"""
Pareto Agent Tools — CLI Centralizado.
Hub único para gerenciar Operações e Produtos de importação.

Uso:
    python cadastro_produtos_cli.py

Dados são salvos automaticamente em 'dados_operacoes.json'.
"""

import json
import os
import sys
from copy import deepcopy

from motor_de_calculo import Operation, ProductResult, calculate_products


# =============================================================================
# CONSTANTES DE UI
# =============================================================================
SEP = "=" * 70
THIN = "-" * 70
DATA_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dados_operacoes.json")

STATUS_LABELS = {
    "planning": "📋 Planejamento",
    "active": "🟢 Ativa",
    "completed": "✅ Concluída",
}


# =============================================================================
# PERSISTÊNCIA LOCAL (JSON)
# =============================================================================
def load_data() -> dict:
    """Carrega operações salvas do disco."""
    if os.path.exists(DATA_FILE):
        with open(DATA_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"operations": []}


def save_data(data: dict):
    """Salva operações no disco."""
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


# =============================================================================
# HELPERS DE INPUT
# =============================================================================
def clear():
    os.system("cls" if os.name == "nt" else "clear")


def ask_float(prompt: str, default: float = 0.0) -> float:
    raw = input(f"  {prompt} [{default}]: ").strip()
    if not raw:
        return default
    try:
        return float(raw.replace(",", "."))
    except ValueError:
        print("    ⚠ Valor inválido, usando default.")
        return default


def ask_int(prompt: str, default: int = 0) -> int:
    raw = input(f"  {prompt} [{default}]: ").strip()
    if not raw:
        return default
    try:
        return int(raw)
    except ValueError:
        print("    ⚠ Valor inválido, usando default.")
        return default


def ask_str(prompt: str, default: str = "") -> str:
    raw = input(f"  {prompt} [{default}]: ").strip()
    return raw if raw else default


def pause():
    input("\n  Pressione Enter para continuar...")


def dict_to_operation(d: dict) -> Operation:
    """Converte dict salvo em dataclass Operation."""
    return Operation(
        name=d.get("name", "Sem Nome"),
        exchange_rate=d.get("exchange_rate", 5.80),
        freight_value_usd=d.get("freight_value_usd", 0.0),
        insurance_value_usd=d.get("insurance_value_usd", 0.0),
        thc_value=d.get("thc_value", 0.0),
        siscomex_value=d.get("siscomex_value", 0.0),
        freight_agent_fee=d.get("freight_agent_fee", 0.0),
        storage_fee=d.get("storage_fee", 0.0),
        li_licensing_fee=d.get("li_licensing_fee", 0.0),
        li_emission_fee=d.get("li_emission_fee", 0.0),
        pro_employment_fund=d.get("pro_employment_fund", 0.0),
        customs_broker_fee=d.get("customs_broker_fee", 0.0),
        lisa_reception_fee=d.get("lisa_reception_fee", 0.0),
        inspection_fee_usd=d.get("inspection_fee_usd", 0.0),
        advisory_fee=d.get("advisory_fee", 0.0),
        icms_fixed_percent=d.get("icms_fixed_percent", 4.0),
    )


# =============================================================================
# MENU PRINCIPAL — OPERAÇÕES
# =============================================================================
def main():
    clear()
    data = load_data()

    while True:
        ops = data["operations"]

        print(f"\n{SEP}")
        print("  🚢 PARETO AGENT TOOLS — Calculadora de Importação")
        print(SEP)
        print(f"\n  📦 Operações cadastradas: {len(ops)}")
        print(THIN)

        if ops:
            for i, op in enumerate(ops):
                status = STATUS_LABELS.get(op.get("status", "planning"), "❔")
                n_products = len(op.get("products", []))
                print(f"  [{i + 1}] {op['name']}  |  {status}  |  {n_products} produto(s)  |  R$ {op['exchange_rate']:.2f}")
        else:
            print("  (nenhuma operação cadastrada)")

        print(THIN)
        print("  [N] Nova Operação")
        if ops:
            print("  [E] Editar Operação (número)")
            print("  [D] Deletar Operação (número)")
        print("  [0] Sair")

        choice = input("\n  Opção: ").strip().upper()

        if choice == "0":
            save_data(data)
            print("\n  💾 Dados salvos. 👋 Até mais!")
            sys.exit(0)

        elif choice == "N":
            new_op = collect_operation()
            data["operations"].append(new_op)
            save_data(data)
            print(f"\n  ✅ Operação '{new_op['name']}' criada!")
            pause()

        elif choice == "E" and ops:
            idx = ask_int("Número da operação para editar", 1) - 1
            if 0 <= idx < len(ops):
                operation_menu(data, idx)
            else:
                print("  ⚠ Número inválido.")
                pause()

        elif choice == "D" and ops:
            idx = ask_int("Número da operação para deletar", 1) - 1
            if 0 <= idx < len(ops):
                name = ops[idx]["name"]
                confirm = input(f"  ⚠ Deletar '{name}'? (s/n): ").strip().lower()
                if confirm == "s":
                    ops.pop(idx)
                    save_data(data)
                    print(f"  🗑️ Operação '{name}' deletada.")
            else:
                print("  ⚠ Número inválido.")
            pause()

        elif choice.isdigit() and ops:
            idx = int(choice) - 1
            if 0 <= idx < len(ops):
                operation_menu(data, idx)
            else:
                print("  ⚠ Número inválido.")
                pause()

        else:
            print("  ⚠ Opção inválida.")
            pause()

        clear()


# =============================================================================
# COLETA DE DADOS — OPERAÇÃO
# =============================================================================
def collect_operation() -> dict:
    """Coleta os dados de uma nova operação via terminal."""
    print(f"\n{SEP}")
    print("  🏭 NOVA OPERAÇÃO")
    print(SEP)

    name = ask_str("Nome da Operação", "Operação Nova")
    exchange = ask_float("Câmbio USD → BRL", 5.80)

    print(f"\n  🌊 Custos Internacionais (USD)")
    freight = ask_float("Frete Marítimo (USD)", 2800.0)
    insurance = ask_float("Seguro Internacional (USD)", 150.0)

    print(f"\n  🏗️ Custos Nacionais (BRL)")
    thc = ask_float("Capatazia / THC", 1200.0)
    siscomex = ask_float("Taxa Siscomex (0 = auto)", 0.0)

    print(f"\n  📋 Custos de Nacionalização (BRL)")
    freight_agent = ask_float("Agente de Carga", 350.0)
    storage = ask_float("Armazenagem", 200.0)
    li_licensing = ask_float("Anuência L.I.", 0.0)
    li_emission = ask_float("Taxa Emissão L.I.", 0.0)
    pro_employment = ask_float("Fundo pró-emprego", 0.0)
    customs_broker = ask_float("Despacho Aduaneiro", 1500.0)
    lisa = ask_float("Recebimento Lisa", 0.0)
    advisory = ask_float("Assessoria", 0.0)

    print(f"\n  🔍 Outros")
    inspection = ask_float("Inspeção (USD)", 0.0)
    icms_pct = ask_float("ICMS da Operação (%)", 4.0)

    return {
        "name": name, "status": "planning", "exchange_rate": exchange,
        "freight_value_usd": freight, "insurance_value_usd": insurance,
        "thc_value": thc, "siscomex_value": siscomex,
        "freight_agent_fee": freight_agent, "storage_fee": storage,
        "li_licensing_fee": li_licensing, "li_emission_fee": li_emission,
        "pro_employment_fund": pro_employment, "customs_broker_fee": customs_broker,
        "lisa_reception_fee": lisa, "inspection_fee_usd": inspection,
        "advisory_fee": advisory, "icms_fixed_percent": icms_pct,
        "products": [],
    }


# =============================================================================
# MENU DA OPERAÇÃO — PRODUTOS
# =============================================================================
def operation_menu(data: dict, op_idx: int):
    """Menu interno de uma operação específica."""
    while True:
        op = data["operations"][op_idx]
        products = op.get("products", [])
        status = STATUS_LABELS.get(op.get("status", "planning"), "❔")

        clear()
        print(f"\n{SEP}")
        print(f"  🏭 {op['name']}  |  {status}")
        print(f"  Câmbio: R$ {op['exchange_rate']:.4f}  |  Frete: USD {op['freight_value_usd']:.2f}  |  ICMS: {op['icms_fixed_percent']:.1f}%")
        print(SEP)

        if products:
            print(f"\n  📦 Produtos ({len(products)}):")
            print(THIN)
            for i, p in enumerate(products):
                print(f"  [{i + 1}] {p['product_name']:<30} QTT: {p['quantity']}  |  FOB: USD {p['unit_fob']:.2f}  |  Venda: R$ {p.get('sale_price', 0):.2f}")
            print(THIN)
        else:
            print(f"\n  (nenhum produto cadastrado)")

        print(f"\n  [1] Adicionar Produto")
        if products:
            print(f"  [2] Calcular Margens")
            print(f"  [3] Remover Produto")
            print(f"  [4] Exportar JSON")
        print(f"  [5] Editar Premissas da Operação")
        print(f"  [6] Alterar Status da Operação")
        print(f"  [0] ← Voltar ao Menu Principal")

        choice = input("\n  Opção: ").strip()

        if choice == "0":
            return

        elif choice == "1":
            p = collect_product()
            op.setdefault("products", []).append(p)
            save_data(data)
            print(f"\n  ✅ Produto '{p['product_name']}' adicionado!")
            pause()

        elif choice == "2" and products:
            run_calculation(op)
            pause()

        elif choice == "3" and products:
            idx = ask_int("Número do produto para remover", 1) - 1
            if 0 <= idx < len(products):
                removed = products.pop(idx)
                save_data(data)
                print(f"\n  🗑️ Produto '{removed['product_name']}' removido.")
            else:
                print("  ⚠ Número inválido.")
            pause()

        elif choice == "4" and products:
            export_operation(op)
            pause()

        elif choice == "5":
            edit_operation_premissas(op)
            save_data(data)
            pause()

        elif choice == "6":
            change_status(op)
            save_data(data)
            pause()

        else:
            print("  ⚠ Opção inválida.")
            pause()


# =============================================================================
# COLETA DE DADOS — PRODUTO
# =============================================================================
def collect_product() -> dict:
    """Coleta dados de um produto via terminal."""
    print(f"\n{THIN}")
    print("  📦 NOVO PRODUTO")
    print(THIN)

    name = ask_str("Nome do Produto", "Produto Sem Nome")
    ncm = ask_str("Código NCM", "8516.79.90")
    qty = ask_int("Quantidade (un)", 500)
    fob = ask_float("Preço FOB Unitário (USD)", 2.50)
    sale = ask_float("Preço de Venda (BRL)", 89.90)

    print(f"\n  📐 Dados da Caixa (Enter para pular)")
    qty_ctn = ask_int("Unidades por Caixa", 50)
    length = ask_float("Comprimento (cm)", 0.0)
    width = ask_float("Largura (cm)", 0.0)
    height = ask_float("Altura (cm)", 0.0)
    nw = ask_float("Peso Líquido Caixa (kg)", 0.0)
    gw = ask_float("Peso Bruto Caixa (kg)", 0.0)

    return {
        "product_name": name, "ncm_code": ncm, "quantity": qty,
        "unit_fob": fob, "sale_price": sale, "quantity_per_carton": qty_ctn,
        "carton_length": length, "carton_width": width, "carton_height": height,
        "carton_net_weight": nw, "carton_gross_weight": gw,
    }


# =============================================================================
# EDIÇÃO DE PREMISSAS
# =============================================================================
def edit_operation_premissas(op: dict):
    """Permite editar as premissas de uma operação existente."""
    print(f"\n{THIN}")
    print(f"  ⚙️ EDITAR PREMISSAS — {op['name']}")
    print(f"  (Enter para manter o valor atual)")
    print(THIN)

    op["exchange_rate"] = ask_float("Câmbio USD → BRL", op["exchange_rate"])
    op["freight_value_usd"] = ask_float("Frete Marítimo (USD)", op["freight_value_usd"])
    op["insurance_value_usd"] = ask_float("Seguro Internacional (USD)", op["insurance_value_usd"])
    op["thc_value"] = ask_float("Capatazia / THC (BRL)", op["thc_value"])
    op["siscomex_value"] = ask_float("Taxa Siscomex (0 = auto)", op["siscomex_value"])
    op["freight_agent_fee"] = ask_float("Agente de Carga", op["freight_agent_fee"])
    op["storage_fee"] = ask_float("Armazenagem", op["storage_fee"])
    op["customs_broker_fee"] = ask_float("Despacho Aduaneiro", op["customs_broker_fee"])
    op["inspection_fee_usd"] = ask_float("Inspeção (USD)", op["inspection_fee_usd"])
    op["advisory_fee"] = ask_float("Assessoria", op["advisory_fee"])
    op["icms_fixed_percent"] = ask_float("ICMS (%)", op["icms_fixed_percent"])

    print(f"\n  ✅ Premissas atualizadas!")


def change_status(op: dict):
    """Altera o status da operação."""
    print(f"\n  Status atual: {STATUS_LABELS.get(op.get('status', 'planning'), '❔')}")
    print(f"  [1] 📋 Planejamento")
    print(f"  [2] 🟢 Ativa")
    print(f"  [3] ✅ Concluída")

    choice = input("\n  Novo status: ").strip()
    status_map = {"1": "planning", "2": "active", "3": "completed"}
    if choice in status_map:
        op["status"] = status_map[choice]
        print(f"  ✅ Status alterado para {STATUS_LABELS[op['status']]}")
    else:
        print("  ⚠ Opção inválida.")


# =============================================================================
# CÁLCULO E EXIBIÇÃO
# =============================================================================
def run_calculation(op: dict):
    """Executa o motor de cálculo e exibe os resultados."""
    operation = dict_to_operation(op)
    products = op.get("products", [])

    results = calculate_products(operation, products)

    for i, r in enumerate(results):
        print_result(r, i)

    if len(results) > 1:
        print_summary(results)


def print_result(r: ProductResult, index: int):
    """Imprime resultado detalhado de um produto."""
    print(f"\n{SEP}")
    print(f"  📊 #{index + 1}: {r.product_name}")
    print(SEP)

    sections = [
        ("DADOS BÁSICOS", [
            f"NCM:                {r.ncm_code}",
            f"Quantidade:         {r.quantity} un",
            f"FOB Unitário:       USD {r.unit_fob:.4f}",
            f"FOB Total:          USD {r.total_fob:.2f}",
        ]),
        ("FÍSICO", [
            f"Caixas:             {r.carton_quantity}",
            f"CBM Total:          {r.total_cbm:.4f} m³",
            f"Peso Líquido:       {r.total_net_weight:.2f} kg",
            f"Peso Bruto:         {r.total_gross_weight:.2f} kg",
        ]),
        ("PAGAMENTO", [
            f"Pagamento Total:    R$ {r.total_payment:.2f}",
        ]),
        ("IMPOSTOS DI", [
            f"Valor Aduaneiro:    R$ {r.customs_value:.2f}",
            f"II  ({r.ii_rate:.0%}):          R$ {r.ii_value:.2f}",
            f"IPI ({r.ipi_rate:.0%}):          R$ {r.ipi_value:.2f}",
            f"PIS:                R$ {r.pis_value:.2f}",
            f"COFINS:             R$ {r.cofins_value:.2f}",
            f"Siscomex:           R$ {r.siscomex_value:.2f}",
            f"Total DI:           R$ {r.di_taxes_value:.2f}",
        ]),
        ("CUSTO IMPORTAÇÃO", [
            f"Total Import Cost:  R$ {r.total_import_cost:.2f}",
            f"Custo Unit. Import: R$ {r.unit_import_cost:.2f}",
        ]),
        ("CUSTOS DE VENDA (un)", [
            f"DIFAL:              R$ {r.difal_venda:.2f}",
            f"ICMS Venda:         R$ {r.icms_venda:.2f}",
            f"PIS/COFINS Venda:   R$ {r.pis_cofins_venda:.2f}",
            f"Shopee:             R$ {r.shopee:.2f}",
            f"Cupom Shopee:       R$ {r.shopee_coupon:.2f}",
            f"Outros:             R$ {r.other_sales:.2f}",
            f"Custo Unit. Final:  R$ {r.unit_final_cost:.2f}",
        ]),
        ("RENTABILIDADE", [
            f"Preço de Venda:     R$ {r.sale_price:.2f}",
            f"Markup:             {r.markup:.4f}x",
            f"MC:                 R$ {r.margin_contribution:.2f}  ({r.margin_contribution_pct:.1%})",
            f"MC Neto:            R$ {r.margin_net:.2f}  ({r.margin_net_pct:.1%})",
            f"MC sem Difal:       R$ {r.margin_no_difal:.2f}  ({r.margin_no_difal_pct:.1%})",
            f"Our Price (Shopee): R$ {r.our_price:.2f}",
        ]),
    ]

    for title, lines in sections:
        print(f"\n  {title}")
        for line in lines:
            print(f"  {line}")

    print(SEP)


def print_summary(results: list[ProductResult]):
    """Imprime tabela resumo consolidada."""
    print(f"\n{SEP}")
    print(f"  📋 RESUMO ({len(results)} produtos)")
    print(SEP)

    total_fob = sum(r.total_fob for r in results)
    total_import = sum(r.total_import_cost for r in results)

    print(f"  FOB Total:          USD {total_fob:.2f}")
    print(f"  Custo Import Total: R$ {total_import:.2f}")

    print(f"\n  {'PRODUTO':<25} {'CUSTO UN':>10} {'VENDA':>10} {'MC%':>8} {'MC NETO%':>10}")
    print(f"  {THIN}")
    for r in results:
        print(
            f"  {r.product_name[:24]:<25} "
            f"R${r.unit_final_cost:>8.2f} "
            f"R${r.sale_price:>8.2f} "
            f"{r.margin_contribution_pct:>7.1%} "
            f"{r.margin_net_pct:>9.1%}"
        )
    print(SEP)


# =============================================================================
# EXPORTAÇÃO
# =============================================================================
def export_operation(op: dict):
    """Exporta operação + resultados calculados em JSON."""
    operation = dict_to_operation(op)
    results = calculate_products(operation, op.get("products", []))

    export = {
        "operation": {k: v for k, v in op.items() if k != "products"},
        "products": [
            {k: (round(v, 4) if isinstance(v, float) else v) for k, v in r.__dict__.items()}
            for r in results
        ],
    }

    safe_name = op["name"].replace(" ", "_").lower()
    filename = f"export_{safe_name}.json"
    filepath = os.path.join(os.path.dirname(os.path.abspath(__file__)), filename)

    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(export, f, ensure_ascii=False, indent=2)
    print(f"\n  💾 Exportado: {filepath}")


# =============================================================================
# ENTRY POINT
# =============================================================================
if __name__ == "__main__":
    main()
