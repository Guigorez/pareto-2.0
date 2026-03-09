import pandas as pd
import os
import shutil
import warnings
from pathlib import Path

# Ignora avisos desnecessários
warnings.filterwarnings('ignore')

class MarketplaceBase:
    def __init__(self, marketplace_name, input_folder, output_folder, final_filename):
        self.marketplace_name = marketplace_name
        self.input_folder = input_folder
        self.output_folder = output_folder
        self.final_filename = final_filename
        self.dfs = []
        self.df_final = pd.DataFrame()
        
        # Mapa de meses para conversão de número para nome em português
        self.MESES_MAPA = {
            1: 'Janeiro', 2: 'Fevereiro', 3: 'Março', 4: 'Abril',
            5: 'Maio', 6: 'Junho', 7: 'Julho', 8: 'Agosto',
            9: 'Setembro', 10: 'Outubro', 11: 'Novembro', 12: 'Dezembro'
        }

        # Performance: Controle de arquivos processados
        self.files_to_move = []
        self.processed_dir = Path(self.input_folder) / 'Processados'
        
        # Cria pasta se não existir e se input_folder for válido
        if self.input_folder:
            try:
                self.processed_dir.mkdir(parents=True, exist_ok=True)
            except Exception as e:
                print(f"Erro ao criar pasta Processados: {e}")
                self.processed_dir = None

    def _read_file(self, file_path):
        """
        Método genérico para ler arquivos. Pode ser sobrescrito se necessário.
        Tenta ler Excel e CSV com diferentes encodings.
        """
        try:
            if str(file_path).endswith(('.xlsx', '.xls')):
                return pd.read_excel(file_path)
            elif str(file_path).endswith('.csv'):
                try:
                    return pd.read_csv(file_path, encoding='utf-8-sig', sep=None, engine='python')
                except:
                    return pd.read_csv(file_path, encoding='latin-1', sep=None, engine='python')
        except Exception as e:
            print(f"Erro ao ler {os.path.basename(file_path)}: {e}")
            return None
        return None

    def load_data(self):
        print("="*80)
        print(f"PROCESSANDO CONSOLIDAÇÃO {self.marketplace_name.upper()} (Base)...")
        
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
                # _read_file pode esperar string ou Path
                df = self._read_file(str(file_path))
                
                if df is not None:
                    # Padroniza colunas para evitar problemas de espaço
                    df.columns = df.columns.astype(str).str.strip()
                    self.dfs.append(df)
                    self.files_to_move.append(file_path)
                    print(f" -> Lido com sucesso: {file_path.name}")
            except Exception as e:
                print(f"❌ Erro ao ler {file_path.name}: {e}")

        if not self.dfs:
            print("❌ Nenhum arquivo processado.")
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
                
                # Garante que src_path é Path
                if not isinstance(src_path, Path):
                    src_path = Path(src_path)
                    
                if src_path.exists():
                    shutil.move(str(src_path), str(dst_path))
                    count += 1
            except Exception as e:
                print(f"Erro ao mover {src_path.name}: {e}")
        
        print(f"Arquivos movidos: {count}/{len(self.files_to_move)}")
        self.files_to_move = [] # Limpa lista

    def filter_cancelations(self):
        """Implementar nas classes filhas se necessário"""
        pass

    def remove_columns(self, columns_to_remove):
        if not self.df_final.empty:
            # Normaliza para evitar erros de case
            cols_existing = set(self.df_final.columns)
            cols_drop = [c for c in columns_to_remove if c in cols_existing]
            
            # Tenta também remover ignorando case se não achou exato (opcional, mas seguro)
            if not cols_drop:
                cols_lower = {c.lower(): c for c in self.df_final.columns}
                for c_rem in columns_to_remove:
                    if c_rem.lower() in cols_lower:
                        cols_drop.append(cols_lower[c_rem.lower()])
            
            self.df_final.drop(columns=cols_drop, errors='ignore', inplace=True)

    def rename_columns(self, map_rename):
        if not self.df_final.empty:
            self.df_final.rename(columns=map_rename, inplace=True)

    def clean_numeric_col(self, col_name):
        """Converte coluna para float, tratando R$ e ,"""
        if col_name in self.df_final.columns:
             # Remove R$, espaços, pontos (separador de milhar) e troca vírgula por ponto
             s = self.df_final[col_name].astype(str).str.replace('R$', '', regex=False).str.replace(' ', '', regex=False).str.strip()
             # Lógica: Se tem vírgula, assume que ponto é milhar. Remove ponto, troca vírgula por ponto.
             # Se NÃO tem vírgula, mas tem ponto, assume que ponto é decimal (formato US).
             
             mask_comma = s.str.contains(',', regex=False)
             
             # Para quem tem vírgula: remove pontos, troca vírgula por ponto
             s_br = s[mask_comma].str.replace('.', '', regex=False).str.replace(',', '.', regex=False)
             # Para quem não tem vírgula: mantém como está (assume ponto decimal ou inteiro)
             s_us = s[~mask_comma]
             
             self.df_final.loc[mask_comma, col_name] = s_br
             self.df_final.loc[~mask_comma, col_name] = s_us

             self.df_final[col_name] = pd.to_numeric(self.df_final[col_name], errors='coerce').fillna(0.0)
        else:
            self.df_final[col_name] = 0.0

    def calculate_metrics(self):
        """Implementar nas classes filhas"""
        pass

    def extract_dates(self):
        """Implementar nas classes filhas"""
        pass

    def standardize_product_name(self):
        """Garante que a coluna de produto se chame 'Produto'"""
        # Tenta variações comuns se 'Produto' não existir
        if 'Produto' not in self.df_final.columns:
            for possible in ['produto', 'Título do anúncio', 'Nome do Produto', 'Título do produto', 'TÃ­tulo do produto']:
                if possible in self.df_final.columns:
                    self.df_final.rename(columns={possible: 'Produto'}, inplace=True)
                    break

    def save_and_segregate(self):
        if self.df_final.empty:
            return

        # Garante diretório de saída
        if not os.path.exists(self.output_folder):
            os.makedirs(self.output_folder)

        # Adiciona coluna MarketPlace
        self.df_final['MarketPlace'] = self.marketplace_name

        # Segregação Airfryer
        # Segregação Novoon (Airfryer + Mixers)
        if 'Produto' in self.df_final.columns:
            # Regex para capturar Airfryer ou Mixer (case insensitive)
            mask_novoon = self.df_final['Produto'].astype(str).str.contains(r'air\s*fryer|mixer|misturador', case=False, na=False)
            
            df_novoon = self.df_final[mask_novoon].copy()
            df_animoshop = self.df_final[~mask_novoon].copy()
            
            # Salva AnimoShop (Principal) na pasta de saída padrão
            path_animoshop = os.path.join(self.output_folder, self.final_filename)
            df_animoshop.to_csv(path_animoshop, index=False, encoding='utf-8-sig', float_format='%.2f')
            
            # Salva Novoon na pasta "Novoon na AnimoShop"
            novoon_folder = os.path.join(os.path.dirname(self.output_folder), "Novoon na AnimoShop")
            if not os.path.exists(novoon_folder):
                os.makedirs(novoon_folder)
                
            # Nome do arquivo: novoon_shopee.csv, etc.
            filename_novoon = f"novoon_{self.marketplace_name.lower().replace(' ', '_')}.csv"
            path_novoon = os.path.join(novoon_folder, filename_novoon)
            df_novoon.to_csv(path_novoon, index=False, encoding='utf-8-sig', float_format='%.2f')
            
            print(f"   [SEGREGAÇÃO] AnimoShop: {len(df_animoshop)} | Novoon (AF/Mixer): {len(df_novoon)}")
            print(f"   -> Salvo em: {path_novoon}")
            
            # Atualiza o dataframe final para conter apenas os dados da ANIMOSHOP
            # O retorno deste script deve ser apenas AnimoShop, pois o ETL Novoon será tratado à parte ou em tabelas separadas
            self.df_final = df_animoshop
        else:
            path_principal = os.path.join(self.output_folder, self.final_filename)
            self.df_final.to_csv(path_principal, index=False, encoding='utf-8-sig', float_format='%.2f')
            print(f"   [SALVO] Arquivo único: {len(self.df_final)}")

    def print_summary(self):
        if self.df_final.empty:
            return
        
        print("\n" + "="*80)
        print(f"Resumo Final ({self.marketplace_name}):")
        if 'faturamento' in self.df_final.columns:
            print(f"  - Faturamento total: R$ {self.df_final['faturamento'].sum():,.2f}")
        if 'comissoes' in self.df_final.columns:
            try:
                print(f"  - Comissões total: R$ {self.df_final['comissoes'].sum():,.2f}")
            except: pass
        if 'lucro_liquido' in self.df_final.columns:
            try:
                print(f"  - Lucro líquido: R$ {self.df_final['lucro_liquido'].sum():,.2f}")
            except: pass
        print("="*80)

    def process(self):
        self.load_data()
        if self.df_final.empty:
            return
        
        self.filter_cancelations()
        self.standardize_product_name() # Tenta padronizar antes de remover colunas, caso o nome original esteja na lista de remover (pouco provável, mas seguro)
        
        # Hooks para lógica específica
        self.custom_preprocessing()
        
        self.calculate_metrics()
        self.extract_dates()
        
        # Arredondamento final padrão
        cols_fin = ['faturamento', 'frete', 'comissoes', 'lucro_liquido']
        for c in cols_fin:
            if c in self.df_final.columns:
                try:
                    self.df_final[c] = self.df_final[c].round(2)
                except: pass

        self.save_and_segregate()
        self.print_summary()

