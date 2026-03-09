"""Processador Shopee - logica identica ao shopee_as.py original."""
import io
from typing import Optional

import pandas as pd

from .base import MESES_MAPA, MarketplaceProcessor


class ShopeeProcessor(MarketplaceProcessor):
    marketplace_name = "Shopee"

    COLUNAS_REMOVER = [
        "Cancelar Motivo", "Status da Devolução / Reembolso", "Número de rastreamento",
        "Opção de envio", "Método de envio", "Data prevista de envio", "Tempo de Envio",
        "Nome da variação", "Peso total SKU", "Quantidade",
        "Peso total do pedido", "Código do Cupom", "Indicador da Leve Mais por Menos",
        "Total descontado Cartão de Crédito", "Nome de usuário (comprador)",
        "Nome do destinatário", "Telefone", "CPF do Comprador", "Endereço de entrega",
        "Cidade", "Bairro", "Observação do comprador", "Hora completa do pedido", "Nota",
    ]

    def _read_bytes(self, file_bytes: bytes, filename: str) -> Optional[pd.DataFrame]:
        # Tenta Excel primeiro
        df = self._read_excel_bytes(file_bytes)
        if df is not None:
            return df
        # Tenta CSV se falhar
        return self._read_csv_bytes(file_bytes)

    def _filter_cancelations(self) -> None:
        if "Status do pedido" in self.df.columns:
            self.df = self.df[
                ~self.df["Status do pedido"].astype(str).str.contains("cancelado", case=False, na=False)
            ]

    def _custom_preprocessing(self) -> None:
        self._remove_columns(self.COLUNAS_REMOVER)
        if "Nome do Produto" in self.df.columns:
            self.df.rename(columns={"Nome do Produto": "Produto"}, inplace=True)
        if "Número de referência SKU" in self.df.columns:
            self.df.rename(columns={"Número de referência SKU": "SKU"}, inplace=True)

    def _calculate_metrics(self) -> None:
        # The Shopee export format has changed over time. We normalise both old and
        # new column names so the processor is resilient to either format.
        #
        # Old format:  "Taxa de comissão" (net),  "Reembolso Shopee"
        # New format:  "Net Commission Fee" (net), no reembolso column
        #              "Taxa de comissão bruta" exists in both formats
        colunas_numericas = [
            "Valor estimado do frete", "Desconto de Frete Aproximado", "Taxa de transação",
            "Taxa de comissão", "Taxa de comissão bruta", "Net Commission Fee",
            "Taxa de serviço", "Taxa de serviço bruta", "Taxa de serviço líquida",
            "Total global", "Reembolso Shopee", "Número de produtos pedidos",
            "Preço acordado"
        ]
        for col in colunas_numericas:
            self._clean_numeric_col(col)

        def _get_abs(col: str) -> pd.Series:
            if col in self.df.columns:
                return pd.to_numeric(self.df[col].astype(object), errors="coerce").fillna(0).abs()
            return pd.Series(0.0, index=self.df.index)

        val_frete = pd.to_numeric(self.df.get("Valor estimado do frete", 0), errors="coerce").fillna(0)
        desc_frete = pd.to_numeric(self.df.get("Desconto de Frete Aproximado", 0), errors="coerce").fillna(0)
        self.df["frete"] = (val_frete - desc_frete).fillna(0.0)

        taxa_transacao = _get_abs("Taxa de transação")
        
        # Lógica sincronizada com a versão mais atual (AnimoShop - Python)
        # Soma as variações de nomes de colunas que a Shopee usa/usou
        taxa_comissao = _get_abs("Taxa de comissão") + _get_abs("Taxa de comissão bruta") + _get_abs("Net Commission Fee")
        
        taxa_servico = _get_abs("Taxa de serviço") + _get_abs("Taxa de serviço bruta")
        if _get_abs("Taxa de serviço bruta").sum() == 0:
            taxa_servico = taxa_servico + _get_abs("Taxa de serviço líquida")

        self.df["taxas_totais"] = (taxa_transacao + taxa_comissao + taxa_servico).fillna(0.0)

        self.df["faturamento"] = (
            pd.to_numeric(self.df.get("Total global", 0), errors="coerce").fillna(0.0)
        )
        # "Reembolso Shopee" was removed from newer Shopee exports — treat as 0 if absent
        self.df["reembolso"] = _get_abs("Reembolso Shopee")
        self.df["comissoes"] = (self.df["taxas_totais"] - self.df["reembolso"]).fillna(0.0)
        self.df["lucro_liquido"] = (
            self.df["faturamento"] - (self.df["comissoes"] + self.df["frete"])
        ).fillna(0.0)

        if "Número de produtos pedidos" in self.df.columns:
            self.df["contagem_pedidos"] = pd.to_numeric(
                self.df["Número de produtos pedidos"], errors="coerce"
            ).fillna(0.0)
        else:
            self.df["contagem_pedidos"] = 0.0

        if "ID do pedido" in self.df.columns:
            self.df.rename(columns={"ID do pedido": "Id do Pedido Unificado"}, inplace=True)
            self.df["Id do Pedido Unificado"] = self.df["Id do Pedido Unificado"].astype(str)

        # Agregação por ID do pedido para consolidar múltiplos itens por pedido
        if "Id do Pedido Unificado" in self.df.columns:
            self.df = self.df[self.df["Id do Pedido Unificado"].notna() & (self.df["Id do Pedido Unificado"] != "")]
            
            agg_dict = {}
            for col in ["faturamento", "frete", "comissoes", "lucro_liquido", "taxas_totais", "reembolso", "contagem_pedidos"]:
                if col in self.df.columns:
                    agg_dict[col] = "sum"
            
            # Metadados
            for col in ["Produto", "SKU", "UF", "Cidade", "dia", "mes", "ano", "Status do pedido"]:
                if col in self.df.columns:
                    agg_dict[col] = "first"
            
            if agg_dict:
                self.df = self.df.groupby("Id do Pedido Unificado", as_index=False).agg(agg_dict)

    def _extract_dates(self) -> None:
        # Colunas possiveis de data na Shopee
        colunas_data = [
            "Hora do pagamento do pedido", 
            "Data de criação do pedido",
            "Data do pedido",
            "Order Paid Time",
            "Order Creation Time"
        ]
        
        col_encontrada = next((c for c in colunas_data if c in self.df.columns), None)
        
        if not col_encontrada:
            self.df["dia"] = pd.NA
            self.df["mes"] = "Desconhecido"
            self.df["ano"] = pd.NA
            return

        def _parse(x: object) -> pd.Timestamp:
            s = str(x).strip()
            if not s or s == "-" or s.lower() == "nan":
                return pd.NaT
            # Tenta formatos padroes do pandas primeiro (ISO)
            ts = pd.to_datetime(s, errors="coerce")
            if pd.notna(ts):
                return ts
            # Tenta formato brasileiro com /
            return pd.to_datetime(s, dayfirst=True, errors="coerce")

        datas = self.df[col_encontrada].astype(object).apply(_parse)
        
        if datas.notna().any():
            self.df["dia"] = datas.dt.day.astype("Int64")
            self.df["ano"] = datas.dt.year.astype("Int64")
            self.df["mes"] = datas.dt.month.map(MESES_MAPA).fillna("Desconhecido")
        else:
            self.df["dia"] = pd.NA
            self.df["mes"] = "Desconhecido"
            self.df["ano"] = pd.NA

        # Remove as colunas de data originais agora que ja extraimos
        cols_to_drop = [c for c in colunas_data if c in self.df.columns]
        self.df.drop(columns=cols_to_drop, inplace=True, errors="ignore")
