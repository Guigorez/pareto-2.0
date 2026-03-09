import pandas as pd
import os
import os
import shutil
from pathlib import Path
from marketplace_base_as import MarketplaceBase

class AmazonProcessor(MarketplaceBase):
    def __init__(self):
        super().__init__(
            marketplace_name='Amazon',
            input_folder=r'Dados\AnimoShop\planilhas\Amazon',
            output_folder=r'Dados\AnimoShop\planilhas limpas',
            final_filename='amazon_consolidado_final.csv'
        )
        self.TIPOS_MANTER = ['Reembolso', 'Serviços de Envio', 'Pedido', 'Reembolsos', 'Reembolso de estorno']
        self.COLUNAS_EXCLUIR = ['mercado', 'id de liquidação', 'data/hora', 'atendimento']
        self.RENOMEAR = {
            'id do pedido': 'Id do Pedido Unificado',
            'estado do pedido': 'UF',
            'cidade do pedido': 'Cidade',
            'descrição': 'Produto',
            'postal do pedido': 'CEP',
            'quantidade': 'Contagem de pedidos',
            'tipo': 'Status',
            'sku': 'SKU',
            'tipo de conta': 'Metodo de pagamento',
        }
        self.MESES_MAPA = {
            'jan': 'Janeiro', 'fev': 'Fevereiro', 'mar': 'Março', 'abr': 'Abril',
            'mai': 'Maio', 'jun': 'Junho', 'jul': 'Julho', 'ago': 'Agosto',
            'set': 'Setembro', 'out': 'Outubro', 'nov': 'Novembro', 'dez': 'Dezembro',
            '1': 'Janeiro', '01': 'Janeiro', '2': 'Fevereiro', '02': 'Fevereiro',
            '3': 'Março', '03': 'Março', '4': 'Abril', '04': 'Abril',
            '5': 'Maio', '05': 'Maio', '6': 'Junho', '06': 'Junho',
            '7': 'Julho', '07': 'Julho', '8': 'Agosto', '08': 'Agosto',
            '9': 'Setembro', '09': 'Setembro', '10': 'Outubro', '11': 'Novembro', '12': 'Dezembro'
        }
        
        # Performance: Controle de arquivos processados
        self.files_to_move = []
        self.processed_dir = Path(self.input_folder) / 'Processados'
        
        # Cria pasta se não existir
        try:
            self.processed_dir.mkdir(parents=True, exist_ok=True)
        except Exception as e:
            print(f"Erro ao criar pasta Processados: {e}")
            self.processed_dir = None

    def _read_file(self, file_path):
        print(f" -> Lendo Amazon (Custom): {os.path.basename(file_path)}")
        try:
            # Tenta ler pulando as linhas de cabeçalho da Amazon (geralmente as primeiras ~7-8 linhas são metadados)
            with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                lines = f.readlines()
            
            header_idx = -1
            for i, line in enumerate(lines[:15]):
                low_line = line.lower()
                if 'data/hora' in low_line or 'data-hora' in low_line or 'date/time' in low_line:
                    header_idx = i
                    break
            
            if header_idx == -1:
                return super()._read_file(file_path)

            # Reconstrói o CSV
            import io
            cleaned_lines = []
            for line in lines[header_idx:]:
                line = line.strip().rstrip(';')
                # Se a linha inteira estiver entre aspas, remove
                if line.startswith('"') and line.endswith('"'):
                    line = line[1:-1]
                
                # Amazon bug: ""field"" -> "field" ou field. 
                # Se removermos as aspas externas acima, as internas ficam ""field"".
                # Vamos simplificar: se houver "" , troca por "
                line = line.replace('""', '"')
                
                cleaned_lines.append(line)
            
            csv_data = "\n".join(cleaned_lines)
            # Agora tenta ler com quotechar='"' padrão
            df = pd.read_csv(io.StringIO(csv_data), sep=',', quotechar='"', engine='python', on_bad_lines='skip')
            df.columns = [c.replace('"', '').strip() for c in df.columns]
            return df
        except Exception as e:
            print(f" ❌ Erro customizado Amazon: {e}")
            return super()._read_file(file_path)

    def load_data(self):
        """
        Carrega dados de todos os arquivos na pasta de entrada.
        Sobrescreve o método base para lidar com a lógica de movimentação de arquivos.
        """
        input_path = Path(self.input_folder)
        if not input_path.exists():
            print(f" ❌ Pasta de entrada não encontrada: {self.input_folder}")
            return

        self.dfs = []
        self.files_to_move = [] # Resetar para cada chamada de load_data

        # Lista arquivos na raiz (ignora pastas)
        # Path.glob('*') pega tudo, filtramos por is_file() e extensão
        arquivos = [
            f for f in input_path.iterdir() 
            if f.is_file() and f.suffix.lower() in ['.csv', '.xlsx', '.xls']
        ]
        
        print(f"Encontrados {len(arquivos)} arquivos para processar.")
        
        for file_path in arquivos:
            try:
                # O método _read_file espera string ou path-like dependendo do pandas version, 
                # mas vamos garantir string padrão se necessário ou passar objeto Path (pandas aceita)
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
            self.df_final = pd.DataFrame() # Garante que df_final é um DataFrame vazio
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

    def custom_preprocessing(self):
        # Filtros específicos
        if 'tipo' in self.df_final.columns:
            self.df_final = self.df_final[self.df_final['tipo'].isin(self.TIPOS_MANTER)]
        
        if 'descrição' in self.df_final.columns:
            self.df_final = self.df_final[~self.df_final['descrição'].str.contains('Estorno do frete', case=False, na=False)]

        # Renomeação
        self.rename_columns(self.RENOMEAR)
        
        # Remoção de colunas
        self.remove_columns(self.COLUNAS_EXCLUIR)

    def calculate_metrics(self):
        # Conversão de Valores
        cols_valor = ['taxas de outras transações', 'créditos de remessa', 'tarifas de venda', 'vendas do produto', 'descontos promocionais']
        for col in cols_valor:
            self.clean_numeric_col(col)

        # Cálculos Financeiros
        self.df_final['frete'] = self.df_final['taxas de outras transações'] + self.df_final['créditos de remessa']
        self.df_final['comissoes'] = self.df_final['tarifas de venda']
        self.df_final['faturamento'] = self.df_final['vendas do produto'] + self.df_final['descontos promocionais']
        self.df_final['custo_operacional'] = self.df_final['comissoes'] + self.df_final['frete']
        self.df_final['lucro_liquido'] = self.df_final['faturamento'] + self.df_final['custo_operacional']
        
        # Contagem de Pedidos (Lógica específica Amazon)
        if 'Status' in self.df_final.columns:
            self.df_final['contagem_pedidos'] = (self.df_final['Status'] == 'Pedido').astype(int)

    def extract_dates(self):
        # Amazon usa coluna 'data/hora' que foi removida no custom_preprocessing, mas precisamos dela antes?
        # Ops, removemos 'data/hora' no custom_preprocessing. Precisamos extrair antes de remover ou garantir que não removemos antes.
        # CORREÇÃO: A lista COLUNAS_EXCLUIR tem 'data/hora'.
        # O método custom_preprocessing roda ANTES de calculate_metrics e extract_dates no base.process().
        # Então preciso ajustar a ordem ou não remover 'data/hora' lá.
        # Melhor: sobrescrever process() ou ajustar custom_preprocessing para não remover data/hora ainda.
        # Mas o base chama remove_columns dentro de custom_preprocessing se eu chamar.
        
        # Vamos ajustar: A data original estava em 'data/hora'.
        # Se eu já removi, perdi.
        # Vou recarregar a coluna se necessário ou mudar a lógica.
        # No código original, ele extrai datas ANTES de drop.
        pass

    # Sobrescrevendo process para garantir a ordem correta da Amazon que é chata
    def process(self):
        self.load_data()
        if self.df_final.empty: return

        # 1. Filtros (antes de rename)
        if 'tipo' in self.df_final.columns:
            self.df_final = self.df_final[self.df_final['tipo'].isin(self.TIPOS_MANTER)]
        if 'descrição' in self.df_final.columns:
            self.df_final = self.df_final[~self.df_final['descrição'].str.contains('Estorno do frete', case=False, na=False)]

        # 2. Extração de Datas (Antes de qualquer rename/drop que possa afetar)
        if 'data/hora' in self.df_final.columns:
            # Regex altamente robusto para:
            # - 03/12/2025
            # - 3 de dez. de 2025
            # - 1 de jan de 2025
            # - 2025-12-01
            
            # Try to parse row by row or with a more robust method
            def parse_date(x):
                s = str(x).strip()
                if not s or s == '-': return pd.NaT
                if s[:4].isdigit() and '-' in s[:5]:
                    return pd.to_datetime(s, errors='coerce')
                return pd.to_datetime(s, dayfirst=True, errors='coerce')

            datas_proc = self.df_final['data/hora'].apply(parse_date)
            
            if datas_proc.notna().any():
                self.df_final['dia'] = datas_proc.dt.day.astype('Int64')
                self.df_final['ano'] = datas_proc.dt.year.astype('Int64')
                self.df_final['mes'] = datas_proc.dt.month.map(self.MESES_MAPA).fillna('Desconhecido')
            else:
                # Regex fallback (handles "3 de dez. de 2025")
                regex_data = r'(\d{1,2})\s+de\s+([a-zA-ZçÇ]+)\.?\s+de\s+(\d{4})'
                datas_extraidas = self.df_final['data/hora'].astype(str).str.lower().str.extract(regex_data)
                
                if not datas_extraidas.empty:
                    self.df_final['dia'] = pd.to_numeric(datas_extraidas[0], errors='coerce').astype('Int64')
                    self.df_final['ano'] = pd.to_numeric(datas_extraidas[2], errors='coerce').astype('Int64')
                    
                    # Normaliza mes
                    mes_raw = datas_extraidas[1].str.replace('.', '', regex=False).str.strip()
                    self.df_final['mes'] = mes_raw.map(self.MESES_MAPA)
                    
                    # Fallback para nomes curtos (dez. -> dez -> Dezembro)
                    mask_desc = self.df_final['mes'].isna()
                    if mask_desc.any():
                        self.df_final.loc[mask_desc, 'mes'] = mes_raw[mask_desc].str[:3].map(self.MESES_REGEX if hasattr(self, 'MESES_REGEX') else self.MESES_MAPA)
                    
                    self.df_final['mes'] = self.df_final['mes'].fillna('Desconhecido')

        # Fallback Final: Se ainda houver 'Desconhecido', tenta inferir do nome do arquivo
        # Como MarketplaceBase lê vário arquivos, o ideal é injetar isso no load_data.
        # Mas para simplificar, se TODOS forem Desconhecido ou majoritariamente, poderiamos tentar algo aqui.
        # Por enquanto, confiamos no regex ajustado.

        # Debug logging 
        counts = self.df_final['mes'].value_counts()
        print(f"   [DATES] Distribuição de meses: {counts.to_dict()}")

        # 3. Rename
        self.rename_columns(self.RENOMEAR)

        # 4. Cálculos
        self.calculate_metrics()

        # 5. Remove Colunas (Agora seguro)
        self.remove_columns(self.COLUNAS_EXCLUIR)

        # 6. Finalização Padrão
        self.standardize_product_name()
        
        # Arredondamento
        cols_fin = ['frete', 'comissoes', 'faturamento', 'custo_operacional', 'lucro_liquido']
        for c in cols_fin:
            if c in self.df_final.columns:
                self.df_final[c] = self.df_final[c].round(2)

        self.save_and_segregate()
        self.print_summary()
        
        # Finaliza movendo arquivos
        self.move_processed_files()

def processar_amazon():
    processor = AmazonProcessor()
    processor.process()

if __name__ == "__main__":
    processar_amazon()