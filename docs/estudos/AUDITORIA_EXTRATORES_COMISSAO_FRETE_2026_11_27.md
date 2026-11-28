# Auditoria de Comissão, Frete e Extratores de Marketplace — Outubro/2026 (Novoon)

**Data da auditoria:** 2026-11-27  
**Empresa foco:** Novoon (`company_id = 2`) *(com notas pontuais sobre AnimoShop Dev, `company_id = 1`)*  
**Status:** Diagnóstico documentado para correção futura (nenhuma alteração aplicada nos extratores ou no `app_config` nesta etapa).

---

## 1. Fontes Auditadas

- **Planilhas reais (Outubro/2026)** em `planilhas/`:
  - `2026.10 - Relatório de Vendas - Shopee - Novoon (2).xlsx`
  - `2026.10 - Relatório de Vendas - Mercado Livre - Novoon.xlsx`
  - `2026.10 - Relatório de Vendas - magalu - novoon.xlsx` *(CSV com extensão `.xlsx`)*
  - `2026.10 - Relatório de Operações - Tiktok - novoon.xlsx`
  - `2026.10 - Relatório de vendas - Amazon - Novoon.xlsx` *(CSV com extensão `.xlsx`; sem vendas no período)*
- **Código dos extratores e motor de margem:**
  - `backend/app/modules/sales/margin_engine.py`
  - `backend/app/modules/finance/marketplace/processors/shopee.py`
  - `backend/app/modules/finance/marketplace/processors/mercado_livre.py`
  - `backend/app/modules/finance/marketplace/processors/magalu.py`
  - `backend/app/modules/finance/marketplace/processors/tiktok.py`
  - `backend/app/modules/finance/marketplace/processors/amazon.py`
- **Banco PostgreSQL local:** tabelas `app_config`, `marketplace_sales_records`, `sales` e `sale_items`.

> **Estado da consolidação ERP em Out/2026 (Novoon):** os pedidos válidos em `sales` / `sale_items` estão com `consolidated_at = NULL`, `real_commission = NULL` e `real_freight = NULL` (`cons = 0`). Portanto, os painéis de Vendas/Margem operam hoje **100% com as regras estimadas do `app_config`**.

---

## 2. Resumo Executivo — Planilha vs. Pareto (Out/2026 — Novoon)

*(Diferença = Pareto − Planilha; na Shopee e no TikTok o Pareto já considera `erp_subsidy` configurado de 3% e 8%, respectivamente.)*

### 2.1 Comissão (% sobre faturamento)

| Marketplace | Planilha (Real Out/26) | Pareto (`app_config` simulado) | Diferença | Extrator (`marketplace_sales_records`) |
| :--- | :---: | :---: | :---: | :---: |
| **Shopee** | 16,21% *(s/ Valor Total)* / 16,77% *(s/ Subtotal)* | 19,33% *(líq. c/ subsídio 3%)* | **+3,12%** | 17,26% *(s/ Total global, c/ 23 devoluções)* |
| **Mercado Livre** | 15,94% *(409 entregues/caminho)* | 16,00% | **+0,06%** | 16,38% *(c/ 19 devoluções/reclamações)* |
| **Magalu** | 13,19% *(5 entregues)* | 18,00% | **+4,81%** | 17,06% *(fallback falso `16% + R$5`)* |
| **TikTok** | *não consta no arquivo `OrderSKUList`* | 7,94% *(líq. c/ subsídio 8%)* | — | 2,96% *(desconto promocional, não comissão)* |
| **Amazon** | *sem vendas em Out/26* | 12,00% | — | *acum. 2026: 10,36%* |

### 2.2 Frete (% sobre faturamento)

| Marketplace | Planilha (Real Out/26) | Pareto (`app_config`) | Diferença | Extrator (`marketplace_sales_records`) |
| :--- | :---: | :---: | :---: | :---: |
| **Shopee** | 0,00% *(691 válidos)* | 0,00% | **0,00%** | -0,23% *(-R$ 394,56 por 23 devoluções)* |
| **Mercado Livre** | 16,00% líq. *(16,46% bruto)* | 15,50% *(AnimoShop: 12%)* | **-0,50%** | 15,99% *(c/ 19 devoluções)* |
| **Magalu** | 20,16% *(5 entregues)* | 12,00% | **-8,16%** | 12,69% *(incluiu 3 cancelados no divisor)* |
| **TikTok** | 0,75% *(apenas frete pago pelo cliente)* | 6,00% | **+5,25%** | 0,75% *(frete do cliente, não do seller)* |
| **Amazon** | *sem vendas em Out/26* | 14,00% | — | *acum. 2026: 10,46%* |

### 2.3 Diagnóstico Rápido dos Extratores

| Canal | Status do Extrator | Severidade | Causa Principal |
| :--- | :--- | :---: | :--- |
| **Shopee** | Quebrado parcialmente | Média | Não filtra devoluções aprovadas (`23` pedidos) e usa `Total global` (com frete do comprador) como faturamento. |
| **Mercado Livre** | Quebrado | Alta | Não filtra devoluções/reclamações (`19` pedidos) e zera `87` pedidos `Entregue` com financeiro `NaN` (`R$ 22,1k`). |
| **Magalu** | Quebrado | Crítica | Não encontra coluna `(1+2+3+4) (Forma de pagamento 1)`, inventa `16% + R$ 5` e não filtra `Cancelado`. |
| **TikTok** | Quebrado | Crítica | Grava desconto de produto como comissão (`2,96%`) e frete pago pelo cliente como frete (`0,75%`). Arquivo não tem dados financeiros do seller. |

---

## 3. Análise Detalhada por Marketplace e Produto

### 3.1 Shopee

#### Evidência matemática (691 pedidos válidos, sem devolução)
- `Subtotal do produto`: `R$ 172.980,50`
- `Taxa de envio pagas pelo comprador`: `R$ 5.965,23` (`Valor Total = Subtotal + Frete comprador = R$ 178.945,73`)
- `Total global`: `R$ 168.189,22`
- `Taxa de comissão bruta + Taxa de serviço bruta`: `R$ 40.312,47` (**23,30%** sobre `Subtotal`)
- `Taxa de comissão líquida + Taxa de serviço líquida`: `R$ 29.015,13` (**16,77%** sobre `Subtotal` / **16,21%** sobre `Valor Total`)
- **Identidade exata:** `Bruto (40.312,47) − Líquido (29.015,13) = R$ 11.297,34`, que é **exatamente** a soma da coluna `Ajuste por participação em ação comercial` (`R$ 11.297,34` = **6,53%** médio sobre `Subtotal`).

#### Cruzamento com o ERP (`sales` / `sale_items`)
O ERP já importa o preço unitário **líquido da ação comercial**:
- Pedido `261002GXKJNMY7`: preço acordado `R$ 439,90`, ação comercial `R$ 42,89`, frete comprador `R$ 36,69` → ERP gravou `item_price = R$ 397,01` e `total_value = R$ 433,70`.
- Pedido `261002GX8V9XUH`: preço acordado `R$ 169,90`, ação comercial `R$ 8,49` → ERP gravou `item_price = R$ 161,40`.
- Pedido `261002JFKDH0QE`: preço acordado `R$ 237,90`, ação comercial `R$ 11,90` → ERP gravou `item_price = R$ 226,00`.

#### Comparativo por produto (Base: `Subtotal do produto`)
A tabela de faixas configurada na Novoon (`0–79,99: 20%+R$4,50`; `80–99,99: 14%+R$16`; `100–199,99: 14%+R$20`; `>=200: 14%+R$26`) **bate quase no centavo com a comissão bruta real** em todos os produtos. A divergência por produto no Pareto vem do `marketplace_SHOPEE_erp_subsidy = 3%` fixo frente à variação real da ação comercial (`1,03%` a `10,61%`):

| Produto (Shopee) | Linhas | Subtotal (R$) | Real Bruto | Pareto Bruto (sem -3%) | Dif. Bruta | Ação Comercial | Real Líq. | Pareto Líq. (-3%) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Air Fryer Oven 12L | 124 | 57.745,60 | 19,83% | 19,58% | -0,25% | 6,69% | 13,14% | 16,58% |
| Air Fryer 4,5L Digital c/ Visor | 186 | 46.740,40 | 24,50% | 24,35% | -0,15% | 8,10% | 16,40% | 21,35% |
| Mini Air Fryer 2L Compacta | 145 | 26.626,30 | 26,08% | 25,91% | -0,17% | 4,23% | 21,85% | 22,91% |
| Air Fryer 4,5L 1400W | 103 | 23.225,60 | 24,82% | 24,61% | -0,21% | 6,40% | 18,41% | 21,61% |
| Air Fryer 8L Digital | 18 | 5.919,20 | 22,06% | 21,91% | -0,16% | 8,48% | 13,58% | 18,91% |
| Mixer de Mão Inox 400W/600W | 48 | 4.719,20 | 30,75% | 30,36% | -0,39% | 4,37% | 26,38% | 27,36% |
| Mixer de Mão Elétrico 250W/400W | 56 | 4.359,30 | 26,60% | 26,44% | -0,16% | 1,03% | 25,57% | 23,44% |
| Kit Air Fryer 2L + Mixer Inox | 5 | 1.599,50 | 22,19% | 22,13% | -0,06% | 8,30% | 13,88% | 19,13% |
| Kit Air Fryer 12L + Mixer Inox | 1 | 881,90 | 17,19% | 16,95% | -0,24% | 10,61% | 6,58% | 13,95% |
| Air Fryer 2,5L 1000W | 3 | 633,70 | 24,42% | 24,42% | 0,00% | 5,22% | 19,20% | 21,42% |
| Kit Air Fryer 2,5L + Mixer Inox | 1 | 389,90 | 21,47% | 20,67% | -0,80% | 5,00% | 16,47% | 17,67% |
| Kit Mixer 3 em 1 Inox | 1 | 139,90 | 29,14% | 28,30% | -0,85% | 0,00% | 29,14% | 25,30% |

#### Bugs no extrator `shopee.py`
1. **Devoluções não filtradas (`L30–L34`):** `_filter_cancelations()` verifica apenas `Status do pedido` contendo `"cancelado"`, ignorando `Status da Devolução / Reembolso == 'Solicitação aprovada'` (**23 pedidos** em Out/26 entram como venda válida e geram frete líquido `-R$ 394,56`).
2. **Base de faturamento (`L85–L86`):** usa `Total global` como `faturamento`, que inclui `Taxa de envio pagas pelo comprador` e juros/acréscimos pagos pelo comprador (ex.: pedido `261002GY1F1296`, produto `R$ 169,90`, `Total global = R$ 186,55`).

---

### 3.2 Mercado Livre

#### Comparativo por produto (110V/220V agrupados — pedidos entregues com receita preenchida)

| Produto (SKUs) | Linhas | Fat. Planilha (R$) | Com. Planilha | Com. Pareto | Dif. Com. | Frete Planilha | Frete Pareto | Dif. Frete | Frete médio (R$) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Air Fryer 2,5L Analógica (`5012`/`5013`) | 121 | 21.793,80 | 16,00% | 16,00% | 0,00% | 18,47% | 15,50% | -2,97% | R$ 36,31 (`5012`) / R$ 30,88 (`5013`) |
| Air Fryer 4,5L Digital c/ Visor (`85166000`/`02`) | 72 | 20.239,70 | 15,90% | 16,00% | +0,10% | 16,32% | 15,50% | -0,82% | R$ 45,25–46,33 |
| Air Fryer Oven 12L Digital (`5000`/`5001`) | 38 | 19.889,99 | 15,88% | 16,00% | +0,12% | 13,25% | 15,50% | +2,25% | R$ 69,35 (`5000`: 11,12% / `5001`: 13,96%) |
| Mini Air Fryer 2L Compacta (`5018`/`5019`) | 81 | 14.028,80 | 16,00% | 16,00% | 0,00% | 15,73% | 15,50% | -0,23% | R$ 27,05–27,38 |
| Kit Mixer 3 em 1 Inox (`5006`/`5007`) | 2 | 455,70 | 16,00% | 16,00% | 0,00% | 9,77% | 15,50% | +5,73% | R$ 44,50 (`5006`) / R$ 0,00 (`5007`) |
| Mixer de Mão Aço Inox (`5004`/`5005`) | 4 | 399,60 | 16,00% | 16,00% | 0,00% | 15,07% | 15,50% | +0,43% | R$ 15,05 |
| Air Fryer 8L Digital (`5014`) | 1 | 329,90 | 16,00% | 16,00% | 0,00% | 19,96% | 15,50% | -4,46% | R$ 65,85 |
| Mixer de Mão Elétrico (`5008`/`5009`) | 2 | 163,80 | 16,00% | 16,00% | 0,00% | 18,01% | 15,50% | -2,51% | R$ 14,75 |

- **Comissão:** alinhada (`15,88%–16,00%` real vs `16,00%` Pareto).
- **Frete:** varia por produto porque o ML cobra **tabela fixa em R$ por peso/cubagem**, enquanto o Pareto usa um `%` único (`15,50%`).
- **Alerta operacional de cadastro no ML:** no SKU **`5012`** (Air Fryer 2,5L 127V), a mediana de frete é `R$ 26,35`, mas diversos envios foram cobrados a **`R$ 62,35`**, elevando o frete médio do `5012` para **`20,40%`** (contra `16,99%` no `5013` 220V). Verificar peso/dimensões cadastrados no anúncio do `5012`.

#### Bugs/problemas no extrator `mercado_livre.py`
1. **Devoluções e reclamações não filtradas (`L50–L54`, `L91–L99`):** `STATUS_CANCELADOS` contempla apenas 3 textos (`Cancelada pelo comprador`, `Pacote cancelado pelo Mercado Livre`, `Você cancelou a venda`). Em Out/26, deixou passar **19 pedidos devolvidos/reembolsados** (`Devolução finalizada com reembolso para o comprador`, `Reclamação encerrada. Devolvemos o dinheiro`, `Devolvido no dia...`), somando indevidamente `R$ 4.098,51` de receita, `R$ 1.006,40` de tarifa e `R$ 686,19` de frete.
2. **87 pedidos `Entregue` com colunas financeiras `NaN` zerados pelo extrator:** dos 405 pedidos `Entregue`, **87 (21,5%)** vieram sem `Receita por produtos (BRL)`, `Tarifa de venda`, `Tarifas de envio` e `Mês de faturamento das suas tarifas` preenchidos (64 com `Pacote de diversos produtos = Sim`, 23 `Não`), totalizando **`R$ 22.139,80`** em `Unidades × Preço unitário`. Conferido na tabela `sales`: esses pedidos existem como vendas reais no ERP (ex.: `2000015738543337` = `R$ 315,90`, `2000015493377549` = `R$ 171,90`). O extrator converte `NaN` para `0.0`, omitindo `R$ 22,1k` no Financeiro.

---

### 3.3 Magalu

#### Comparativo por produto (5 pedidos entregues de 8 linhas no arquivo)

| Produto (Magalu) | Linhas | Fat. Planilha (R$) | Com. Planilha | Com. Pareto | Dif. Com. | Frete Planilha | Frete Pareto | Dif. Frete |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Air Fryer Oven 12L | 4 | 2.198,60 | 12,98% | 18,00% | +5,02% | 19,45% | 12,00% | -7,45% |
| Mini Air Fryer 2L Compacta | 1 | 174,90 | 15,86% | 18,00% | +2,14% | 29,10% | 12,00% | -17,10% |

#### Bugs críticos no extrator `magalu.py`
1. **Nomes de colunas desatualizados → fallback falso `16% + R$ 5` (`L75–L108`):** o extrator procura `servicos do marketplace (1+2+3)` e `tarifa fixa`. No layout atual da Magalu, as colunas são `Serviços do marketplace (1+2+3+4) (Forma de pagamento 1)` (e `Forma de pagamento 2`) e `Tarifa fixa (Forma de pagamento 1)` (e `2`). Ao não encontrar, dispara `mask_missing` e inventa `(faturamento * 0.16) + 5.0` (`17,06%`), enquanto a taxa real da planilha é `13,0% + R$ 5,00` (`13,19%` nos 5 entregues).
2. **Sem filtro de cancelados:** `magalu.py` não implementa `_filter_cancelations()`. Os **3 pedidos `Cancelado`** entraram no faturamento (`R$ 3.771,20` vs `R$ 2.373,50` entregues), reduzindo artificialmente o frete extraído de `20,16%` para `12,69%`.
3. **Coparticipação de desconto à vista ignorada:** em 3 dos 4 pedidos entregues da Oven 12L houve `Pago pelo Parceiro (Coparticipação de Desconto à Vista) = -R$ 35,97` (7%), que o extrator não contabiliza.
4. **Configuração `app_config` da Novoon invertida:** está configurada como `18%` comissão / `12%` frete, enquanto a amostra real apresentou `13,19%` comissão / `20,16%` frete (`R$ 106,90` na Oven 12L e `R$ 50,90` na Mini 2L).

---

### 3.4 TikTok

#### Comparativo por produto (65 linhas válidas no `OrderSKUList`)

| Produto (TikTok) | Linhas | Fat. Planilha (R$) | Com. Planilha | Com. Pareto | Frete Planilha | Frete Pareto |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Air Fryer 2.5L RA311M 1000W | 62 | 9.479,85 | *não consta* | 7,92% | 0,79% *(cliente)* | 6,00% |
| Mini Air Fryer 2L RA220M 800W | 3 | 426,70 | *não consta* | 8,22% | 0,00% *(cliente)* | 6,00% |

#### Bug crítico no extrator `tiktok.py` (`L120–L126`)
- `comissoes = (SKU Platform Discount + SKU Seller Discount).abs()` → grava **desconto promocional** (`2,96%`) como se fosse comissão.
- `frete = Shipping Fee After Discount` → grava o **frete pago pelo comprador** (`0,75%`), ignorando o custo real de frete do seller.
- **Causa raiz:** o relatório operacional `OrderSKUList` não contém taxas de comissão nem repasse financeiro líquido do TikTok. Para dados reais, será necessário suportar o relatório **Financeiro / Liquidação (Settlement)** do TikTok Shop.

---

## 4. Achados Transversais no Banco (`marketplace_sales_records`)

- **Uploads duplicados em Out/2026 (Novoon):** os mesmos arquivos foram inseridos múltiplas vezes no banco:
  - Shopee: `upload_id` `122`, `126`, `128` e `139` (todos com `714` linhas e `R$ 170.054,99`), além de `114` e `123` (`2` linhas cada).
  - Mercado Livre: `upload_id` `129` e `141` (ambos com `428` linhas e `R$ 81.399,80`).
  - TikTok: `upload_id` `130` e `140` (ambos com `65` linhas e `R$ 10.016,43`).
- **Consolidação ERP desativada/zerada em Out/2026:** `sales.consolidated_at`, `sale_items.real_commission` e `sales.real_freight` estão zerados em Out/26 na Novoon, impedindo que as taxas reais (após correção dos extratores) substituam as estimativas do `app_config`.

---

## 5. Backlog de Correções para Próxima Etapa

1. **Corrigir extrator Magalu (`magalu.py`):**
   - Adicionar `_filter_cancelations()` descartando `Último Evento == 'Cancelado'` (e variantes).
   - Mapear `servicos do marketplace (1+2+3+4) (forma de pagamento 1/2)` e `tarifa fixa (forma de pagamento 1/2)` antes do fallback.
   - Definir tratamento contábil para `Pago pelo Parceiro (Coparticipação de Desconto à Vista)` e revisar `app_config` (`18%` com / `12%` frete).
2. **Corrigir extrator Mercado Livre (`mercado_livre.py`):**
   - Expandir filtro de cancelamentos para excluir devoluções/reembolsos/reclamações encerradas com estorno e `Pacote não entregue`.
   - Investigar e tratar os pedidos `Entregue` com financeiro `NaN` (re-exportação após fechamento de tarifas ou cruzamento com relatório financeiro/pacotes).
   - Revisar cubagem/peso do SKU `5012` no ML (fretes a `R$ 62,35`).
3. **Corrigir extrator Shopee (`shopee.py`):**
   - Filtrar `Status da Devolução / Reembolso` aprovados/reembolsados em `_filter_cancelations()`.
   - Definir base oficial de `faturamento` (`Subtotal do produto` vs `Total global` sem frete do comprador) e alinhar com o motor de margem (`marketplace_SHOPEE_erp_subsidy`: hoje `3%` vs média real `6,53%`).
4. **Refatorar extrator TikTok (`tiktok.py`):**
   - Parar de gravar `SKU Platform Discount` como `comissoes` e `Shipping Fee After Discount` como `frete`.
   - Implementar parser para o relatório Financeiro/Settlement do TikTok Shop (com comissão, afiliados e frete líquido do seller).
5. **Prevenir duplicidade de uploads e ativar consolidação ERP:**
   - Garantir substituição/idempotência por `(company_id, marketplace, mes, ano)` ou limpeza dos uploads duplicados de Out/26 antes de rodar a consolidação em `sales` / `sale_items`.
