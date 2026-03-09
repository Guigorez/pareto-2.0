"""Processador Olist - logica identica ao olist_as.py original."""
import io
from typing import Optional

import pandas as pd

from .base import MarketplaceProcessor

MESES_MAP_LOCAL = {
    1: "Janeiro", 2: "Fevereiro", 3: "Março", 4: "Abril", 5: "Maio", 6: "Junho",
    7: "Julho", 8: "Agosto", 9: "Setembro", 10: "Outubro", 11: "Novembro", 12: "Dezembro",
}

COLUNAS_REMOVER = [
    "ciclo de repasse", "tipo da transação", "descrição da transação",
    "motivo tratativa", "descrição da tratativa", "consumidor", "cidade",
    "número da nota fiscal", "chave da nota fiscal", "valor da nota fiscal",
    "valor do repasse", "participação em promoção", "comissão olist full",
    "devolução olist full", "percentual de comissão (%)",
]


class OlistProcessor(MarketplaceProcessor):
    marketplace_name = "Olist"

    def _read_bytes(self, file_bytes: bytes, filename: str) -> Optional[pd.DataFrame]:
        try:
            return pd.read_excel(
                io.BytesIO(file_bytes), sheet_name=0, header=2, engine="openpyxl"
            )
        except Exception:
            return None

    def _custom_preprocessing(self) -> None:
        # Olist: padroniza colunas para minusculo
        self.df.columns = self.df.columns.str.strip().str.lower()

        # Filtra itens vazios
        if "item" in self.df.columns:
            self.df = self.df[self.df["item"].notna() & (self.df["item"] != "")]

        # Remove colunas (lower)
        colunas_lower = [c.lower() for c in COLUNAS_REMOVER]
        cols_drop = [c for c in self.df.columns if c in colunas_lower]
        self.df.drop(columns=cols_drop, inplace=True)

        if "produto" in self.df.columns:
            self.df.rename(columns={"produto": "Produto"}, inplace=True)

    def _calculate_metrics(self) -> None:
        colunas_numericas = [
            "valor de venda", "frete", "taxa fixa", "valor da comissão",
            "incentivo olist", "subsídio", "item",
        ]
        for col in colunas_numericas:
            if col in self.df.columns:
                self.df[col] = pd.to_numeric(self.df[col], errors="coerce").fillna(0.0)
            else:
                self.df[col] = 0.0

        self.df["faturamento"] = self.df["valor de venda"]
        self.df["frete"] = self.df["frete"].abs()
        self.df["contagem_pedidos"] = self.df["item"]

        comissao_positiva = self.df["incentivo olist"] + self.df["subsídio"]
        comissao_negativa = self.df["valor da comissão"].abs() + self.df["taxa fixa"].abs()
        self.df["comissoes"] = comissao_negativa - comissao_positiva
        self.df["lucro_liquido"] = self.df["faturamento"] - (self.df["comissoes"] + self.df["frete"])

        if "pedido" in self.df.columns:
            self.df.rename(columns={"pedido": "Id do Pedido Unificado"}, inplace=True)

    def _extract_dates(self) -> None:
        if "data do pedido" not in self.df.columns:
            self.df["dia"] = pd.NA
            self.df["mes"] = "Desconhecido"
            self.df["ano"] = pd.NA
            return

        # Olist: formato especifico dd/mm/YYYY HHhMM (ex: 25/08/2025 02h16)
        datas = pd.to_datetime(
            self.df["data do pedido"], format="%d/%m/%Y %Hh%M", errors="coerce"
        )
        # Fallback para formato padrao se necessario
        mask_nat = datas.isna()
        if mask_nat.any():
            datas[mask_nat] = pd.to_datetime(
                self.df.loc[mask_nat, "data do pedido"], dayfirst=True, errors="coerce"
            )

        self.df["dia"] = datas.dt.day.astype("Int64")
        self.df["ano"] = datas.dt.year.astype("Int64")
        self.df["mes"] = datas.dt.month.map(MESES_MAP_LOCAL).fillna("Desconhecido")
