# 📦 Motor de Importação Pareto — Standalone (Agent Tools)

Este diretório contém uma versão standalone e sem banco de dados do motor de cálculos de importação do Pareto 2.0. Projetado para agentes de IA e simulações rápidas via terminal.

---

## 📂 Estrutura dos Arquivos

| Arquivo | Função |
|---|---|
| **`premissas.py`** | Taxas de venda globais (DIFAL, Shopee, PIS/COFINS), tabela Siscomex e tabela NCM. Valores que **não mudam** entre operações. |
| **`motor_de_calculo.py`** | Engine de cálculo. Recebe uma **Operação** (dataclass com premissas do container) e uma lista de **Produtos**, retorna tudo calculado. |
| **`cadastro_produtos_cli.py`** | Interface de terminal. Fluxo: Criar Operação → Adicionar Produtos → Calcular → Exportar JSON. |

---

## 🔄 Fluxo (espelho do SaaS)

```
Operação (premissas do container)
  └── Produto 1 → Cálculo → Margem
  └── Produto 2 → Cálculo → Margem
  └── ...
```

No SaaS, isso equivale a: `ImportOperation → PurchaseOrder → PurchaseItem`.

---

## 🚀 Como usar via Terminal (CLI)

```bash
cd "Adaptações Agente"
python cadastro_produtos_cli.py
```

### Passo 1 — Configurar a Operação
O sistema pede primeiro os dados da operação (câmbio, frete, seguro, handling, ICMS, etc.). Esses são os custos globais que serão **rateados** entre todos os produtos.

### Passo 2 — Adicionar Produtos
Use a opção `[1]` para cadastrar produtos (nome, NCM, quantidade, FOB, preço de venda, dados da caixa).

### Passo 3 — Calcular
Use a opção `[2]`. O motor distribui os custos da operação entre os produtos por CBM, FOB e Peso, e calcula todas as margens.

### Passo 4 — Exportar
Use a opção `[4]` para salvar em `resultado_importacao.json`.

### Opção Extra
Use `[5]` para reconfigurar a operação (ex: testar com outro câmbio) sem perder os produtos cadastrados.

---

## 🤖 Como usar via Código (Para Agentes)

```python
from motor_de_calculo import Operation, calculate_products

# 1. Agente define a operação (premissas do container)
operacao = Operation(
    name="Container Verão 2026",
    exchange_rate=5.80,
    freight_value_usd=2800.0,
    insurance_value_usd=150.0,
    thc_value=1200.0,
    customs_broker_fee=1500.0,
    icms_fixed_percent=4.0,
)

# 2. Agente monta a lista de produtos
produtos = [
    {
        "product_name": "Garrafa Térmica 500ml",
        "ncm_code": "8516.79.90",
        "quantity": 1000,
        "unit_fob": 1.20,
        "sale_price": 59.90,
        "quantity_per_carton": 50,
        "carton_length": 45.0,
        "carton_width": 30.0,
        "carton_height": 25.0,
        "carton_net_weight": 15.0,
        "carton_gross_weight": 16.5,
    }
]

# 3. Calcula
resultados = calculate_products(operacao, produtos)

# 4. Agente toma decisões
for res in resultados:
    print(f"Produto: {res.product_name}")
    print(f"Custo Unitário Final: R$ {res.unit_final_cost:.2f}")
    print(f"Margem Líquida: {res.margin_net_pct:.2%}")
```

---

## ⚙️ Como adicionar um NCM novo?

Edite o dicionário `NCM_TAX_TABLE` no arquivo **`premissas.py`**:

```python
NCM_TAX_TABLE = {
    # ... existentes ...
    "NOVO.NCM.AQUI": {"ii": 0.15, "ipi": 0.0, "pis": 0.0211, "cofins": 0.0965, "icms": 0.04},
}
```
