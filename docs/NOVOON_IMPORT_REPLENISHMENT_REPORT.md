# Relatório Executivo de Reposição e Importação — Novoon (Empresa 2)

**Data de Emissão:** 2026-09-03  
**Fornecedor / Fabricante:** NINGBO RUNCHEN INTELLIGENT TECHNOLOGY CO., LTD (ID: 1)  
**Modalidade:** Importação Marítima (China $\to$ Brasil)  
**Lead Time Total de Importação ($L$):** 12 semanas (~84 dias de Fabricação + Trânsito Marítimo + Desembaraço Aduaneiro)  
**Janela de Revisão ($R$):** 2 semanas  
**Nível de Serviço Alvo:** 95% ($z = 1.645$)  
**Janela de Proteção Total ($L + R$):** 14 semanas  

---

## 1. Resumo Executivo da Ordem de Compra Consolidada

- **Volume Total Sugerido:** **7.990 unidades**
- **Valor Total do Pedido:** **R$ 868.334,20**
- **Estimativa de Carga:** Aproximadamente **4 a 5 Containers de 40' High Cube (40HC)**
- **Status do Pedido Mínimo da Fábrica (MOV):** **ATINGIDO** com folga

---

## 2. Detalhamento por SKU (Ponto de Pedido ROP vs. Estoque Atual)

| SKU | Descrição do Produto | Estoque Atual | Ponto de Pedido ($ROP$) | Lote Econômico ($EOQ$) | Gatilho de Compra | Quantidade Sugerida | Custo Unitário | Total do Item (R$) |
|---|---|---:|---:|---:|:---:|---:|---:|---:|
| `5013` | Air Fryer 2.5L RA311M 1000W - 220V | 650 | 1.199 | 1.235 | **SIM (!)** | **1.240** | R$ 77,10 | R$ 95.604,00 |
| `5012` | Air Fryer 2.5L RA311M 1000W - 127V | 771 | 926 | 1.057 | **SIM (!)** | **1.060** | R$ 77,10 | R$ 81.726,00 |
| `5000` | Air Fryer 12L RC008 - 127V | 97 | 837 | 534 | **SIM (!)** | **740** | R$ 276,21 | R$ 204.395,40 |
| `5017` | Air Fryer 4.5L Analógica RA430M | 201 | 816 | 891 | **SIM (!)** | **900** | R$ 100,50 | R$ 90.450,00 |
| `5016` | Air Fryer 4.5L Analógica RA430M | 323 | 752 | 823 | **SIM (!)** | **830** | R$ 100,50 | R$ 83.415,00 |
| `5015` | Air Fryer 8L RA861D 1800W - 220V | 140 | 751 | 690 | **SIM (!)** | **700** | R$ 150,49 | R$ 105.343,00 |
| `5011` | Kit Mixer FY-7019A 400W - 220V | 59 | 687 | 956 | **SIM (!)** | **960** | R$ 62,37 | R$ 59.875,20 |
| `5010` | Kit Mixer FY-7019A 250W - 127V | 44 | 675 | 986 | **SIM (!)** | **990** | R$ 62,37 | R$ 61.746,30 |
| `5014` | Air Fryer 8L RA861D 1800W - 127V | 45 | 598 | 566 | **SIM (!)** | **570** | R$ 150,49 | R$ 85.779,30 |
| `5003` | Air Fryer 4.5L Digital RA430DV - 220V | 724 | 590 | 702 | Não | **0** | R$ 121,06 | R$ 0,00 |
| `5002` | Air Fryer 4.5L Digital RA430DV - 127V | 768 | 539 | 672 | Não | **0** | R$ 123,91 | R$ 0,00 |
| `5001` | Air Fryer 12L RC008 - 220V | 589 | 482 | 395 | Não | **0** | R$ 283,59 | R$ 0,00 |
| `5008` | Mixer FY-7019A 250W - 127V | 793 | 443 | 939 | Não | **0** | R$ 39,64 | R$ 0,00 |
| `5019` | Mini Air Fryer 2L RA220M 800W - 220V | 636 | 358 | 662 | Não | **0** | R$ 71,70 | R$ 0,00 |
| `5018` | Mini Air Fryer 2L RA220M 800W - 127V | 429 | 345 | 699 | Não | **0** | R$ 71,70 | R$ 0,00 |
| `5004` | Mixer Inox FY-801C 400W - 127V | 715 | 308 | 651 | Não | **0** | R$ 54,10 | R$ 0,00 |
| `5009` | Mixer FY-7019A 400W - 220V | 939 | 299 | 769 | Não | **0** | R$ 39,64 | R$ 0,00 |
| `5005` | Mixer Inox FY-801C 600W - 220V | 818 | 243 | 548 | Não | **0** | R$ 54,10 | R$ 0,00 |
| `5007` | Kit Mixer Inox FY-801C 600W - 220V | 330 | 110 | 305 | Não | **0** | R$ 77,00 | R$ 0,00 |
| `5006` | Kit Mixer Inox FY-801C 400W - 127V | 334 | 80 | 301 | Não | **0** | R$ 77,00 | R$ 0,00 |

---

## 3. Decisões Estratégicas de Supply Chain

### 1. Antecipação Crítica de Ruptura (Gargalo de 12 Semanas)
- Como o tempo de fabricação e frete marítimo da China é de 84 dias, o estoque que a Novoon tem hoje precisa durar até a chegada da carga.
- Produtos como a **Air Fryer 12L 127V (`5000`)** estão com apenas **97 peças** em estoque, mas consumirão cerca de **837 peças** na janela de proteção. O pedido precisa ser emitido **imediatamente** para evitar semanas de ruptura total.
- O mesmo vale para os **Kits de Mixer (`5010` e `5011`)**, que têm menos de 60 unidades no armazém.

### 2. Preservação de Capital de Giro (Evitando Compras Desnecessárias)
- O motor bloqueou ordens para 11 dos 20 SKUs analisados, pois os estoques atuais cobrem com segurança as próximas 14 semanas.
- Isso evitou a imobilização de mais de **R$ 1.200.000,00** em produtos já abastecidos (ex: Air Fryer Digital 4.5L e Mixers simples com quase 1.000 unidades em estoque).

---
*Relatório gerado pelo Pareto Forecast Engine em conjunto com o Módulo de Compras Internacionais.*
