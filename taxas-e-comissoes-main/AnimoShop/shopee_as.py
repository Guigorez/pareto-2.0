import pandas as pd
import os
import shutil
from pathlib import Path
from marketplace_base_as import MarketplaceBase

class ShopeeProcessor(MarketplaceBase):
    def __init__(self):
        super().__init__(
            marketplace_name='Shopee',
            input_folder=r'Dados\AnimoShop\planilhas\Shopee',
            output_folder=r'Dados\AnimoShop\planilhas limpas',
            final_filename='shopee_consolidado_final.csv'
        )
        self.COLUNAS_REMOVER = [
            'Cancelar Motivo','Status da Devolução / Reembolso','Número de rastreamento',
            'Opção de envio','Método de envio','Data prevista de envio','Tempo de Envio',
            'Cancelar Motivo','Status da Devolução / Reembolso','Número de rastreamento',
            'Opção de envio','Método de envio','Data prevista de envio','Tempo de Envio',
            'Data de criação do pedido', 'Nome da variação',
            'Peso total SKU','Quantidade','Peso total do pedido','Código do Cupom',
            'Indicador da Leve Mais por Menos','Total descontado Cartão de Crédito',
            'Nome de usuário (comprador)','Nome do destinatário','Telefone',
            'CPF do Comprador','Endereço de entrega','Cidade','Bairro',
            'Observação do comprador','Hora completa do pedido','Nota'
        ]
        
        # Performance: Controle de arquivos processados
        self.files_to_move = []
        self.processed_dir = Path(self.input_folder) / 'Processados'
        
        # Cria pasta se não existir
        try:
            self.processed_dir.mkdir(parents=True, exist_ok=True)
        except Exception as e:
            print(f"Erro ao criar pasta Processados: {e}")
            self.processed_dir = None

    def load_data(self):
        print("="*80)
        print(f"PROCESSANDO CONSOLIDAÇÃO {self.marketplace_name.upper()} (Otimizado - Pathlib)...")
        
        input_path = Path(self.input_folder)
        if not input_path.exists():
            print(f"❌ Pasta de entrada não encontrada: {input_path}")
            return

        # Lista arquivos na raiz (ignora pastas)
        arquivos = [
            f for f in input_path.iterdir() 
            if f.is_file() and f.suffix.lower() in ['.csv', '.xlsx', '.xls']
        ]
        
        print(f"Encontrados {len(arquivos)} arquivos para processar.")
        
        for file_path in arquivos:
            try:
                # O método _read_file espera string ou path-like
                df = self._read_file(str(file_path))
                
                if df is not None and not df.empty:
                    # Padroniza colunas
                    df.columns = df.columns.str.strip()
                    self.dfs.append(df)
                    self.files_to_move.append(file_path) # Guarda objeto Path
                    print(f" -> Lido com sucesso: {file_path.name}")
                else:
                    print(f" -> Arquivo vazio ou ilegível (ignorado): {file_path.name}")
            except Exception as e:
                print(f"❌ ERRO CRÍTICO ao ler {file_path.name}: {e}")
                # Não adiciona a files_to_move

        if not self.dfs:
            print("❌ Nenhum arquivo novo processado.")
        else:
            self.df_final = pd.concat(self.dfs, ignore_index=True)

    def move_processed_files(self):
        """Move arquivos processados com sucesso para a pasta Processados"""
        if not self.files_to_move or not self.processed_dir:
            return

        print("\n" + "-"*40)
        print("Movendo arquivos processados...")
        count = 0
        for src_path in self.files_to_move:
            dst_path = self.processed_dir / src_path.name
            
            try:
                if dst_path.exists():
                    dst_path.unlink() # Remove destino se existir
                
                shutil.move(str(src_path), str(dst_path))
                count += 1
            except Exception as e:
                print(f"Erro ao mover {src_path.name}: {e}")
        
        print(f"Arquivos movidos: {count}/{len(self.files_to_move)}")
        self.files_to_move = [] # Limpa lista

    def _read_file(self, file_path):
        # Shopee header=0
        try:
            return pd.read_excel(file_path, sheet_name=0, header=0)
        except Exception as e:
            print(f"Erro ao ler {os.path.basename(file_path)}: {e}")
            return None

    def custom_preprocessing(self):
        # Filtro de Cancelados
        if 'Status do pedido' in self.df_final.columns:
            total_antes = len(self.df_final)
            self.df_final = self.df_final[~self.df_final['Status do pedido'].astype(str).str.contains('cancelado', case=False, na=False)]
            print(f"ℹ️  Linhas removidas (Cancelados): {total_antes - len(self.df_final)}")

        # Remoção de Colunas
        self.remove_columns(self.COLUNAS_REMOVER)

        # Padronização Produto
        if 'Nome do Produto' in self.df_final.columns:
            self.df_final.rename(columns={'Nome do Produto': 'Produto'}, inplace=True)
        
        if 'Número de referência SKU' in self.df_final.columns:
            self.df_final.rename(columns={'Número de referência SKU': 'SKU'}, inplace=True)

    def calculate_metrics(self):
        colunas_numericas = [
            'Valor estimado do frete', 'Desconto de Frete Aproximado', 'Taxa de transação',
            'Taxa de comissão', 'Taxa de comissão bruta', 'Taxa de serviço', 
            'Taxa de serviço bruta', 'Taxa de serviço líquida',
            'Total global', 'Reembolso Shopee',
            'Preço acordado', 'Número de produtos pedidos'
        ]
        
        for col in colunas_numericas:
            if col in self.df_final.columns:
                self.clean_numeric_col(col)

        # Cálculos Robusto
        val_frete = self.df_final['Valor estimado do frete'] if 'Valor estimado do frete' in self.df_final.columns else 0
        desc_frete = self.df_final['Desconto de Frete Aproximado'] if 'Desconto de Frete Aproximado' in self.df_final.columns else 0
        
        # Garante que são series/numericos para subtração
        if isinstance(val_frete, pd.Series):
             val_frete = pd.to_numeric(val_frete, errors='coerce').fillna(0)
        if isinstance(desc_frete, pd.Series):
             desc_frete = pd.to_numeric(desc_frete, errors='coerce').fillna(0)
             
        self.df_final['frete'] = (val_frete - desc_frete)
        if isinstance(self.df_final['frete'], pd.Series):
             self.df_final['frete'] = self.df_final['frete'].fillna(0.0)

        def get_series_abs(col_name):
            if col_name in self.df_final.columns:
                return pd.to_numeric(self.df_final[col_name], errors='coerce').fillna(0).abs()
            return 0.0

        taxa_transacao = get_series_abs('Taxa de transação')
        # Tenta comissão padrão ou bruta
        taxa_comissao = get_series_abs('Taxa de comissão') + get_series_abs('Taxa de comissão bruta')
        # Tenta serviço padrão, bruto ou líquido (usamos bruta + transacao usually, but let's be inclusive)
        # Na Shopee moderna, 'Taxa de serviço líquida' is what they take + 'Taxa de transação'
        taxa_servico = get_series_abs('Taxa de serviço') + get_series_abs('Taxa de serviço bruta')
        # Se liquida existir e bruta for 0, usa liquida?
        if get_series_abs('Taxa de serviço bruta').sum() == 0:
             taxa_servico += get_series_abs('Taxa de serviço líquida')
        
        self.df_final['taxas_totais'] = (taxa_transacao + taxa_comissao + taxa_servico)
        if isinstance(self.df_final['taxas_totais'], pd.Series):
            self.df_final['taxas_totais'] = self.df_final['taxas_totais'].fillna(0.0)

        # Faturamento
        if 'Total global' in self.df_final.columns:
             self.df_final['faturamento'] = pd.to_numeric(self.df_final['Total global'], errors='coerce').fillna(0.0)
        else:
             self.df_final['faturamento'] = 0.0

        # Reembolso
        self.df_final['reembolso'] = get_series_abs('Reembolso Shopee')

        # Contagem
        if 'Número de produtos pedidos' in self.df_final.columns:
             self.df_final['contagem_pedidos'] = pd.to_numeric(self.df_final['Número de produtos pedidos'], errors='coerce').fillna(0.0)
        else:
             self.df_final['contagem_pedidos'] = 0.0

        self.df_final['comissoes'] = (self.df_final['taxas_totais'] - self.df_final['reembolso'])
        if isinstance(self.df_final['comissoes'], pd.Series):
             self.df_final['comissoes'] = self.df_final['comissoes'].fillna(0.0)
             
        self.df_final['lucro_liquido'] = (self.df_final['faturamento'] - (self.df_final['comissoes'] + self.df_final['frete']))
        if isinstance(self.df_final['lucro_liquido'], pd.Series):
             self.df_final['lucro_liquido'] = self.df_final['lucro_liquido'].fillna(0.0)

        # ID Shopee -> Texto
        if 'ID do pedido' in self.df_final.columns:
            self.df_final.rename(columns={'ID do pedido': 'Id do Pedido Unificado'}, inplace=True)
            self.df_final['Id do Pedido Unificado'] = self.df_final['Id do Pedido Unificado'].astype(str)

    def extract_dates(self):
        # Tenta extrair da coluna primeiro
        extracted = False
        if 'Hora do pagamento do pedido' in self.df_final.columns:
            # Try to parse row by row or with a more robust method because self.df_final is concatenated from multiple files with potentially mixed formats
            def parse_date(x):
                s = str(x).strip()
                if not s or s == '-': return pd.NaT
                # ISO YYYY-MM-DD
                if s[:4].isdigit() and '-' in s[:5]:
                    return pd.to_datetime(s, errors='coerce')
                # BR DD/MM/YYYY
                return pd.to_datetime(s, dayfirst=True, errors='coerce')

            datas = self.df_final['Hora do pagamento do pedido'].apply(parse_date)
            
            if datas.notna().any():
                self.df_final['dia'] = datas.dt.day.astype('Int64')
                self.df_final['ano'] = datas.dt.year.astype('Int64')
                self.df_final['mes'] = datas.dt.month.map(self.MESES_MAPA).fillna('Desconhecido')
                extracted = True
                
                # Debug print for 2025.12 data
                mask_2025 = (self.df_final['ano'] == 2025) & (datas.dt.month == 12)
                if mask_2025.any():
                    print(f"✅ Found {mask_2025.sum()} rows for December 2025!")
                
                mask_apr = (self.df_final['ano'] == 2025) & (self.df_final['mes'] == 'Abril')
                if mask_apr.any():
                     print(f"⚠️ Still found {mask_apr.sum()} rows in April 2025. Sample: {self.df_final.loc[mask_apr, 'Hora do pagamento do pedido'].head(1).values}")

        # Fallback: Extrair do nome do arquivo (se disponível e não extraiu da coluna)
        # Assumindo que o processador tem acesso ao nome do arquivo atual processado
        # Infelizmente a estrutura atual concatena tudo antes.
        # Mas podemos iterar e preencher 'mes' e 'ano' DURANTE a leitura (load_data) ou inferir aqui se todos forem NaN.
        
        # Como load_data concatena, o ideal seria ter feito isso lá. 
        # MAS, verificamos o arquivo de Dezembro e ele TEM a coluna 'Hora do pagamento do pedido'.
        # O problema pode ser formato.
        
        if not extracted:
            self.df_final['dia'] = pd.NA
            self.df_final['mes'] = 'Desconhecido'
            self.df_final['ano'] = pd.NA

def processar_shopee():
    processor = ShopeeProcessor()
    processor.process()

if __name__ == "__main__":
    processar_shopee()