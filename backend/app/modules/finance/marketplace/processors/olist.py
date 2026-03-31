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
        # Tenta Excel primeiro (Olist costuma ter header na linha 2)
        df = self._read_excel_bytes(file_bytes, header=2)
        if df is not None:
            return df
        # Tenta CSV se falhar
        return self._read_csv_bytes(file_bytes)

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
                self.df[col] = pd.to_numeric(self.df[col].astype(object), errors="coerce").fillna(0.0)
            else:
                self.df[col] = 0.0
        self.df["faturamento"] = pd.to_numeric(self.df.get("valor de venda", 0), errors="coerce").fillna(0.0)
        self.df["frete"] = pd.to_numeric(self.df.get("frete", 0), errors="coerce").fillna(0.0).abs()
        self.df["contagem_pedidos"] = pd.to_numeric(self.df.get("item", 0), errors="coerce").fillna(0.0)

        comissao_positiva = (
            pd.to_numeric(self.df.get("incentivo olist", 0), errors="coerce").fillna(0.0) +
            pd.to_numeric(self.df.get("subsídio", 0), errors="coerce").fillna(0.0)
        )
        comissao_negativa = (
            pd.to_numeric(self.df.get("valor da comissão", 0), errors="coerce").fillna(0.0).abs() +
            pd.to_numeric(self.df.get("taxa fixa", 0), errors="coerce").fillna(0.0).abs()
        )
        
        self.df["comissoes"] = comissao_negativa - comissao_positiva
        self.df["lucro_liquido"] = self.df["faturamento"] - (self.df["comissoes"] + self.df["frete"])
        
        if "pedido" in self.df.columns:
            self.df.rename(columns={"pedido": "Id do Pedido Unificado"}, inplace=True)
            self.df["Id do Pedido Unificado"] = self.df["Id do Pedido Unificado"].astype(str)

    def _extract_dates(self) -> None:
        # Formato específico do Olist: dd/mm/YYYY HHhMM (ex: 25/08/2025 02h16)
        # Ou coluna 'data da transação'
        col_data = next((c for c in self.df.columns if 'data' in c), None)
        
        if col_data:
            # Tenta converter com o formato específico ou padrão
            datas = pd.to_datetime(self.df[col_data], format='%d/%m/%Y %Hh%M', errors='coerce')
            # Fallback para data ISO ou padrão se falhar
            mask_nat = datas.isna()
            if mask_nat.any():
                datas.loc[mask_nat] = pd.to_datetime(self.df.loc[mask_nat, col_data], dayfirst=True, errors='coerce')

            self.df['dia'] = datas.dt.day.astype('Int64')
            self.df['ano'] = datas.dt.year.astype('Int64')
            self.df['mes'] = datas.dt.month.map(MESES_MAP_LOCAL).fillna('Desconhecido')
        else:
            self.df['dia'] = pd.NA
            self.df['mes'] = 'Desconhecido'
            self.df['ano'] = pd.NA

        # OVERRIDE: Prioriza data do nome do arquivo
        forced_year = getattr(self, "_forced_year", None)
        forced_month = getattr(self, "_forced_month_num", None)
        if forced_year and forced_month:
            self.df['ano'] = forced_year
            self.df['mes'] = MESES_MAP_LOCAL.get(forced_month, 'Desconhecido')
