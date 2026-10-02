import os
import pandas as pd

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "..", "reports")
os.makedirs(OUTPUT_DIR, exist_ok=True)

def run_feasibility_analysis():
    print("=" * 80)
    print("ESTUDO DE VIABILIDADE LOGÍSTICA — ITAJAÍ (SC)")
    print("OBJETIVO: Analisar se vale a pena sair da Lisalog (R$ 20.000/mês) ou internalizar")
    print("=" * 80)

    # 1. Parâmetros Base de Mercado (Itajaí/SC - Médias Coletadas em 2026)
    custo_m2_aluguel_rua = 26.0       # R$/m² galpão monousuário de rua
    custo_m2_aluguel_cond = 28.0      # R$/m² módulo em condomínio logístico Classe A
    taxa_condominio_m2 = 3.0          # R$/m² taxa de condomínio (segurança 24h, portaria, pátio)
    iptu_seguro_predial_m2 = 1.8      # R$/m² IPTU + seguro estrutural contra incêndio
    
    # Mão de obra
    salario_base_operador = 2400.0    # Salário CLT operador de empilhadeira / estoquista
    encargos_beneficios = 1.70        # Encargos trabalhistas + FGTS + INSS + VT + VR (~70%)
    custo_total_operador = salario_base_operador * encargos_beneficios  # ~R$ 4.080/mês
    
    # Equipamentos & Tecnologia
    locacao_empilhadeira = 3000.0     # Locação mensal empilhadeira patolada/elétrica com manutenção inclusa
    custos_fixos_utilidades = 1200.0  # Energia elétrica trifásica, internet dedicada, alarme monitorado
    sistema_wms_saas = 600.0          # Assinatura SaaS de WMS para controle de posições/lotes
    manutencao_consumiveis = 500.0    # Filme stretch, fitas, paletes PBR avulsos, EPIs

    # CENÁRIOS DE MODELAGEM
    cenarios = [
        {
            "Cenário": "1. Manter Lisalog (3PL Atual)",
            "Modelo": "Terceirizado (3PL)",
            "Área Útil (m²)": "Flexível (Sob demanda)",
            "Aluguel Imóvel": 0.0,
            "Condomínio + IPTU": 0.0,
            "Mão de Obra (Estoquistas)": 0.0,
            "Empilhadeira (Locação)": 0.0,
            "Utilidades & WMS": 0.0,
            "Custo Terceirizado Lisalog": 20000.0,
            "OpEx Mensal Total": 20000.0,
            "CapEx Inicial Implantação": 0.0,
            "Risco Trabalhista / Operacional": "Zero (Transferido para Lisalog)",
            "Vantagem": "Zero investimento, flexibilidade de volume, sem passivo trabalhista",
            "Desvantagem": "Custo fixo mensal contínuo"
        },
        {
            "Cenário": "2. Galpão Próprio Rua (350 m²)",
            "Modelo": "Internalizado (Rua)",
            "Área Útil (m²)": "350 m²",
            "Aluguel Imóvel": 350 * custo_m2_aluguel_rua, # 9.100
            "Condomínio + IPTU": 350 * iptu_seguro_predial_m2, # 630
            "Mão de Obra (Estoquistas)": custo_total_operador * 1, # 4.080 (1 operador)
            "Empilhadeira (Locação)": locacao_empilhadeira, # 3.000
            "Utilidades & WMS": custos_fixos_utilidades + sistema_wms_saas + manutencao_consumiveis, # 2.300
            "Custo Terceirizado Lisalog": 0.0,
            "OpEx Mensal Total": (350 * custo_m2_aluguel_rua) + (350 * iptu_seguro_predial_m2) + custo_total_operador + locacao_empilhadeira + (custos_fixos_utilidades + sistema_wms_saas + manutencao_consumiveis),
            "CapEx Inicial Implantação": 75000.0, # Porta pallets 150 posições (30k) + Elétrica/AVCB (18k) + Garantia caução aluguel (27k)
            "Risco Trabalhista / Operacional": "Médio (1 funcionário CLT, gestão de estoque interna)",
            "Vantagem": "Controle total da operação e acesso a qualquer hora",
            "Desvantagem": "Gera quase o mesmo custo da Lisalog (R$ 19.110/mês) exigindo R$ 75k de investimento inicial"
        },
        {
            "Cenário": "3. Galpão Próprio Rua (600 m²)",
            "Modelo": "Internalizado (Rua)",
            "Área Útil (m²)": "600 m²",
            "Aluguel Imóvel": 600 * custo_m2_aluguel_rua, # 15.600
            "Condomínio + IPTU": 600 * iptu_seguro_predial_m2, # 1.080
            "Mão de Obra (Estoquistas)": custo_total_operador * 2, # 8.160 (2 operadores)
            "Empilhadeira (Locação)": locacao_empilhadeira, # 3.000
            "Utilidades & WMS": custos_fixos_utilidades + sistema_wms_saas + manutencao_consumiveis, # 2.300
            "Custo Terceirizado Lisalog": 0.0,
            "OpEx Mensal Total": (600 * custo_m2_aluguel_rua) + (600 * iptu_seguro_predial_m2) + (custo_total_operador * 2) + locacao_empilhadeira + (custos_fixos_utilidades + sistema_wms_saas + manutencao_consumiveis),
            "CapEx Inicial Implantação": 115000.0, # Porta pallets 300 posições (55k) + Elétrica/AVCB (25k) + Garantia caução (45k)
            "Risco Trabalhista / Operacional": "Alto (2 funcionários CLT, desova de contêiner própria)",
            "Vantagem": "Capacidade de expansão para mais contêineres 40HQ",
            "Desvantagem": "OpEx mensal de R$ 30.140/mês (50% mais caro que a Lisalog!)"
        },
        {
            "Cenário": "4. Condomínio Logístico Fechado (650 m²)",
            "Modelo": "Internalizado (Condomínio A)",
            "Área Útil (m²)": "650 m²",
            "Aluguel Imóvel": 650 * custo_m2_aluguel_cond, # 18.200
            "Condomínio + IPTU": 650 * (taxa_condominio_m2 + iptu_seguro_predial_m2), # 3.120
            "Mão de Obra (Estoquistas)": custo_total_operador * 1, # 4.080
            "Empilhadeira (Locação)": locacao_empilhadeira, # 3.000
            "Utilidades & WMS": custos_fixos_utilidades + sistema_wms_saas + manutencao_consumiveis, # 2.300
            "Custo Terceirizado Lisalog": 0.0,
            "OpEx Mensal Total": (650 * custo_m2_aluguel_cond) + (650 * (taxa_condominio_m2 + iptu_seguro_predial_m2)) + custo_total_operador + locacao_empilhadeira + (custos_fixos_utilidades + sistema_wms_saas + manutencao_consumiveis),
            "CapEx Inicial Implantação": 120000.0,
            "Risco Trabalhista / Operacional": "Médio-Alto",
            "Vantagem": "Segurança armada 24h, docas com niveladora, padrão Triple A",
            "Desvantagem": "Custo mensal de R$ 30.700/mês (ultrapassa a Lisalog em R$ 10.700/mês)"
        },
        {
            "Cenário": "5. Compra de Galpão Próprio (500 m²)",
            "Modelo": "Aquisição (CapEx)",
            "Área Útil (m²)": "500 m²",
            "Aluguel Imóvel": 0.0,
            "Condomínio + IPTU": 500 * iptu_seguro_predial_m2, # 900
            "Mão de Obra (Estoquistas)": custo_total_operador * 1, # 4.080
            "Empilhadeira (Locação)": locacao_empilhadeira, # 3.000
            "Utilidades & WMS": custos_fixos_utilidades + sistema_wms_saas + manutencao_consumiveis, # 2.300
            "Custo Terceirizado Lisalog": 0.0,
            "OpEx Mensal Total": 10280.0, # OpEx sem custo de capital
            "CapEx Inicial Implantação": 2000000.0, # Compra do imóvel R$ 1,9M + Estruturas R$ 100k
            "Risco Trabalhista / Operacional": "Alto (Imobilização severa de capital)",
            "Vantagem": "Patrimônio imobiliário próprio, sem pagamento de aluguel futuro",
            "Desvantagem": "Custo de oportunidade do capital: R$ 2M a 10% a.a. rende R$ 16.600/mês limpos sem risco no banco!"
        }
    ]

    df = pd.DataFrame(cenarios)
    
    # Exibir resumo no console
    print("\nRESUMO COMPARATIVO DE OPEX & CAPEX:")
    display_cols = ["Cenário", "OpEx Mensal Total", "CapEx Inicial Implantação", "Vantagem"]
    for idx, row in df.iterrows():
        print(f"\n-> {row['Cenário']}")
        print(f"   OpEx Mensal: R$ {row['OpEx Mensal Total']:,.2f}")
        print(f"   CapEx Inicial: R$ {row['CapEx Inicial Implantação']:,.2f}")
        print(f"   Veredito: {row['Vantagem']}")
        print(f"   Ponto de atenção: {row['Desvantagem']}")

    # Salvar em CSV e Excel
    csv_file = os.path.join(OUTPUT_DIR, "comparativo_viabilidade_lisalog.csv")
    xlsx_file = os.path.join(OUTPUT_DIR, "comparativo_viabilidade_lisalog.xlsx")
    
    df.to_csv(csv_file, index=False, encoding="utf-8-sig")
    df.to_excel(xlsx_file, index=False)
    
    print(f"\nPlanilhas geradas com sucesso:")
    print(f"- {csv_file}")
    print(f"- {xlsx_file}")

if __name__ == "__main__":
    run_feasibility_analysis()
