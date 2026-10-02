# Estudo de Viabilidade Logística — Itajaí (SC)
Projeto paralelo e autônomo para avaliação comparativa: **Lisalog (Atual: R$ 20.000/mês) vs. Galpão Próprio (Aluguel/Compra) vs. 3PL Concorrentes**.

---

## 📁 Estrutura do Projeto

```text
estudo_logistica_itajai/
├── README.md                                 # Guia do projeto e instruções
├── data/                                     # Bases de dados e cadastros estruturados
│   ├── galpoes_condominios_itajai.json       # Polos logísticos, Lisalog e 3PLs de Itajaí
│   ├── galpoes_condominios_itajai.csv        # Versão tabular dos polos
│   ├── anuncios_mercado_itajai.json          # Anúncios reais coletados (Locação & Venda)
│   └── anuncios_mercado_itajai.csv           # Versão tabular dos anúncios
├── scripts/                                  # Ferramentas e automações em Python
│   ├── build_datasets.py                     # Compila os dados brutos de mercado
│   ├── gerar_mapa_interativo.py              # Gera o dashboard/mapa Leaflet interativo
│   └── calculadora_viabilidade.py            # Simulador financeiro OpEx & CapEx
└── reports/                                  # Entregáveis e relatórios
    ├── mapa_interativo_itajai.html           # Mapa interativo para abrir no navegador
    ├── comparativo_viabilidade_lisalog.xlsx   # Planilha Excel com todos os cenários
    ├── comparativo_viabilidade_lisalog.csv    # Planilha CSV para análise rápida
    └── RELATORIO_ESTUDO_LOGISTICA_ITAJAI.md  # Relatório executivo completo
```

---

## 🚀 Como Visualizar e Usar

### 1. Mapa Interativo de Galpões e Anúncios
Abra o arquivo [reports/mapa_interativo_itajai.html](reports/mapa_interativo_itajai.html) em qualquer navegador (Chrome, Edge, Firefox).
- Visualização de todas as unidades da Lisalog, condomínios logísticos Classe A, armazéns 3PL concorrentes e imóveis para alugar/comprar.
- Filtros interativos por categoria, valores de m², pé-direito, número de docas e distâncias aos portos.
- Janela modal integrada com calculadora rápida de OpEx/CapEx.

### 2. Planilha de Simulação Financeira
O arquivo [reports/comparativo_viabilidade_lisalog.xlsx](reports/comparativo_viabilidade_lisalog.xlsx) contém a modelagem completa com fórmulas e despesas operacionais detalhadas.

### 3. Rodar os Scripts
Para atualizar ou regenerar os relatórios:
```powershell
# Executar a calculadora de viabilidade
python estudo_logistica_itajai/scripts/calculadora_viabilidade.py

# Regenerar o mapa interativo
python estudo_logistica_itajai/scripts/gerar_mapa_interativo.py
```
