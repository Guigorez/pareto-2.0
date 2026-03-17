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
            text = file_bytes.decode("utf-8", errors="ignore")
            lines = text.splitlines()

            header_idx = -1
            keywords = ["data/hora", "data-hora", "date/time", "date-time", "transaction-type", "tipo-de-transacao"]
            for i, line in enumerate(lines[:20]):
                low = line.lower()
                if any(k in low for k in keywords):
                    header_idx = i
                    break

            if header_idx == -1:
                return self._read_csv_bytes(file_bytes)

            # Limpeza de quotes duplicados comuns na Amazon
            cleaned_lines = []
            for line in lines[header_idx:]:
                line = line.strip().rstrip(';')
                if line.startswith('"') and line.endswith('"'):
                    line = line[1:-1]
                line = line.replace('""', '"')
                cleaned_lines.append(line)

            csv_data = "\n".join(cleaned_lines)
            df = pd.read_csv(
                io.StringIO(csv_data),
                sep=',',
                quotechar='"',
                engine='python',
                on_bad_lines='skip'
            )
            # Limpa quotes residuais nos nomes das colunas
            df.columns = [c.replace('"', '').strip() for c in df.columns]
            return df
        except Exception:
            return None

    def _filter_cancelations(self) -> None:
        # Amazon: filtrar por tipo de transacao
        if "tipo" in self.df.columns:
            self.df = self.df[self.df["tipo"].isin(TIPOS_MANTER)]
        if "descrição" in self.df.columns:
            self.df = self.df[
                ~self.df["descrição"].str.contains("Estorno do frete", case=False, na=False)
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
            s = str(x).strip()
            if not s or s == "-":
                return pd.NaT
            if s[:4].isdigit() and "-" in s[:5]:
                return pd.to_datetime(s, errors="coerce")
            return pd.to_datetime(s, dayfirst=True, errors="coerce")

        datas = self.df["data/hora"].apply(_parse)
        if datas.notna().any():
            self.df["dia"] = datas.dt.day.astype("Int64")
            self.df["ano"] = datas.dt.year.astype("Int64")
            self.df["mes"] = datas.dt.month.map(MESES_MAPA).fillna("Desconhecido")
        else:
            # Regex fallback: "3 de dez. de 2025"
            regex_data = r"(\d{1,2})\s+de\s+([a-zA-ZçÇ]+)\.?\s+de\s+(\d{4})"
            extracted = self.df["data/hora"].astype(str).str.lower().str.extract(regex_data)
            if not extracted.empty and 0 in extracted.columns:
                self.df["dia"] = pd.to_numeric(extracted[0].astype(object), errors="coerce").astype("Int64")
                self.df["ano"] = pd.to_numeric(extracted[2].astype(object), errors="coerce").astype("Int64")
                mes_raw = extracted[1].astype(str).str.replace(".", "", regex=False).str.strip()
                self.df["mes"] = mes_raw.map(MESES_ABBR).fillna("Desconhecido")
                
                # Fallback para nomes curtos se Desconhecido
                mask_desc = self.df["mes"] == "Desconhecido"
                if mask_desc.any():
                    self.df.loc[mask_desc, "mes"] = mes_raw[mask_desc].str[:3].map(MESES_ABBR).fillna("Desconhecido")
            else:
                self.df["dia"] = pd.NA
                self.df["mes"] = "Desconhecido"
                self.df["ano"] = pd.NA

        self._dates_extracted = True

    def _calculate_metrics(self) -> None:
        cols_valor = [
            "taxas de outras transações", "other-transaction-fees", "other transaction fees",
            "créditos de remessa", "shipping-credits", "shipping credits",
            "tarifas de venda", "selling-fees", "selling fees",
            "vendas do produto", "product-sales", "product sales",
            "descontos promocionais", "promotional-discounts", "promotional discounts",
            "taxas fba", "fba-fees", "fba fees",
            "outro", "other",
            "total"
        ]
        for col in cols_valor:
            self._clean_numeric_col(col)

        def _get_sum(cols: list[str]) -> pd.Series:
            res = pd.Series(0.0, index=self.df.index)
            for col in cols:
                if col in self.df.columns:
                    res += pd.to_numeric(self.df[col].astype(object), errors="coerce").fillna(0)
            return res

        # Frete na Amazon costuma vir em 'taxas de outras transações' (custo) ou 'créditos de remessa' (ganho)
        # Também incluímos 'taxas fba' aqui pois muitas vezes refletem custos de logística
        self.df["frete"] = _get_sum([
            "taxas de outras transações", "other-transaction-fees", "other transaction fees",
            "créditos de remessa", "shipping-credits", "shipping credits",
            "taxas fba", "fba-fees", "fba fees"
        ])
        
        self.df["comissoes"] = _get_sum(["tarifas de venda", "selling-fees", "selling fees"])
        
        self.df["faturamento"] = _get_sum([
            "vendas do produto", "product-sales", "product sales",
            "descontos promocionais", "promotional-discounts", "promotional discounts"
        ])
        
        # Outras taxas que não se encaixam bem em Frete/Comissao (ex: taxas de conta, publicidade se vinculada a pedido)
        # Mas para o lucro líquido, somamos tudo que for custo operacional
        self.df["custo_operacional"] = self.df["comissoes"] + self.df["frete"] + _get_sum(["outro", "other"])
        self.df["lucro_liquido"] = self.df["faturamento"] + self.df["custo_operacional"]

        if "Status" in self.df.columns:
            self.df["contagem_pedidos"] = (self.df["Status"] == "Pedido").astype(int)
        else:
            self.df["contagem_pedidos"] = 0

        # Agregação por ID do pedido para consolidar componentes (Produto + Frete + Taxas)
        if "Id do Pedido Unificado" in self.df.columns:
            # Filtra IDs vazios (taxas de conta etc) se restarem
            self.df = self.df[self.df["Id do Pedido Unificado"].notna() & (self.df["Id do Pedido Unificado"] != "")]
            
            agg_dict = {}
            # Colunas financeiras: SOMA
            for col in ["faturamento", "frete", "comissoes", "lucro_liquido", "custo_operacional", "contagem_pedidos"]:
                if col in self.df.columns:
                    agg_dict[col] = "sum"
            
            # Colunas de metadados: PRIMEIRO (Priorizando a linha de 'Pedido' se possível via sort)
            # Ordenamos para que 'Pedido' suba, garantindo que o nome do produto real ganhe do nome da taxa
            if "Status" in self.df.columns:
                self.df["_sort_order"] = (self.df["Status"] != "Pedido").astype(int)
                self.df = self.df.sort_values(["Id do Pedido Unificado", "_sort_order"])
                self.df.drop(columns=["_sort_order"], inplace=True)

            for col in ["Produto", "SKU", "UF", "Cidade", "CEP", "Metodo de pagamento", "Status", "dia", "mes", "ano"]:
                if col in self.df.columns:
                    agg_dict[col] = "first"
            
            if agg_dict:
                self.df = self.df.groupby("Id do Pedido Unificado", as_index=False).agg(agg_dict)

    def _extract_dates(self) -> None:
        # Ja foi extraido em _extract_dates_early via _custom_preprocessing
        if not getattr(self, "_dates_extracted", False):
            self.df["dia"] = pd.NA
            self.df["mes"] = "Desconhecido"
            self.df["ano"] = pd.NA
