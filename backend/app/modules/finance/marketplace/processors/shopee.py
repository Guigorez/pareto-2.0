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
        "Data de criação do pedido", "Nome da variação", "Peso total SKU", "Quantidade",
        "Peso total do pedido", "Código do Cupom", "Indicador da Leve Mais por Menos",
        "Total descontado Cartão de Crédito", "Nome de usuário (comprador)",
        "Nome do destinatário", "Telefone", "CPF do Comprador", "Endereço de entrega",
        "Cidade", "Bairro", "Observação do comprador", "Hora completa do pedido", "Nota",
    ]

    def _read_bytes(self, file_bytes: bytes, filename: str) -> Optional[pd.DataFrame]:
        try:
            return pd.read_excel(io.BytesIO(file_bytes), sheet_name=0, header=0, engine="openpyxl")
        except Exception:
            return None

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
        ]
        for col in colunas_numericas:
            self._clean_numeric_col(col)

        def _get_abs(col: str) -> pd.Series:
            if col in self.df.columns:
                return pd.to_numeric(self.df[col], errors="coerce").fillna(0).abs()
            return pd.Series(0.0, index=self.df.index)

        val_frete = pd.to_numeric(self.df.get("Valor estimado do frete", 0), errors="coerce").fillna(0)
        desc_frete = pd.to_numeric(self.df.get("Desconto de Frete Aproximado", 0), errors="coerce").fillna(0)
        self.df["frete"] = (val_frete - desc_frete).fillna(0.0)

        taxa_transacao = _get_abs("Taxa de transação")

        # Commission: prefer net fee column when available; fall back to gross
        # Old format: "Taxa de comissão" (net) + "Taxa de comissão bruta" (gross, avoid double-count)
        # New format: "Net Commission Fee" (net) + "Taxa de comissão bruta" (gross, avoid double-count)
        net_comissao_old = _get_abs("Taxa de comissão")
        net_comissao_new = _get_abs("Net Commission Fee")
        bruta_comissao = _get_abs("Taxa de comissão bruta")
        # Use whichever net column is populated; if neither, fall back to gross
        net_comissao = net_comissao_new if net_comissao_new.sum() > 0 else net_comissao_old
        if net_comissao.sum() > 0:
            taxa_comissao = net_comissao
        else:
            taxa_comissao = bruta_comissao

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
        if "Hora do pagamento do pedido" not in self.df.columns:
            self.df["dia"] = pd.NA
            self.df["mes"] = "Desconhecido"
            self.df["ano"] = pd.NA
            return

        def _parse(x: object) -> pd.Timestamp:
            s = str(x).strip()
            if not s or s == "-":
                return pd.NaT
            if s[:4].isdigit() and "-" in s[:5]:
                return pd.to_datetime(s, errors="coerce")
            return pd.to_datetime(s, dayfirst=True, errors="coerce")

        datas = self.df["Hora do pagamento do pedido"].apply(_parse)
        if datas.notna().any():
            self.df["dia"] = datas.dt.day.astype("Int64")
            self.df["ano"] = datas.dt.year.astype("Int64")
            self.df["mes"] = datas.dt.month.map(MESES_MAPA).fillna("Desconhecido")
        else:
            self.df["dia"] = pd.NA
            self.df["mes"] = "Desconhecido"
            self.df["ano"] = pd.NA
