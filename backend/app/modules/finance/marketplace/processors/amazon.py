"""Processador Amazon - logica identica ao amazon_as.py original."""
import io
from typing import Optional

import pandas as pd

from .base import MESES_MAPA, MarketplaceProcessor

MESES_ABBR = {
    "jan": "Janeiro", "fev": "Fevereiro", "mar": "Março", "abr": "Abril",
    "mai": "Maio", "jun": "Junho", "jul": "Julho", "ago": "Agosto",
    "set": "Setembro", "out": "Outubro", "nov": "Novembro", "dez": "Dezembro",
    "1": "Janeiro", "01": "Janeiro", "2": "Fevereiro", "02": "Fevereiro",
    "3": "Março", "03": "Março", "4": "Abril", "04": "Abril",
    "5": "Maio", "05": "Maio", "6": "Junho", "06": "Junho",
    "7": "Julho", "07": "Julho", "8": "Agosto", "08": "Agosto",
    "9": "Setembro", "09": "Setembro", "10": "Outubro",
    "11": "Novembro", "12": "Dezembro",
}

TIPOS_MANTER = ["Reembolso", "Serviços de Envio", "Pedido", "Reembolsos", "Reembolso de estorno"]

RENOMEAR = {
    "id do pedido": "Id do Pedido Unificado",
    "order id": "Id do Pedido Unificado",
    "order-id": "Id do Pedido Unificado",
    "estado do pedido": "UF",
    "ship-state": "UF",
    "cidade do pedido": "Cidade",
    "ship-city": "Cidade",
    "descrição": "Produto",
    "descrio": "Produto",
    "description": "Produto",
    "postal do pedido": "CEP",
    "ship-postal-code": "CEP",
    "quantidade": "Contagem de pedidos",
    "quantity": "Contagem de pedidos",
    "tipo": "Status",
    "transaction-type": "Status",
    "sku": "SKU",
    "tipo de conta": "Metodo de pagamento",
}

COLUNAS_EXCLUIR = ["mercado", "id de liquidação", "data/hora", "atendimento"]


class AmazonProcessor(MarketplaceProcessor):
    marketplace_name = "Amazon"

    def _read_bytes(self, file_bytes: bytes, filename: str) -> Optional[pd.DataFrame]:
        """Leitura customizada Amazon: detecta linha de header nos metadados e limpa quotes."""
        try:
            required_groups = [
                ["data/hora", "date/time", "date-time"],
                ["id do pedido", "order id", "order-id"],
                ["tipo", "transaction-type", "tipo-de-transacao"],
                ["vendas do produto", "product-sales"],
            ]

            if filename.lower().endswith(('.xlsx', '.xls')):
                df_raw = self._read_excel_bytes(file_bytes, header=None)
                if df_raw is None or df_raw.empty:
                    return None
                header_idx = -1
                for i in range(min(30, len(df_raw))):
                    row_text = " ".join([str(val).lower() for val in df_raw.iloc[i] if pd.notna(val)])
                    matches = sum(1 for group in required_groups if any(token in row_text for token in group))
                    valid_cols = sum(1 for val in df_raw.iloc[i] if pd.notna(val) and str(val).strip() != "")
                    if matches >= 3 and valid_cols >= 8:
                        header_idx = i
                        break
                
                if header_idx != -1:
                    df = self._read_excel_bytes(file_bytes, header=header_idx)
                    if df is not None:
                        df.columns = [str(c).replace('"', '').strip().lower() for c in df.columns]
                        return df
                return None

            # Fallback for CSV
            text = file_bytes.decode("utf-8", errors="ignore")
            lines = text.splitlines()

            header_idx = -1
            for i, line in enumerate(lines[:30]):
                low = line.lower()
                matches = sum(1 for group in required_groups if any(token in low for token in group))
                if matches >= 3 and low.count(",") >= 8:
                    header_idx = i
                    break

            if header_idx == -1:
                df = self._read_csv_bytes(file_bytes)
                if df is not None:
                    df.columns = [str(c).replace('"', '').strip().lower() for c in df.columns]
                return df

            csv_data = "\n".join(line.rstrip(";") for line in lines[header_idx:])
            df = pd.read_csv(
                io.StringIO(csv_data),
                sep=',',
                quotechar='"',
                engine='python',
                on_bad_lines='skip'
            )
            # Limpa quotes residuais nos nomes das colunas e padroniza para minusculo
            df.columns = [c.replace('"', '').strip().lower() for c in df.columns]
            return df
        except Exception:
            return None

    def _filter_cancelations(self) -> None:
        # Amazon: padroniza colunas para minusculo e filtra por tipo de transacao
        self.df.columns = [str(c).strip().lower() for c in self.df.columns]
        if "tipo" in self.df.columns:
            tipos_manter_lower = [t.lower() for t in TIPOS_MANTER]
            self.df = self.df[self.df["tipo"].astype(str).str.lower().isin(tipos_manter_lower)]
        if "descrição" in self.df.columns:
            self.df = self.df[
                ~self.df["descrição"].astype(str).str.contains("Estorno do frete", case=False, na=False)
            ]

    def _custom_preprocessing(self) -> None:
        # Extrai datas ANTES de renomear/dropar colunas (padrao do original)
        self._extract_dates_early()
        self.df.rename(columns=RENOMEAR, inplace=True)
        self._remove_columns(COLUNAS_EXCLUIR)

    def _extract_dates_early(self) -> None:
        """Extrai datas da coluna 'data/hora' antes de ela ser removida."""
        if "data/hora" not in self.df.columns:
            return

        def _parse(x: object) -> pd.Timestamp:
            s = str(x).strip().lower()
            if not s or s == "-":
                return pd.NaT

            import re
            match = re.search(r'(\d{1,2})\s+de\s+([a-zçáéíóú]+)\.?\s+de\s+(\d{4})', s)
            if match:
                dia = int(match.group(1))
                mes_str = match.group(2).replace('.', '')
                ano = int(match.group(3))
                
                mes_map_pt = {
                    'jan': 1, 'fev': 2, 'mar': 3, 'abr': 4, 'mai': 5, 'jun': 6,
                    'jul': 7, 'ago': 8, 'set': 9, 'out': 10, 'nov': 11, 'dez': 12,
                    'janeiro': 1, 'fevereiro': 2, 'março': 3, 'abril': 4, 'maio': 5, 'junho': 6,
                    'julho': 7, 'agosto': 8, 'setembro': 9, 'outubro': 10, 'novembro': 11, 'dezembro': 12
                }
                mes_num = mes_map_pt.get(mes_str)
                if not mes_num and len(mes_str) >= 3:
                    mes_num = mes_map_pt.get(mes_str[:3])
                    
                if mes_num:
                    try: 
                        return pd.Timestamp(year=ano, month=mes_num, day=dia)
                    except (ValueError, TypeError): 
                        return pd.NaT

            if s[:4].isdigit() and "-" in s[:5]:
                return pd.to_datetime(s, errors="coerce")
            return pd.to_datetime(s, dayfirst=True, errors="coerce")

        datas_proc = self.df["data/hora"].apply(_parse)
        self.df["dia"] = datas_proc.dt.day.astype("Int64")
        self.df["ano"] = datas_proc.dt.year.astype("Int64")
        self.df["mes"] = datas_proc.dt.month.map(MESES_MAPA)

        # Fallback para nome do arquivo
        mask_fail = self.df['mes'].isna() | (self.df['mes'] == 'Desconhecido')
        if mask_fail.any():
            forced_year = getattr(self, "_forced_year", None)
            forced_month = getattr(self, "_forced_month_num", None)
            if forced_year and forced_month:
                self.df.loc[mask_fail, 'ano'] = forced_year
                self.df.loc[mask_fail, 'mes'] = MESES_MAPA.get(forced_month, 'Desconhecido')
                # O dia mantemos NA ou 1
                mask_no_day = self.df['dia'].isna()
                if mask_no_day.any():
                    self.df.loc[mask_no_day & mask_fail, 'dia'] = 1

        self.df["mes"] = self.df["mes"].fillna("Desconhecido")
        self._dates_extracted = True

    def _calculate_metrics(self) -> None:
        cols_valor = [
            'taxas de outras transações', 'taxas de outras transaes', 'other-transaction-fees',
            'créditos de remessa', 'crditos de remessa', 'shipping-credits',
            'tarifas de venda', 'selling-fees',
            'vendas do produto', 'product-sales',
            'descontos promocionais', 'promotional-discounts',
            'outro', 'other', 'outros'
        ]
        for col in cols_valor:
            self._clean_numeric_col(col)

        def _get_sum(cols: list[str]) -> pd.Series:
            res = pd.Series(0.0, index=self.df.index)
            for col in cols:
                if col in self.df.columns:
                    res += pd.to_numeric(self.df[col].astype(object), errors="coerce").fillna(0)
            return res

        self.df["frete"] = _get_sum([
            "taxas de outras transações", "taxas de outras transaes", "other-transaction-fees",
            "créditos de remessa", "crditos de remessa", "shipping-credits"
        ])
        
        self.df["comissoes"] = _get_sum(["tarifas de venda", "selling-fees"])
        
        self.df["faturamento"] = _get_sum([
            "vendas do produto", "product-sales",
            "descontos promocionais", "promotional-discounts"
        ])
        
        self.df["custo_operacional"] = self.df["comissoes"] + self.df["frete"]
        self.df["lucro_liquido"] = self.df["faturamento"] + self.df["custo_operacional"] + _get_sum(['outro', 'other', 'outros'])

        # Adaptação para o banco de dados: transformar as taxas (negativas) em custos (positivos)
        self.df["frete"] = -self.df["frete"]
        self.df["comissoes"] = -self.df["comissoes"]

        if "Status" in self.df.columns:
            self.df["contagem_pedidos"] = (self.df["Status"].astype(str).str.lower() == "pedido").astype(int)
        else:
            self.df["contagem_pedidos"] = 0

    def _extract_dates(self) -> None:
        # Ja foi extraido em _extract_dates_early via _custom_preprocessing
        if not getattr(self, "_dates_extracted", False):
            self.df["dia"] = pd.NA
            self.df["mes"] = "Desconhecido"
            self.df["ano"] = pd.NA
