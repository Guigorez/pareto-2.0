"""Processador MadeiraMadeira - logica identica ao madeira_madeira_as.py original."""
import io
from typing import Optional

import pandas as pd

from .base import MarketplaceProcessor

MESES_MAP_LOCAL = {
    1: "Janeiro", 2: "Fevereiro", 3: "Março", 4: "Abril", 5: "Maio", 6: "Junho",
    7: "Julho", 8: "Agosto", 9: "Setembro", 10: "Outubro", 11: "Novembro", 12: "Dezembro",
}

COLUNAS_REMOVER = [
    "ID do Seller", "Nome do Seller", "Pedido Site MM", "CPF do Cliente", "Cliente",
    "Telefone", "Data Pedido", "Data Prometida", "Nova Data Prometida", "Última atualização",
    "Endereço", "Satisfação", "URL Rastreio", "Codigo Rastreio", "Número NF", "Data Emissão",
    "Nome da Transportadora", "Data Previsão Faturamento", "Data Faturamento Seller",
    "Data Previsão Rastreamento", "Data Rastreamento Seller", "Data Entrega Seller",
    "Status Cliente Entrega", "Parcelas", "Chave de Acesso", "EAN", "Data/Hora Entrega",
]


class MadeiraMadeiraProcessor(MarketplaceProcessor):
    marketplace_name = "MadeiraMadeira"

    def _read_bytes(self, file_bytes: bytes, filename: str) -> Optional[pd.DataFrame]:
        # Tenta CSV primeiro (padrao MadeiraMadeira)
        df = self._read_csv_bytes(file_bytes, encoding="iso-8859-1", sep=";")
        if df is not None:
            return df
        # Tenta Excel como fallback
        return self._read_excel_bytes(file_bytes)

    def _filter_cancelations(self) -> None:
        if "Status Cliente Entrega" in self.df.columns:
            self.df = self.df[
                ~self.df["Status Cliente Entrega"].astype(str).str.contains(
                    "Cancelado", case=False, na=False
                )
            ]

    def _custom_preprocessing(self) -> None:
        self._remove_columns(COLUNAS_REMOVER)
        if "Produto" not in self.df.columns and "produto" in self.df.columns:
            self.df.rename(columns={"produto": "Produto"}, inplace=True)

    def _calculate_metrics(self) -> None:
        cols_numericas = ["Valor Pedido", "Comissão", "Valor Original", "% Desconto", "Valor", "Quantidade"]
        # Busca faturamento vs frete
        val_total = pd.to_numeric(self.df.get("Valor", 0), errors="coerce").fillna(0.0)
        val_pedido = pd.to_numeric(self.df.get("Valor Pedido", 0), errors="coerce").fillna(0.0)
        
        self.df["faturamento"] = val_total
        self.df["frete"] = (val_pedido - val_total).abs()
        self.df["comissoes"] = pd.to_numeric(self.df.get("Comissão", 0), errors="coerce").fillna(0.0).abs()
        self.df["lucro_liquido"] = self.df["faturamento"] - (self.df["frete"] + self.df["comissoes"])
        self.df["contagem_pedidos"] = pd.to_numeric(self.df.get("Quantidade", 0), errors="coerce").fillna(1.0).astype(int)

        if "Pedido" in self.df.columns:
            self.df.rename(columns={"Pedido": "Id do Pedido Unificado"}, inplace=True)
            self.df["Id do Pedido Unificado"] = self.df["Id do Pedido Unificado"].astype(str)

    def _extract_dates(self) -> None:
        if "Data Aprovação" in self.df.columns:
            datas = pd.to_datetime(self.df["Data Aprovação"], dayfirst=True, errors="coerce")
            self.df["dia"] = datas.dt.day.astype("Int64")
            self.df["ano"] = datas.dt.year.astype("Int64")
            self.df["mes"] = datas.dt.month.map(MESES_MAP_LOCAL).fillna("Desconhecido")
        else:
            self.df["dia"] = pd.NA
            self.df["mes"] = "Desconhecido"
            self.df["ano"] = pd.NA
