# Comparativo de Fórmulas e Valores: Excel vs PostgreSQL
Comparação detalhada campo a campo entre a planilha `Runchen (2)` e o banco de dados do sistema.

## Air Fryer 12L 127v (Linha 4 na planilha)
Itens do BD mapeados: Air Fryer 12l - 127v (ID 28, Qtd 300)

| Campo | Coluna Excel | Valor Planilha | Valor Sistema | Diferença | Status |
| :--- | :---: | :---: | :---: | :---: | :---: |
| QTT | `F` | 300 | 300 | 0 | ✅ OK |
| TTL EXW | `K` | 2686.5 | 2686.5 | 0 | ✅ OK |
| TTL FOB | `L` | 8955 | 8955 | 0 | ✅ OK |
| TTL CBM | `S` | 17.8852 | 17.8852 | 0 | ✅ OK |
| CBM_PCT | `T` | 13.68% | 13.68% | 0 | ✅ OK |
| TTL N.W. | `Y` | 1800 | 1800 | 0 | ✅ OK |
| TTL G.W. | `Z` | 2460 | 2460 | 0 | ✅ OK |
| TTL PYMT | `AE` | 49252.5 | 49252.5 | 0 | ✅ OK |
| PYMT_PCT | `AF` | 16.30% | 16.30% | 0 | ✅ OK |
| FREIGHT | `AG` | 5716.9943 | 5716.9943 | 0 | ✅ OK |
| FREIGHT DI | `AH` | 5726.0274 | 5726.0274 | 0 | ✅ OK |
| INSURANCE | `AJ` | 91.6667 | 110 | +18.3333 | ❌ DIVERGENTE |
| INSURANCE DI | `AK` | 75.3425 | 75.3425 | 0 | ✅ OK |
| CUSTOM VALUE | `AL` | 20577.1199 | 20577.1199 | 0 | ✅ OK |
| II | `AO` | 3703.8816 | 3703.8816 | 0 | ✅ OK |
| IPI | `AQ` | 1893.9181 | 1893.9181 | 0 | ✅ OK |
| PIS | `AS` | 432.1195 | 432.1195 | 0 | ✅ OK |
| COFINS | `AU` | 1985.6921 | 1985.6921 | 0 | ✅ OK |
| SISCOMEX | `AV` | 0 | 0 | 0 | ✅ OK |
| DI TAXES | `AW` | 8015.6113 | 8015.6113 | 0 | ✅ OK |
| BRAZIL MAN | `AX` | 6349.3946 | 6345.8147 | -3.5799 | ⚠️ <0.5% |
| ENTER INVOICE | `AY` | 34942.1257 | 34938.5459 | -3.5799 | ⚠️ <0.5% |
| PRODUCTS VALUE | `AZ` | 35874.8724 | 35871.197 | -3.6754 | ⚠️ <0.5% |
| ICMS | `BA` | 932.7467 | 932.6511 | -0.0956 | ⚠️ <0.5% |
| COACHING | `BC` | 236.6667 | 284 | +47.3333 | ❌ DIVERGENTE |
| TTL IMPORT COST | `BD` | 70595.5802 | 70657.5714 | +61.9912 | ⚠️ <0.5% |
| REAL TTL IMPORT COST | `BI` | 70595.5802 | 70657.5714 | +61.9912 | ⚠️ <0.5% |
| FINAL TTL COST | `BJ` | 64270.1951 | 64270.1951 | 0 | ✅ OK |
| UNIT COST IMPORT | `BQ` | 235.3186 | 235.5252 | +0.2066 | ⚠️ <0.5% |
| DIFAL VENDA | `BR` | 74.2 | 74.2 | 0 | ✅ OK |
| ICMS VENDA | `BS` | 5.3 | 5.3 | 0 | ✅ OK |
| PIS/COFINS VENDA | `BT` | 41.6713 | 41.6713 | 0 | ✅ OK |
| C.SHOPEE | `BU` | 74.2 | 74.2 | 0 | ✅ OK |
| CUPOM SHOPEE | `BV` | 26.5 | 26.5 | 0 | ✅ OK |
| FIXO SHOPEE | `BW` | 26 | 26 | 0 | ✅ OK |
| OUTROS | `BX` | 5.62 | 5.62 | 0 | ✅ OK |
| UNIT COST FINAL | `BY` | 488.8099 | 489.0165 | +0.2066 | ⚠️ <0.5% |
| MARKUP | `BZ` | 1.0843 | 1.0838 | -0.0005 | ⚠️ <0.5% |
| MC | `CA` | 41.1901 | 40.9835 | -0.2066 | ❌ DIVERGENTE |
| MC_PCT | `CB` | 7.77% | 7.73% | -0.0390% | ❌ DIVERGENTE |
| ICMS ACRE | `CC` | 3.1092 | 3.1088 | -0.0003 | ⚠️ <0.5% |
| PIS/COFINS ACRE | `CD` | 8.0594 | 8.0594 | 0 | ✅ OK |
| PIS/COF SHOPEE | `CE` | 6.8635 | 6.8635 | 0 | ✅ OK |
| FRETE INTERNO | `CF` | 2.9415 | 2.9415 | 0 | ✅ OK |
| IPI ACRE | `CG` | 0 | 0 | 0 | ✅ OK |
| MC NETO | `CH` | 62.1637 | 61.9567 | -0.2070 | ⚠️ <0.5% |
| MC NETO_PCT | `CI` | 11.73% | 11.69% | -0.0390% | ⚠️ <0.5% |
| DIFAL | `CJ` | 74.2 | 74.2 | 0 | ✅ OK |
| MC Sem Difal | `CK` | 136.3637 | 136.1567 | -0.2070 | ⚠️ <0.5% |
| MC % sem Difal | `CL` | 0.2573 | 0.2569 | -0.0004 | ⚠️ <0.5% |

---

## Air Fryer 3L Preto 127v (Linha 6 na planilha)
Itens do BD mapeados: Air Fryer 2,5l - 127v (ID 23, Qtd 300)

| Campo | Coluna Excel | Valor Planilha | Valor Sistema | Diferença | Status |
| :--- | :---: | :---: | :---: | :---: | :---: |
| QTT | `F` | 300 | 300 | 0 | ✅ OK |
| TTL EXW | `K` | 945 | 945 | 0 | ✅ OK |
| TTL FOB | `L` | 3150 | 3150 | 0 | ✅ OK |
| TTL CBM | `S` | 6.2496 | 6.2496 | 0 | ✅ OK |
| CBM_PCT | `T` | 4.78% | 4.78% | 0 | ✅ OK |
| TTL N.W. | `Y` | 720 | 720 | 0 | ✅ OK |
| TTL G.W. | `Z` | 900 | 900 | 0 | ✅ OK |
| TTL PYMT | `AE` | 17325 | 17325 | 0 | ✅ OK |
| PYMT_PCT | `AF` | 5.73% | 5.73% | 0 | ✅ OK |
| FREIGHT | `AG` | 1997.6806 | 1997.6806 | 0 | ✅ OK |
| FREIGHT DI | `AH` | 2290.411 | 2290.411 | 0 | ✅ OK |
| INSURANCE | `AJ` | 91.6667 | 110 | +18.3333 | ❌ DIVERGENTE |
| INSURANCE DI | `AK` | 30.137 | 30.137 | 0 | ✅ OK |
| CUSTOM VALUE | `AL` | 7518.0479 | 7518.0479 | 0 | ✅ OK |
| II | `AO` | 1353.2486 | 1353.2486 | 0 | ✅ OK |
| IPI | `AQ` | 691.9611 | 691.9611 | 0 | ✅ OK |
| PIS | `AS` | 157.879 | 157.879 | 0 | ✅ OK |
| COFINS | `AU` | 725.4916 | 725.4916 | 0 | ✅ OK |
| SISCOMEX | `AV` | 0 | 0 | 0 | ✅ OK |
| DI TAXES | `AW` | 2928.5804 | 2928.5804 | 0 | ✅ OK |
| BRAZIL MAN | `AX` | 2319.8122 | 2318.5042 | -1.3079 | ⚠️ <0.5% |
| ENTER INVOICE | `AY` | 12766.4405 | 12765.1326 | -1.3079 | ⚠️ <0.5% |
| PRODUCTS VALUE | `AZ` | 13107.2284 | 13105.8856 | -1.3429 | ⚠️ <0.5% |
| ICMS | `BA` | 340.7879 | 340.753 | -0.0349 | ⚠️ <0.5% |
| COACHING | `BC` | 236.6667 | 284 | +47.3333 | ❌ DIVERGENTE |
| TTL IMPORT COST | `BD` | 25240.1945 | 25304.5183 | +64.3238 | ⚠️ <0.5% |
| REAL TTL IMPORT COST | `BI` | 25240.1945 | 25304.5183 | +64.3238 | ⚠️ <0.5% |
| FINAL TTL COST | `BJ` | 23481.7317 | 23481.7317 | 0 | ✅ OK |
| UNIT COST IMPORT | `BQ` | 84.134 | 84.3484 | +0.2144 | ⚠️ <0.5% |
| DIFAL VENDA | `BR` | 22.4 | 22.4 | 0 | ✅ OK |
| ICMS VENDA | `BS` | 1.6 | 1.6 | 0 | ✅ OK |
| PIS/COFINS VENDA | `BT` | 12.58 | 12.58 | 0 | ✅ OK |
| C.SHOPEE | `BU` | 22.4 | 22.4 | 0 | ✅ OK |
| CUPOM SHOPEE | `BV` | 8 | 8 | 0 | ✅ OK |
| FIXO SHOPEE | `BW` | - | 0 | - | OK |
| OUTROS | `BX` | 5.62 | 5.62 | 0 | ✅ OK |
| UNIT COST FINAL | `BY` | 156.734 | 156.9484 | +0.2144 | ⚠️ <0.5% |
| MARKUP | `BZ` | 1.0208 | 1.0194 | -0.0014 | ⚠️ <0.5% |
| MC | `CA` | 3.266 | 3.0516 | -0.2144 | ❌ DIVERGENTE |
| MC_PCT | `CB` | 2.04% | 1.91% | -0.1340% | ❌ DIVERGENTE |
| ICMS ACRE | `CC` | 1.136 | 1.1358 | -0.0001 | ⚠️ <0.5% |
| PIS/COFINS ACRE | `CD` | 2.9446 | 2.9446 | 0 | ✅ OK |
| PIS/COF SHOPEE | `CE` | 2.072 | 2.072 | 0 | ✅ OK |
| FRETE INTERNO | `CF` | 0.888 | 0.888 | 0 | ✅ OK |
| IPI ACRE | `CG` | 2.3065 | 2.3065 | 0 | ✅ OK |
| MC NETO | `CH` | 12.6131 | 12.3986 | -0.2145 | ❌ DIVERGENTE |
| MC NETO_PCT | `CI` | 7.88% | 7.75% | -0.1341% | ❌ DIVERGENTE |
| DIFAL | `CJ` | 22.4 | 22.4 | 0 | ✅ OK |
| MC Sem Difal | `CK` | 35.0131 | 34.7986 | -0.2145 | ❌ DIVERGENTE |
| MC % sem Difal | `CL` | 0.2188 | 0.2175 | -0.0013 | ❌ DIVERGENTE |

---

## Air Fryer 3L Preto 220v (Linha 7 na planilha)
Itens do BD mapeados: Air Fryer 2,5l - 220v (ID 24, Qtd 600)

| Campo | Coluna Excel | Valor Planilha | Valor Sistema | Diferença | Status |
| :--- | :---: | :---: | :---: | :---: | :---: |
| QTT | `F` | 600 | 600 | 0 | ✅ OK |
| TTL EXW | `K` | 1890 | 1890 | 0 | ✅ OK |
| TTL FOB | `L` | 6300 | 6300 | 0 | ✅ OK |
| TTL CBM | `S` | 12.4992 | 12.4992 | 0 | ✅ OK |
| CBM_PCT | `T` | 9.56% | 9.56% | 0 | ✅ OK |
| TTL N.W. | `Y` | 1440 | 1440 | 0 | ✅ OK |
| TTL G.W. | `Z` | 1800 | 1800 | 0 | ✅ OK |
| TTL PYMT | `AE` | 34650 | 34650 | 0 | ✅ OK |
| PYMT_PCT | `AF` | 11.47% | 11.47% | 0 | ✅ OK |
| FREIGHT | `AG` | 3995.3613 | 3995.3613 | 0 | ✅ OK |
| FREIGHT DI | `AH` | 4580.8219 | 4580.8219 | 0 | ✅ OK |
| INSURANCE | `AJ` | 91.6667 | 110 | +18.3333 | ❌ DIVERGENTE |
| INSURANCE DI | `AK` | 60.274 | 60.274 | 0 | ✅ OK |
| CUSTOM VALUE | `AL` | 15036.0959 | 15036.0959 | 0 | ✅ OK |
| II | `AO` | 2706.4973 | 2706.4973 | 0 | ✅ OK |
| IPI | `AQ` | 1383.9223 | 1383.9223 | 0 | ✅ OK |
| PIS | `AS` | 315.758 | 315.758 | 0 | ✅ OK |
| COFINS | `AU` | 1450.9833 | 1450.9833 | 0 | ✅ OK |
| SISCOMEX | `AV` | 0 | 0 | 0 | ✅ OK |
| DI TAXES | `AW` | 5857.1608 | 5857.1608 | 0 | ✅ OK |
| BRAZIL MAN | `AX` | 4639.6243 | 4637.0084 | -2.6159 | ⚠️ <0.5% |
| ENTER INVOICE | `AY` | 25532.881 | 25530.2651 | -2.6159 | ⚠️ <0.5% |
| PRODUCTS VALUE | `AZ` | 26214.4569 | 26211.7712 | -2.6857 | ⚠️ <0.5% |
| ICMS | `BA` | 681.5759 | 681.5061 | -0.0698 | ⚠️ <0.5% |
| COACHING | `BC` | 236.6667 | 284 | +47.3333 | ❌ DIVERGENTE |
| TTL IMPORT COST | `BD` | 50152.0556 | 50215.0366 | +62.9810 | ⚠️ <0.5% |
| REAL TTL IMPORT COST | `BI` | 50152.0556 | 50215.0366 | +62.9810 | ⚠️ <0.5% |
| FINAL TTL COST | `BJ` | 46963.4635 | 46963.4635 | 0 | ✅ OK |
| UNIT COST IMPORT | `BQ` | 83.5868 | 83.6917 | +0.1050 | ⚠️ <0.5% |
| DIFAL VENDA | `BR` | 22.4 | 22.4 | 0 | ✅ OK |
| ICMS VENDA | `BS` | 1.6 | 1.6 | 0 | ✅ OK |
| PIS/COFINS VENDA | `BT` | 12.58 | 12.58 | 0 | ✅ OK |
| C.SHOPEE | `BU` | 22.4 | 22.4 | 0 | ✅ OK |
| CUPOM SHOPEE | `BV` | 8 | 8 | 0 | ✅ OK |
| FIXO SHOPEE | `BW` | - | 0 | - | OK |
| OUTROS | `BX` | 5.62 | 5.62 | 0 | ✅ OK |
| UNIT COST FINAL | `BY` | 156.1868 | 156.2917 | +0.1050 | ⚠️ <0.5% |
| MARKUP | `BZ` | 1.0244 | 1.0237 | -0.0007 | ⚠️ <0.5% |
| MC | `CA` | 3.8132 | 3.7083 | -0.1050 | ❌ DIVERGENTE |
| MC_PCT | `CB` | 2.38% | 2.32% | -0.0656% | ❌ DIVERGENTE |
| ICMS ACRE | `CC` | 1.136 | 1.1358 | -0.0001 | ⚠️ <0.5% |
| PIS/COFINS ACRE | `CD` | 2.9446 | 2.9446 | 0 | ✅ OK |
| PIS/COF SHOPEE | `CE` | 2.072 | 2.072 | 0 | ✅ OK |
| FRETE INTERNO | `CF` | 0.888 | 0.888 | 0 | ✅ OK |
| IPI ACRE | `CG` | 2.3065 | 2.3065 | 0 | ✅ OK |
| MC NETO | `CH` | 13.1603 | 13.0552 | -0.1051 | ❌ DIVERGENTE |
| MC NETO_PCT | `CI` | 8.23% | 8.16% | -0.0657% | ❌ DIVERGENTE |
| DIFAL | `CJ` | 22.4 | 22.4 | 0 | ✅ OK |
| MC Sem Difal | `CK` | 35.5603 | 35.4552 | -0.1051 | ⚠️ <0.5% |
| MC % sem Difal | `CL` | 0.2223 | 0.2216 | -0.0007 | ⚠️ <0.5% |

---

## Air Fryer 8LD 220v (Linha 8 na planilha)
Itens do BD mapeados: Air Fryer 8l - 220v (ID 27, Qtd 859), Air Fryer 8l - 220v (ID 26, Qtd 141)

| Campo | Coluna Excel | Valor Planilha | Valor Sistema | Diferença | Status |
| :--- | :---: | :---: | :---: | :---: | :---: |
| QTT | `F` | 1000 | 1000 | 0 | ✅ OK |
| TTL EXW | `K` | 6090 | 6090 | 0 | ✅ OK |
| TTL FOB | `L` | 20300 | 20300 | 0 | ✅ OK |
| TTL CBM | `S` | 52.2968 | 52.2968 | 0 | ✅ OK |
| CBM_PCT | `T` | 39.99% | 39.99% | 0 | ✅ OK |
| TTL N.W. | `Y` | 5100 | 5100 | 0 | ✅ OK |
| TTL G.W. | `Z` | 6200 | 6200 | 0 | ✅ OK |
| TTL PYMT | `AE` | 111650 | 111650.01 | +0.0100 | ⚠️ <0.5% |
| PYMT_PCT | `AF` | 36.95% | 36.95% | 0 | ✅ OK |
| FREIGHT | `AG` | 16716.6466 | 16716.6466 | 0 | ✅ OK |
| FREIGHT DI | `AH` | 16223.7443 | 16223.7443 | 0 | ✅ OK |
| INSURANCE | `AJ` | 91.6667 | 110 | +18.3333 | ❌ DIVERGENTE |
| INSURANCE DI | `AK` | 213.4703 | 213.4703 | 0 | ✅ OK |
| CUSTOM VALUE | `AL` | 49932.2146 | 49932.2146 | 0 | ✅ OK |
| II | `AO` | 8987.7986 | 8987.7986 | 0 | ✅ OK |
| IPI | `AQ` | 4595.761 | 4595.761 | 0 | ✅ OK |
| PIS | `AS` | 1048.5765 | 1048.5765 | 0 | ✅ OK |
| COFINS | `AU` | 4818.4587 | 4818.4587 | 0 | ✅ OK |
| SISCOMEX | `AV` | 0 | 0 | 0 | ✅ OK |
| DI TAXES | `AW` | 19450.5949 | 19450.5949 | 0 | ✅ OK |
| BRAZIL MAN | `AX` | 15407.3716 | 15398.6848 | -8.6869 | ⚠️ <0.5% |
| ENTER INVOICE | `AY` | 84790.1811 | 84781.4943 | -8.6869 | ⚠️ <0.5% |
| PRODUCTS VALUE | `AZ` | 87053.574 | 87044.6553 | -8.9187 | ⚠️ <0.5% |
| ICMS | `BA` | 2263.3929 | 2263.161 | -0.2319 | ⚠️ <0.5% |
| COACHING | `BC` | 236.6667 | 284 | +47.3333 | ❌ DIVERGENTE |
| TTL IMPORT COST | `BD` | 165816.3393 | 165873.0973 | +56.7579 | ⚠️ <0.5% |
| REAL TTL IMPORT COST | `BI` | 165816.3393 | 165873.0973 | +56.7579 | ⚠️ <0.5% |
| FINAL TTL COST | `BJ` | 155957.3545 | 155957.3545 | 0 | ✅ OK |
| UNIT COST IMPORT | `BQ` | 165.8163 | 165.8731 | +0.0568 | ⚠️ <0.5% |
| DIFAL VENDA | `BR` | 45.766 | 45.766 | 0 | ✅ OK |
| ICMS VENDA | `BS` | 3.269 | 3.269 | 0 | ✅ OK |
| PIS/COFINS VENDA | `BT` | 25.7025 | 25.7025 | 0 | ✅ OK |
| C.SHOPEE | `BU` | 45.766 | 45.766 | 0 | ✅ OK |
| CUPOM SHOPEE | `BV` | 16.345 | 16.345 | 0 | ✅ OK |
| FIXO SHOPEE | `BW` | 26 | 26 | 0 | ✅ OK |
| OUTROS | `BX` | 5.62 | 5.62 | 0 | ✅ OK |
| UNIT COST FINAL | `BY` | 334.2849 | 334.3416 | +0.0568 | ⚠️ <0.5% |
| MARKUP | `BZ` | 0.9779 | 0.9777 | -0.0002 | ⚠️ <0.5% |
| MC | `CA` | -7.3849 | -7.4416 | -0.0568 | ❌ DIVERGENTE |
| MC_PCT | `CB` | -2.26% | -2.28% | -0.0174% | ❌ DIVERGENTE |
| ICMS ACRE | `CC` | 2.2634 | 2.2632 | -0.0002 | ⚠️ <0.5% |
| PIS/COFINS ACRE | `CD` | 5.867 | 5.867 | 0 | ✅ OK |
| PIS/COF SHOPEE | `CE` | 4.2334 | 4.2334 | 0 | ✅ OK |
| FRETE INTERNO | `CF` | 1.8143 | 1.8143 | 0 | ✅ OK |
| IPI ACRE | `CG` | 0 | 0 | 0 | ✅ OK |
| MC NETO | `CH` | 6.7932 | 6.7362 | -0.0570 | ❌ DIVERGENTE |
| MC NETO_PCT | `CI` | 2.08% | 2.06% | -0.0174% | ❌ DIVERGENTE |
| DIFAL | `CJ` | 45.766 | 45.766 | 0 | ✅ OK |
| MC Sem Difal | `CK` | 52.5592 | 52.5022 | -0.0570 | ⚠️ <0.5% |
| MC % sem Difal | `CL` | 0.1608 | 0.1606 | -0.0002 | ⚠️ <0.5% |

---

## Air Fryer 8LD 127v (Linha 9 na planilha)
Itens do BD mapeados: Air Fryer 8l - 127v (ID 25, Qtd 800)

| Campo | Coluna Excel | Valor Planilha | Valor Sistema | Diferença | Status |
| :--- | :---: | :---: | :---: | :---: | :---: |
| QTT | `F` | 800 | 800 | 0 | ✅ OK |
| TTL EXW | `K` | 4872 | 4872 | 0 | ✅ OK |
| TTL FOB | `L` | 16240 | 16240 | 0 | ✅ OK |
| TTL CBM | `S` | 41.8375 | 41.8375 | 0 | ✅ OK |
| CBM_PCT | `T` | 31.99% | 31.99% | 0 | ✅ OK |
| TTL N.W. | `Y` | 4080 | 4080 | 0 | ✅ OK |
| TTL G.W. | `Z` | 4960 | 4960 | 0 | ✅ OK |
| TTL PYMT | `AE` | 89320 | 89320 | 0 | ✅ OK |
| PYMT_PCT | `AF` | 29.56% | 29.56% | 0 | ✅ OK |
| FREIGHT | `AG` | 13373.3172 | 13373.3172 | 0 | ✅ OK |
| FREIGHT DI | `AH` | 12978.9954 | 12978.9954 | 0 | ✅ OK |
| INSURANCE | `AJ` | 91.6667 | 110 | +18.3333 | ❌ DIVERGENTE |
| INSURANCE DI | `AK` | 170.7763 | 170.7763 | 0 | ✅ OK |
| CUSTOM VALUE | `AL` | 39945.7717 | 39945.7717 | 0 | ✅ OK |
| II | `AO` | 7190.2389 | 7190.2389 | 0 | ✅ OK |
| IPI | `AQ` | 3676.6088 | 3676.6088 | 0 | ✅ OK |
| PIS | `AS` | 838.8612 | 838.8612 | 0 | ✅ OK |
| COFINS | `AU` | 3854.767 | 3854.767 | 0 | ✅ OK |
| SISCOMEX | `AV` | 0 | 0 | 0 | ✅ OK |
| DI TAXES | `AW` | 15560.4759 | 15560.4759 | 0 | ✅ OK |
| BRAZIL MAN | `AX` | 12325.8973 | 12318.9478 | -6.9495 | ⚠️ <0.5% |
| ENTER INVOICE | `AY` | 67832.1449 | 67825.1954 | -6.9495 | ⚠️ <0.5% |
| PRODUCTS VALUE | `AZ` | 69642.8592 | 69635.7242 | -7.1350 | ⚠️ <0.5% |
| ICMS | `BA` | 1810.7143 | 1810.5288 | -0.1855 | ⚠️ <0.5% |
| COACHING | `BC` | 236.6667 | 284 | +47.3333 | ❌ DIVERGENTE |
| TTL IMPORT COST | `BD` | 132718.7381 | 132777.2698 | +58.5317 | ⚠️ <0.5% |
| REAL TTL IMPORT COST | `BI` | 132718.7381 | 132777.2698 | +58.5317 | ⚠️ <0.5% |
| FINAL TTL COST | `BJ` | 124765.8836 | 124765.8836 | 0 | ✅ OK |
| UNIT COST IMPORT | `BQ` | 165.8984 | 165.9716 | +0.0732 | ⚠️ <0.5% |
| DIFAL VENDA | `BR` | 45.766 | 45.766 | 0 | ✅ OK |
| ICMS VENDA | `BS` | 3.269 | 3.269 | 0 | ✅ OK |
| PIS/COFINS VENDA | `BT` | 25.7025 | 25.7025 | 0 | ✅ OK |
| C.SHOPEE | `BU` | 45.766 | 45.766 | 0 | ✅ OK |
| CUPOM SHOPEE | `BV` | 16.345 | 16.345 | 0 | ✅ OK |
| FIXO SHOPEE | `BW` | 26 | 26 | 0 | ✅ OK |
| OUTROS | `BX` | 5.62 | 5.62 | 0 | ✅ OK |
| UNIT COST FINAL | `BY` | 334.3669 | 334.4401 | +0.0732 | ⚠️ <0.5% |
| MARKUP | `BZ` | 0.9777 | 0.9775 | -0.0002 | ⚠️ <0.5% |
| MC | `CA` | -7.4669 | -7.5401 | -0.0732 | ❌ DIVERGENTE |
| MC_PCT | `CB` | -2.28% | -2.31% | -0.0224% | ❌ DIVERGENTE |
| ICMS ACRE | `CC` | 2.2634 | 2.2632 | -0.0002 | ⚠️ <0.5% |
| PIS/COFINS ACRE | `CD` | 5.867 | 5.867 | 0 | ✅ OK |
| PIS/COF SHOPEE | `CE` | 4.2334 | 4.2334 | 0 | ✅ OK |
| FRETE INTERNO | `CF` | 1.8143 | 1.8143 | 0 | ✅ OK |
| IPI ACRE | `CG` | 0 | 0 | 0 | ✅ OK |
| MC NETO | `CH` | 6.7111 | 6.6377 | -0.0734 | ❌ DIVERGENTE |
| MC NETO_PCT | `CI` | 2.05% | 2.03% | -0.0225% | ❌ DIVERGENTE |
| DIFAL | `CJ` | 45.766 | 45.766 | 0 | ✅ OK |
| MC Sem Difal | `CK` | 52.4771 | 52.4037 | -0.0734 | ⚠️ <0.5% |
| MC % sem Difal | `CL` | 0.1605 | 0.1603 | -0.0002 | ⚠️ <0.5% |

---
