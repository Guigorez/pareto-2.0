"""Processador para canal Site (E-commerce próprio / Tray / Shopify / Loja Virtual)."""
from typing import Optional

import pandas as pd

from .base import MarketplaceProcessor

MESES_MAP_LOCAL = {
    1: "Janeiro", 2: "Fevereiro", 3: "Março", 4: "Abril", 5: "Maio", 6: "Junho",
    7: "Julho", 8: "Agosto", 9: "Setembro", 10: "Outubro", 11: "Novembro", 12: "Dezembro",
}


class SiteProcessor(MarketplaceProcessor):
    marketplace_name = "Site"

    def _read_bytes(self, file_bytes: bytes, filename: str) -> Optional[pd.DataFrame]:
        # Tenta Excel primeiro
        df = self._read_excel_bytes(file_bytes)
        if df is not None:
            return df
        # Tenta CSV (vírgula ou ponto e vírgula)
        for sep in [";", ",", "\t"]:
            for enc in ["utf-8", "iso-8859-1", "cp1252"]:
                df = self._read_csv_bytes(file_bytes, sep=sep, encoding=enc)
                if df is not None and not df.empty:
                    return df
        return None

    def _custom_preprocessing(self) -> None:
        # Padroniza colunas procurando equivalentes de Produto e Pedido
        col_map = {}
        for col in self.df.columns:
            cl = str(col).strip().lower()
            if cl in ["produto", "nome do produto", "item", "descricao", "descrição"]:
                col_map[col] = "Produto"
            elif cl in ["pedido", "id do pedido", "order id", "numero do pedido", "número do pedido", "codigo do pedido"]:
                col_map[col] = "Id do Pedido Unificado"
            elif cl in ["sku", "referencia", "referência", "código"]:
                col_map[col] = "SKU"
        if col_map:
            self.df.rename(columns=col_map, inplace=True)

    def _calculate_metrics(self) -> None:
        def find_col(candidates):
            for col in self.df.columns:
                if str(col).strip().lower() in candidates:
                    return col
            return None

        col_fat = find_col(["total", "valor total", "valor do pedido", "faturamento", "valor", "subtotal", "total produto"])
        col_frete = find_col(["frete", "valor frete", "valor do frete", "custo de envio"])
        col_taxa = find_col(["comissao", "comissão", "taxa", "taxa gateway", "tarifa", "desconto taxa"])
        col_qtd = find_col(["quantidade", "qtd", "itens", "quant"])

        for c in [col_fat, col_frete, col_taxa, col_qtd]:
            if c and c in self.df.columns:
                self.df[c] = pd.to_numeric(
                    self.df[c].astype(str).str.replace("R$", "", regex=False).str.replace(".", "", regex=False).str.replace(",", ".").str.strip(),
                    errors="coerce"
                ).fillna(0.0)

        self.df["faturamento"] = (self.df[col_fat] if col_fat else 0.0).abs()
        self.df["frete"] = (self.df[col_frete] if col_frete else 0.0).abs()
        self.df["comissoes"] = (self.df[col_taxa] if col_taxa else 0.0).abs()
        self.df["lucro_liquido"] = self.df["faturamento"] - (self.df["frete"] + self.df["comissoes"])
        
        if col_qtd:
            self.df["contagem_pedidos"] = self.df[col_qtd].fillna(1).astype(int)
        else:
            self.df["contagem_pedidos"] = 1

        if "Id do Pedido Unificado" in self.df.columns:
            self.df["Id do Pedido Unificado"] = self.df["Id do Pedido Unificado"].astype(str)

    def _extract_dates(self) -> None:
        col_data = None
        for col in self.df.columns:
            cl = str(col).strip().lower()
            if "data" in cl or "date" in cl or "criado" in cl:
                col_data = col
                break

        if col_data:
            datas = pd.to_datetime(self.df[col_data], dayfirst=True, errors="coerce")
            self.df["dia"] = datas.dt.day.astype("Int64")
            self.df["ano"] = datas.dt.year.astype("Int64")
            self.df["mes"] = datas.dt.month.map(MESES_MAP_LOCAL).fillna("Desconhecido")
        else:
            self.df["dia"] = pd.NA
            self.df["mes"] = "Desconhecido"
            self.df["ano"] = pd.NA
