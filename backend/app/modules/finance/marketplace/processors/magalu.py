"""Processador Magalu - logica identica ao magalu_as.py original."""
from typing import Optional

import pandas as pd

from .base import MarketplaceProcessor

COLUNAS_REMOVER = [
    "Pedido de diversos pacotes?", "Quantidade de pacotes",
    "Total de parcelas (Forma de Pagamento 1)", "Valor total (Forma de Pagamento 1)",
    "Bandeira (Forma de pagamento 1)", "Código de Autorização (Forma de pagamento 1)",
    "Tipo de Integração (Forma de pagamento 1)", "Credenciadora (Forma de pagamento 1)",
    "Forma de pagamento 2", "Total de parcelas (Forma de Pagamento 2)",
    "Valor total (Forma de Pagamento 2)", "Bandeira (Forma de pagamento 2)",
    "Código de Autorização (Forma de pagamento 2)", "Tipo de Integração (Forma de pagamento 2)",
    "Credenciadora (Forma de pagamento 2)", "Nome do cliente", "CPF/CNPJ do Cliente",
    "% Taxa de antecipação", "Serviços de tecnologia (1)", "Serviços de intermediação (2)",
    "Intermediações financeiras (MDR) (3)", "Previsão de liberação de recebível",
]

MESES_MAP_LOCAL = {
    1: "Janeiro", 2: "Fevereiro", 3: "Março", 4: "Abril", 5: "Maio", 6: "Junho",
    7: "Julho", 8: "Agosto", 9: "Setembro", 10: "Outubro", 11: "Novembro", 12: "Dezembro",
}


class MagaluProcessor(MarketplaceProcessor):
    marketplace_name = "Magalu"

    def _read_bytes(self, file_bytes: bytes, filename: str) -> Optional[pd.DataFrame]:
        # Magalu costuma vir em Excel, mas mantemos CSV como fallback.
        df = self._read_excel_bytes(file_bytes, header=0)
        if df is not None and not df.empty:
            return df

        df_csv = self._read_csv_bytes(file_bytes, sep=",", encoding="utf-8")
        if df_csv is not None and not df_csv.empty:
            return df_csv
        return self._read_csv_bytes(file_bytes, sep=";", encoding="latin-1")

    def _filter_cancelations(self) -> None:
        for col in self.df.columns:
            norm = (
                str(col).lower().strip()
                .replace("í", "i").replace("ú", "u").replace("é", "e")
                .replace("á", "a").replace("ó", "o").replace("ç", "c")
            )
            if norm in ("ultimo evento", "status", "status do pedido"):
                self.df = self.df[
                    ~self.df[col]
                    .astype(str)
                    .str.contains(r"cancel|devolv|reembols|estorn", case=False, na=False, regex=True)
                ]
                break

    def _custom_preprocessing(self) -> None:
        def normalize_col(c: str) -> str:
            c = str(c).lower().strip()
            c = c.replace('í', 'i').replace('é', 'e').replace('á', 'a').replace('ó', 'o').replace('ú', 'u')
            c = c.replace('ã', 'a').replace('õ', 'o').replace('ç', 'c')
            return c

        self.df.columns = [normalize_col(c) for c in self.df.columns]

        col_remover = [normalize_col(c) for c in COLUNAS_REMOVER]
        self._remove_columns(col_remover)

        mapping = {
            'data do pacote': 'data do pedido',
            'numero do pedido': 'id do pedido unificado',
            'valor total dos itens do pedido': 'faturamento',
            'valor total do item': 'faturamento',
            'valor total do pacote': 'faturamento',
            'valor bruto do pedido': 'faturamento',
            'titulo do produto': 'produto',
            'quantidade de itens do pacote': 'qtd_pacote',
            'quantidade de itens': 'qtd_pacote'
        }
        
        for old_col, new_col in mapping.items():
            if old_col in self.df.columns:
                if new_col in self.df.columns:
                    self.df[new_col] = self.df[new_col].fillna(self.df[old_col])
                    self.df.drop(columns=[old_col], inplace=True)
                else:
                    self.df.rename(columns={old_col: new_col}, inplace=True)

        if "produto" in self.df.columns:
             self.df.rename(columns={"produto": "Produto"}, inplace=True)

        self._service_fee_cols = [
            c for c in [
                'servicos do marketplace (1+2+3+4) (forma de pagamento 1)',
                'servicos do marketplace (1+2+3+4) (forma de pagamento 2)',
                'servicos do marketplace (1+2+3) (forma de pagamento 1)',
                'servicos do marketplace (1+2+3) (forma de pagamento 2)',
                'servicos do marketplace (1+2+3+4)',
                'servicos do marketplace (1+2+3)',
                'taxa de comissao',
            ] if c in self.df.columns
        ]
        self._fixed_fee_cols = [
            c for c in [
                'tarifa fixa (forma de pagamento 1)',
                'tarifa fixa (forma de pagamento 2)',
                'tarifa fixa',
            ] if c in self.df.columns
        ]
        self._has_commission_cols = bool(self._service_fee_cols or self._fixed_fee_cols)

        essential_cols = [
            'faturamento',
            'coparticipacao de fretes estimada',
            'valor liquido estimado a receber',
            'data do pedido',
            'id do pedido unificado'
        ]
        for c in essential_cols:
            if c not in self.df.columns:
                self.df[c] = 0.0

    def _calculate_metrics(self) -> None:
        cols_numericas = [
            'faturamento',
            'coparticipacao de fretes estimada',
            'valor liquido estimado a receber',
            *getattr(self, '_service_fee_cols', []),
            *getattr(self, '_fixed_fee_cols', []),
        ]
        for c in cols_numericas:
            self._clean_numeric_col(c)

        self.df["frete"] = pd.to_numeric(self.df["coparticipacao de fretes estimada"], errors="coerce").fillna(0.0).abs()

        comissoes_series = pd.Series(0.0, index=self.df.index)
        for c in [*getattr(self, '_service_fee_cols', []), *getattr(self, '_fixed_fee_cols', [])]:
            comissoes_series = comissoes_series + pd.to_numeric(self.df[c], errors="coerce").fillna(0.0).abs()
        self.df["comissoes"] = comissoes_series

        if not getattr(self, '_has_commission_cols', False):
            mask_missing = (self.df['comissoes'] == 0) & (self.df['faturamento'] > 0)
            if mask_missing.any():
                self.df.loc[mask_missing, 'comissoes'] = (self.df.loc[mask_missing, 'faturamento'] * 0.16) + 5.0
            
        self.df['outros'] = 0.0

        if 'valor liquido estimado a receber' in self.df.columns and (self.df['valor liquido estimado a receber'] > 0).any():
             self.df['lucro_liquido'] = self.df['valor liquido estimado a receber']
        else:
             self.df['lucro_liquido'] = self.df['faturamento'] - self.df['comissoes'] - self.df['frete']

        if 'qtd_pacote' in self.df.columns:
            self.df['contagem_pedidos'] = pd.to_numeric(self.df['qtd_pacote'], errors="coerce").fillna(1)
        else:
            self.df['contagem_pedidos'] = 1

        if "id do pedido unificado" in self.df.columns:
            self.df.rename(columns={"id do pedido unificado": "Id do Pedido Unificado"}, inplace=True)
            self.df["Id do Pedido Unificado"] = (
                self.df["Id do Pedido Unificado"]
                .astype(str)
                .str.replace("LU-", "", regex=False)
                .str.strip()
            )

    def _extract_dates(self) -> None:
        if "data do pedido" not in self.df.columns:
            self.df["dia"] = pd.NA
            self.df["mes"] = "Desconhecido"
            self.df["ano"] = pd.NA
            return

        def _extrair(data_x: object) -> pd.Series:
            try:
                if isinstance(data_x, pd.Timestamp):
                    dt = data_x
                else:
                    s = str(data_x).split(" ")[0]
                    if "/" in s:
                        dt = pd.to_datetime(s, dayfirst=True, errors="coerce")
                    else:
                        dt = pd.to_datetime(s, errors="coerce")
                        
                if pd.isna(dt):
                    return pd.Series([None, None, None])
                    
                meses = {1:'Janeiro',2:'Fevereiro',3:'Março',4:'Abril',5:'Maio',6:'Junho',7:'Julho',8:'Agosto',9:'Setembro',10:'Outubro',11:'Novembro',12:'Dezembro'}
                return pd.Series([dt.day, meses.get(dt.month), dt.year])
            except Exception:
                return pd.Series([None, None, None])

        res = self.df["data do pedido"].apply(_extrair)
        if isinstance(res, pd.DataFrame):
            self.df["dia"] = res[0].values
            self.df["mes"] = res[1].values
            self.df["ano"] = res[2].values
        else:
            self.df["dia"] = res.str[0].values
            self.df["mes"] = res.str[1].values
            self.df["ano"] = res.str[2].values
            
        self.df["dia"] = self.df["dia"].astype("Int64")
        self.df["ano"] = self.df["ano"].astype("Int64")
