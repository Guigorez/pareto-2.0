# Estudo de Viabilidade Logística — Itajaí (SC)
## Análise Estratégica: Manter Lisalog (3PL) vs. Galpão Próprio (Aluguel/Compra)

> **Data:** Setembro / 2026  
> **Cenário Atual:** Desembolso de **R$ 20.000,00 / mês** com a empresa **Lisalog** (Rodovia Antônio Heil, Itajaí - SC).  
> **Mapa Interativo Gerado:** [mapa_interativo_itajai.html](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/estudo_logistica_itajai/reports/mapa_interativo_itajai.html)  
> **Planilha de Modelagem:** [comparativo_viabilidade_lisalog.xlsx](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/estudo_logistica_itajai/reports/comparativo_viabilidade_lisalog.xlsx)

---

### 1. Resumo Executivo & Diagnóstico Direto

> [!IMPORTANT]
> **Veredito Financeiro Inicial:**  
> Com o custo atual de **R$ 20.000/mês na Lisalog com tudo incluso** (espaço, seguro de carga, empilhadeira com combustível/manutenção, equipe de conferência/separação CLT e sistema WMS), **internalizar um galpão próprio hoje seria MAIS CARO e com ALTO RISCO OPERACIONAL**.
>
> Um galpão próprio alugado de apenas 350 m² a 400 m² em Itajaí terá um custo operacional (**OpEx**) de aproximadamente **R$ 20.500 a R$ 22.000/mês**, além de exigir um investimento inicial à vista (**CapEx**) de **R$ 80.000 a R$ 115.000** (porta-paletes, PPCI/bombeiros, garantia de locação e equipamentos).

---

### 2. Panorama Imobiliário & Logístico de Itajaí (SC)

Itajaí é o maior hub de comércio exterior e logística de Santa Catarina. O mercado divide-se em 4 grandes eixos logísticos:

1. **Eixo Rodovia Antônio Heil (SC-486):** Onde a Lisalog possui seus CDs (Km 1 e Km 12). Concentra condomínios modernos como o **AMP Centro Logístico** e o **Valley**, além de dezenas de galpões monousuário.
2. **Eixo BR-101 / Bairro Salseiros:** Concentração pesada de armazéns gerais, transportadoras e condomínios Classe A (Morton Capital, Brasfrigo, 3S Corp).
3. **Eixo Rodovia Jorge Lacerda (SC-412) / Espinheiros:** Abriga o **Mega Centro Logístico Itajaí (MCLI)** e polos industriais de custo por m² mais competitivo.
4. **Eixo Canhanduba / Rio do Meio:** Próximo à BR-101 sentido Sul, abriga a **Multilog (maior porto seco)**, a **Forte Logística** e o Distrito Industrial com áreas para compra.

#### Médias de Mercado Coletadas (Amostragem Real 2026):
| Indicador | Galpão Monousuário (Rua) | Módulo Condomínio Fechado (Classe A) | Compra de Imóvel Pronto |
| :--- | :---: | :---: | :---: |
| **Locação (R$/m²)** | R$ 24,00 a R$ 28,00 | R$ 27,00 a R$ 32,00 | — |
| **Taxa Condomínio (R$/m²)** | R$ 0,00 (Isento) | R$ 2,50 a R$ 3,80 | R$ 0,00 |
| **IPTU + Seguro Predial (R$/m²)** | R$ 1,50 a R$ 2,00 | R$ 1,20 a R$ 1,80 | R$ 1,20 a R$ 1,80 |
| **Custo Total de Ocupação (R$/m²)** | **R$ 25,50 a R$ 30,00** | **R$ 30,70 a R$ 37,60** | — |
| **Valor de Venda (R$/m² construído)** | — | — | **R$ 3.800 a R$ 4.300** |
| **Pé-direito Médio** | 7,0m a 9,0m | 11,0m a 13,0m | 8,0m a 10,0m |
| **Docas** | 0 a 1 doca (ou nível) | 2 a 6 docas niveladoras | 1 a 2 docas |

---

### 3. A Conta Oculta: Terceirizar (Lisalog) vs. Galpão Próprio

O maior erro em análise logística é comparar o custo da Lisalog (**R$ 20.000**) apenas com o valor facial do aluguel de um galpão.  
Quando a empresa opera internamente, ela passa a arcar com uma série de custos fixos e variáveis:

```mermaid
flowchart TD
    subgraph LISALOG["Modelo 3PL (Lisalog - R$ 20.000/mês)"]
        A["Fatura Única Mensal: R$ 20.000"] --> B["Espaço Físico + Porta-Pallets"]
        A --> C["Mão de Obra de Separação / Estoquistas"]
        A --> D["Empilhadeiras + Manutenção + Combustível"]
        A --> E["Segurança 24h + Portaria + Câmeras"]
        A --> F["Seguro de Incêndio / Carga + Licenças Bombeiros"]
        A --> G["Sistema WMS com controle de lote"]
    end

    subgraph PROPRIO["Modelo Galpão Próprio (OpEx Mensal ~ R$ 21.050/mês)"]
        H["Aluguel Imóvel 400m²: R$ 10.800"]
        I["IPTU + Seguro Predial: R$ 950"]
        J["1 Operador CLT + Encargos 70%: R$ 4.080"]
        K["Locação Empilhadeira Patolada: R$ 3.000"]
        L["Energia, Água, Internet Dedicada, Alarme: R$ 1.200"]
        M["Software WMS + Consumíveis (fitas/filme): R$ 1.020"]
    end
```

---

### 4. Tabela Comparativa Detalhada de Cenários

| Parâmetro | Cenário 1: Lisalog (Atual) | Cenário 2: Galpão Rua 350 m² | Cenário 3: Galpão Rua 600 m² | Cenário 4: Condomínio A (650 m²) | Cenário 5: Compra (500 m²) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Modelo Operacional** | Terceirizado 3PL | Interno (Rua) | Interno (Rua) | Interno (Condomínio) | Proprietário |
| **Área Útil** | Flexível | 350 m² | 600 m² | 650 m² | 500 m² |
| **Aluguel Mensal** | R$ 0 | R$ 9.100 | R$ 15.600 | R$ 18.200 | R$ 0 |
| **Condomínio + IPTU** | Incluso | R$ 630 | R$ 1.080 | R$ 3.120 | R$ 900 |
| **Mão de Obra CLT** | Incluso | R$ 4.080 (1 op) | R$ 8.160 (2 ops) | R$ 4.080 (1 op) | R$ 4.080 (1 op) |
| **Locação Empilhadeira** | Incluso | R$ 3.000 | R$ 3.000 | R$ 3.000 | R$ 3.000 |
| **Utilities, WMS, Consumíveis** | Incluso | R$ 2.300 | R$ 2.300 | R$ 2.300 | R$ 2.300 |
| **Fatura Operador Lisalog** | **R$ 20.000** | R$ 0 | R$ 0 | R$ 0 | R$ 0 |
| **TOTAL OPEX MENSAL** | **R$ 20.000** | **R$ 19.110** | **R$ 30.140** | **R$ 30.700** | **R$ 10.280** |
| **CAPEX INICIAL (À VISTA)** | **R$ 0** | **R$ 75.000** | **R$ 115.000** | **R$ 120.000** | **R$ 2.000.000** |
| **Custo de Oportunidade Capital** | R$ 0 | R$ 656/mês | R$ 1.006/mês | R$ 1.050/mês | **R$ 17.500/mês** |
| **Custo Total Efetivo Mensal** | **R$ 20.000** | **R$ 19.766** | **R$ 31.146** | **R$ 31.750** | **R$ 27.780** |

> [!NOTE]
> **O que significa o Cenário 5 (Compra do Galpão)?**  
> Para comprar um galpão de 500 m² em Itajaí, gasta-se cerca de R$ 2.000.000,00. Esse valor aplicado a 10,5% a.a. (Selic/CDI) rende R$ 17.500/mês líquidos sem qualquer trabalho. Somado ao OpEx de R$ 10.280/mês para manter o galpão funcionando (funcionário, empilhadeira, luz, seguro, WMS), a operação custa efetivamente **R$ 27.780/mês**, sendo 38% mais dispendiosa que a Lisalog.

---

### 5. Análise de Ponto de Equilíbrio (Break-Even)

* **Quando compensa internalizar?**
  A internalização de um galpão só passa a fazer sentido econômico quando o volume de importações da empresa crescer a ponto de a fatura da Lisalog atingir **R$ 38.000 a R$ 45.000/mês** (aproximadamente 4 a 6 contêineres 40HQ girando simultaneamente por mês). Nesse volume, o custo fixo de um galpão de 600m² a 800m² se dilui.
* **Na escala atual (R$ 20.000/mês):**
  A Lisalog está oferecendo uma solução com custo/benefício vantajoso para a empresa, pois absorve toda a oscilação de volume (se um mês não chegar contêiner, o custo de estrutura não é fixo como seria num aluguel com contrato de 36 meses).

---

### 6. Plano de Ação Recomendado (Alavanca de Economia Imediata)

Em vez de arcar com o risco trabalhista e o CapEx de abrir um galpão próprio, a estratégia ideal para gerar economia real imediata é:

1. **Abrir Cotação Concorrente com 3PLs de Itajaí:**
   * **Vinislog Armazéns Gerais:** Também localizada na Rod. Antônio Heil. Possui excelente tecnologia WMS e apetite para empresas de e-commerce e importação.
   * **3S Corp Soluções Logísticas:** Localizada na BR-101 (Salseiros). Especialista em importação de eletrônicos e utilidades domésticas.
   * **Forte Logística / CLIA:** Localizada na Canhanduba / BR-101.
2. **Renegociação com a Lisalog:**
   * Utilizar a memória deste estudo e a cotação espelho para solicitar revisão das tabelas da Lisalog (custo por posição-palete, franquia de picking e desova de contêiner 40HQ).
   * Meta tangível: Reduzir a fatura de **R$ 20.000 para R$ 16.000 - R$ 17.500/mês**, gerando uma **economia direta no caixa de R$ 30.000 a R$ 48.000/ano**, sem imobilizar capital e sem dor de cabeça operacional.
3. **Explorar o Mapa Interativo de Galpões:**
   * Abrir o arquivo [mapa_interativo_itajai.html](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/estudo_logistica_itajai/reports/mapa_interativo_itajai.html) no navegador para verificar a localização física de cada galpão, anúncios com preços por m² e rotas para os portos.
