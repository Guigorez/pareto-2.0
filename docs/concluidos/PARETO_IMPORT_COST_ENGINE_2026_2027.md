# Pareto 2.0 — Motor de Custos de Importação & Premissas Oficiais (2026 / 2027)

Documento de alinhamento oficial entre as planilhas financeiras de importação (`12l 2027.xlsx`) e o motor de cálculo do Pareto 2.0 (`backend/app/modules/purchase/math_logic.py`).

---

## 💵 1. Premissas Globais de Importação (Oficial)

| Parâmetro | Valor em Moeda Original | Valor em Reais (BRL) | Critério de Rateio |
| :--- | :---: | :---: | :---: |
| **Dólar Oficial de Compras** | — | **`R$ 5,40`** | Base de conversão USD -> BRL |
| **Frete Marítimo Internacional** | US$ 5.500,00 | **`R$ 29.700,00`** | Rateado por **CBM Total** |
| **Seguro Internacional** | US$ 100,00 | **`R$ 540,00`** | Rateado por Peso Líquido |
| **Inspeção na Origem (QIMA)** | US$ 350,00 | **`R$ 1.890,00`** | Custo Extra Global |
| **THC / Capatazia Portuária** | — | **`R$ 2.000,00`** | Rateado por Peso Líquido |
| **Despesas Aduaneiras (Brazil Man)** | — | **`R$ 35.164,50`** | Rateado por Peso Líquido |
| **Transporte Nacional (Porto -> CD)** | — | **`R$ 1.300,00`** | Custo Logístico Interno |
| **Recebimento Lisa** | — | **`R$ 1.680,00`** | Custo de Armazenagem/Triagem |
| **ICMS Importação** | **`2,60%`** | Calculado s/ Enter Invoice | Imposto Estadual na Entrada |

---

## 📦 2. Tabela Oficial de FOBs, Dimensões e Cubagem (RUNCHEN)

### A. Air Fryers (NCM: `8516.79.20` | II: 18% | IPI: 7,8% | PIS: 2,1% | COFINS: 9,65%)

| Modelo | Capacidade | SKUs (127V / 220V) | FOB Unitário (USD) | Dimensões Cx (L x W x H) | Qtd/Cx | Unit CBM (m³) | Qtd no Contêiner 40HQ | Peso Líq / Bruto (kg) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **RA220M** | Mini Air Fryer 2L | `5018` / `5019` | **US$ 10,30** | 24,4 x 24,4 x 27,9 cm | 1 | `0,016611 m³` | **3.680 un (61,13 m³)** | 1,93 / 2,44 kg |
| **RA311M** | Air Fryer 2.5L | `5012` / `5013` | **US$ 10,80** | 31,4 x 24,0 x 28,3 cm | 1 | `0,021327 m³` | **2.914 un (62,15 m³)** | 2,40 / 2,95 kg |
| **RA430DV** | Air Fryer 4.5L Digital | `5002` / `5003` | **US$ 15,46** | 31,5 x 31,5 x 33,5 cm | 1 | `0,033240 m³` | **1.880 un (62,49 m³)** | 4,3 / 5,2 kg (127V)<br>3,3 / 4,2 kg (220V) |
| **RA430M** | Air Fryer 4.5L Analógica | `5016` / `5017` | **US$ 13,30** | 31,5 x 31,5 x 33,5 cm | 1 | `0,033240 m³` | **1.880 un (62,49 m³)** | 4,3 / 5,2 kg (127V)<br>3,3 / 4,2 kg (220V) |
| **RA861D** | Air Fryer 8L Digital | `5014` / `5015` | **US$ 20,33** | 42,7 x 35,5 x 34,5 cm | 1 | `0,052297 m³` | **1.240 un (64,85 m³)** | 5,10 / 6,20 kg |
| **RC008** | Air Fryer 12L 10 em 1 | `5000` / `5001` | **US$ 30,27** | 39,7 x 35,3 x 43,3 cm | 1 | `0,060681 m³` | **1.128 un (68,45 m³)** | 7,18 / 9,00 kg |

### B. Mixers (NCM: `8509.40.50` | II: 18% | IPI: 6,5% | PIS: 2,1% | COFINS: 9,65%)

| Modelo | Descrição | SKUs (127V / 220V) | FOB Unitário (USD) | Master Carton (L x W x H) | Qtd/Cx | Unit CBM Real (m³) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Single Plastic** | Mixer Plástico FY-7019A | `5008` / `5009` | **US$ 5,40** | 32,0 x 24,0 x 39,0 cm | **12** | **`0,002496 m³`** |
| **Single Metal** | Mixer Inox FY-801C | `5004` / `5005` | **US$ 7,40** | 32,0 x 24,0 x 41,0 cm | **12** | **`0,002624 m³`** |
| **Kit Mix Plastic** | Kit Mixer 3 em 1 FY-7019A | `5010` / `5011` | **US$ 8,40** | 50,0 x 31,0 x 46,0 cm | **8** | **`0,008913 m³`** |
| **Kit Mix Metal** | Kit Mixer 3 em 1 Inox FY-801C | `5006` / `5007` | **US$ 10,40** | 50,0 x 31,0 x 46,0 cm | **8** | **`0,008913 m³`** |

---

## 🚢 3. Simulações Oficiais de Contêineres Fechados (40HQ) — Câmbio R$ 5,40

### 1) Contêiner Air Fryer 12L (1.070 unidades — 535 un 127V + 535 un 220V)
* **FOB Unitário:** US$ 30,27 -> FOB Total: US$ 32.388,90 (R$ 174.900,06)
* **Ocupação do Contêiner:** 64,60 m³ (**99,4%**)
* **30% Entrada Fábrica:** **`R$ 52.470,02`** *(US$ 9.716,67)*
* **70% Saldo no Embarque:** **`R$ 122.430,04`** *(US$ 22.672,23)*
* **Nacionalização, Frete, Impostos & Despesas:** **`R$ 105.519,96`**
* **CUSTO TOTAL DA OPERAÇÃO:** **`R$ 280.420,02`**
* **Custo Final Unitário Posto no CD:** **`R$ 262,07 / un`**

---

### 2) Contêiner Air Fryer 8L (1.242 unidades — 621 un 127V + 621 un 220V)
* **FOB Unitário:** US$ 20,33 -> FOB Total: US$ 25.249,86 (R$ 136.349,24)
* **Ocupação do Contêiner:** 64,95 m³ (**99,9%**)
* **30% Entrada Fábrica:** **`R$ 40.904,77`** *(US$ 7.574,96)*
* **70% Saldo no Embarque:** **`R$ 95.444,47`** *(US$ 17.674,90)*
* **Nacionalização, Frete, Impostos & Despesas:** **`R$ 100.585,85`**
* **CUSTO TOTAL DA OPERAÇÃO:** **`R$ 236.935,10`**
* **Custo Final Unitário Posto no CD:** **`R$ 190,77 / un`**