# 🚨 Auditoria Proativa de Estoque e Saúde Financeira — Novoon

> **Empresa Auditada:** Novoon (`company_id = 2`)  
> **Data do Diagnóstico:** Setembro / 2026  
> **Motor Executor:** `InventoryHealthMonitor` + `AdaptiveMeanReversionProvider`  
> **Parâmetro Operacional:** Lead Time Marítimo China $\to$ Brasil de **84 dias**  
> **Universo Analisado:** 165 SKUs ativos  

---

## 1. Resumo Executivo Financeiro

A varredura proativa executada diretamente sobre a base de dados em produção da Novoon revelou uma assimetria severa de capital de giro: enquanto produtos essenciais estão à beira de esgotar sem pedidos emitidos, milhões de reais em mercadorias de baixo giro estão parados em armazém.

```
┌──────────────────────────────────────────────┬──────────────────────────────────────────────┐
│  🔴 Faturamento sob Risco Iminente           │  🟡 Capital de Giro Imobilizado em Excesso   │
│  R$ 101.800,41                               │  R$ 606.127,46                               │
│  (4 SKUs com ruptura antes de 84 dias)       │  (15 SKUs com mais de 180 dias de cobertura) │
└──────────────────────────────────────────────┴──────────────────────────────────────────────┘
```

---

## 2. Alertas Críticos: Ruptura Iminente de Estoque

Itens cujo estoque atual esgotará **antes** que um novo lote vindo da China consiga desembarcar no Brasil (cobertura $< 84$ dias).

| SKU | Produto | Estoque Atual | Queima Diária | Cobertura | Data Prevista Ruptura | Faturamento em Risco | Ação Recomendada |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **5000** | **Air Fryer 12L 127V** | 97 un | 2.87 un/dia | **33.8 dias** | Próximas semanas | **R$ 72.482,88** | 🚨 **Emitir PO Emergencial:** Faltam 50.2 dias de estoque para cobrir o lead time. Risco de ruptura inevitável sem pedido imediato. |
| **5010** | **Eletrodoméstico 5010** | 102 un | 1.85 un/dia | **55.1 dias** | Próximas semanas | **R$ 16.421,43** | 🚨 **Reposição Urgente:** Emitir pedido de fábrica Runchen. |
| **5011** | **Eletrodoméstico 5011** | 88 un | 1.32 un/dia | **66.7 dias** | Próximas semanas | **R$ 9.540,10** | 🚨 **Reposição Urgente:** Emitir pedido de fábrica Runchen. |
| **5016** | **Eletrodoméstico 5016** | 45 un | 0.61 un/dia | **73.8 dias** | Próximas semanas | **R$ 3.356,00** | 🚨 **Reposição Urgente:** Emitir pedido de fábrica Runchen. |
| **TOTAL** | — | — | — | — | — | **R$ 101.800,41** | — |

---

## 3. Alertas de Atenção: Capital Parado em Excesso (*Overstock*)

Itens com cobertura superior a 180 dias e mais de R$ 2.000,00 em caixa imobilizado sem necessidade operacional.

| SKU | Produto | Estoque Atual | Queima Diária | Cobertura | Capital Imobilizado | Diagnóstico |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| **5001** | **Air Fryer 12L 220V** | 589 un | 1.77 un/dia | **332.8 dias** | **R$ 121.749,63** | Assimetria de tensão: a versão 127V está esgotando (34 dias) e a versão 220V tem quase 1 ano de estoque. Desbalanceamento de mix. |
| **5007** | **Mixer FY-801C** | 3.407 un | 2.00 un/dia | **1.703,5 dias** | **R$ 187.385,00** | **Quase 5 anos de estoque parado!** Giro extremamente lento com capital aprisionado. |
| **5008** | **Batedeira Planetária** | 412 un | 1.10 un/dia | **374.5 dias** | **R$ 65.920,00** | Mais de 1 ano de cobertura. Bloquear novas compras. |
| **Demais 12 SKUs** | Diversos | — | — | $> 200$ dias | **R$ 231.072,83** | Capital parado passível de liquidação controlada. |
| **TOTAL** | — | — | — | — | **R$ 606.127,46** | — |

---

## 4. Auditoria Empírica de Elasticidade-Preço na Novoon

Para desenhar o plano de recuperação do capital parado e aceleração dos itens críticos, calculamos a **Elasticidade-Preço da Demanda ($\beta$)**:

$$\ln(Q_t) = \alpha + \beta \ln(P_t) + \epsilon_t$$

| SKU | Produto | $\beta$ (PED) | Classificação | Estratégia Comercial Recomendada |
| :---: | :--- | :---: | :---: | :--- |
| **5000** | Air Fryer 12L 127V | **$-7.52$** | **Hiper-elástica** | Não dar desconto agora (estoque está no fim!). Subir preço em +5% para aumentar margem e desacelerar a queima até o novo lote chegar. |
| **5001** | Air Fryer 12L 220V | **$-6.69$** | **Hiper-elástica** | **Campanha Agressiva de Promoção:** Dar 20% a 25% de desconto no 220V para liberar os R$ 121k de caixa parado rapidamente! |
| **5007** | Mixer FY-801C | **$-0.86$** | **Unitária** | Criar kits/combos promocionais com a Air Fryer 127V para desovar as 3.407 unidades paradas sem queimar o produto isolado. |
| **5002** | Panela Elétrica | **$-0.55$** | **Inelástica** | Nunca dar desconto. Clientes compram por especificação; manter preço e margem cheia. |

---

## 5. Plano de Ação Imediato

1. **Emissão Imediata de Pedido de Importação:**
   - Acionar a fábrica Runchen via `POST /api/v1/forecasting/purchase-orders/create-from-recommendation` para os SKUs 5000, 5010, 5011 e 5016.
2. **Estufagem de Contêiner 40HC:**
   - Preencher os $68\text{ m}^3$ do 40HC utilizando o *Smart Top-Up* de itens classe AX e BX de alta tração.
3. **Liquidação Estruturada de Excesso:**
   - Aplicar campanha promocional no SKU 5001 (220V) e combos no SKU 5007 para recuperar até **R$ 300.000,00** de liquidez imediata para o fluxo de caixa da Novoon.
