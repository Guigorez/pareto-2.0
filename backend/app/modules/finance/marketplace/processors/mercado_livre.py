"""Processador Mercado Livre - logica identica ao mercado_livre_as.py original."""
import io
from typing import Optional

import pandas as pd

from .base import MESES_MAPA, MarketplaceProcessor

MESES_REGEX = {
    "janeiro": "Janeiro", "fevereiro": "Fevereiro", "março": "Março", "abril": "Abril",
    "maio": "Maio", "junho": "Junho", "julho": "Julho", "agosto": "Agosto",
    "setembro": "Setembro", "outubro": "Outubro", "novembro": "Novembro", "dezembro": "Dezembro",
}

COLUNAS_REMOVER = [
    "Descrição do status", "Pacote de diversos produtos", "Pertence a um kit",
    "Receita por acréscimo no preço (pago pelo comprador)",
    "Taxa de parcelamento equivalente ao acréscimo",
    "Custo por diferenças nas medidas e no peso do pacote",
    "Mês de faturamento das suas tarifas", "Venda por publicidade", "Tipo de anúncio",
    "NF-e em anexo", "Dados pessoais ou da empresa", "Tipo e número do documento",
    "Endereço", "Tipo de contribuinte", "Inscrição estadual", "Comprador", "Negócio",
    "CPF", "Endereço.1", "Forma de entrega", "Data a caminho", "Data de entrega",
    "Motorista", "Número de rastreamento", "URL de acompanhamento", "Unidades.1",
    "Forma de entrega.1", "Data a caminho.1", "Data de entrega.1", "Motorista.1",
    "Número de rastreamento.1", "URL de acompanhamento.1", "Revisado pelo Mercado Livre",
    "Data de revisão", "Dinheiro liberado", "Resultado", "Destino", "Motivo do resultado",
    "Unidades.2", "Reclamação aberta", "Reclamação encerrada", "Em mediação",
]

STATUS_CANCELADOS = [
    "Cancelada pelo comprador",
    "Pacote cancelado pelo Mercado Livre",
    "Você cancelou a venda",
]


class MercadoLivreProcessor(MarketplaceProcessor):
    marketplace_name = "Mercado Livre"

    def _read_bytes(self, file_bytes: bytes, filename: str) -> Optional[pd.DataFrame]:
        # Tenta Excel primeiro (ML costuma ter header na linha 5)
        df = self._read_excel_bytes(file_bytes, header=5)
        if df is not None:
            return df
        # Tenta CSV se falhar
        return self._read_csv_bytes(file_bytes)

    def _filter_cancelations(self) -> None:
        if "Estado" in self.df.columns:
            regex_cancelados = "|".join(STATUS_CANCELADOS)
            self.df = self.df[
                ~self.df["Estado"].astype(str).str.contains(regex_cancelados, case=False, na=False)
            ]

    def _custom_preprocessing(self) -> None:
        # Remove colunas Unnamed
        self.df = self.df.loc[:, ~self.df.columns.str.contains("^Unnamed")]
        self._remove_columns(COLUNAS_REMOVER)
        if "Título do anúncio" in self.df.columns:
            self.df.rename(columns={"Título do anúncio": "Produto"}, inplace=True)

    def _calculate_metrics(self) -> None:
        colunas_numericas = [
            "Receita por produtos (BRL)",
            "Tarifa de venda e impostos (BRL)",
            "Receita por envio (BRL)",
            "Tarifas de envio (BRL)",
            "Cancelamentos e reembolsos (BRL)",
        ]
        for col in colunas_numericas:
            if col in self.df.columns:
                self.df[col] = pd.to_numeric(self.df[col], errors="coerce").fillna(0.0)
            else:
                self.df[col] = 0.0

        self.df["faturamento"] = self.df["Receita por produtos (BRL)"]
        self.df["comissoes"] = self.df["Tarifa de venda e impostos (BRL)"].abs()
        self.df["frete"] = (
            self.df["Receita por envio (BRL)"] + self.df["Tarifas de envio (BRL)"]
        ).abs()
        self.df["cancelamentos"] = self.df["Cancelamentos e reembolsos (BRL)"].abs()
        self.df["lucro_liquido"] = self.df["faturamento"] - (
            self.df["comissoes"] + self.df["frete"] + self.df["cancelamentos"]
        )

        self.df.rename(
            columns={"Unidades": "contagem_pedidos", "N.º de venda": "Id do Pedido Unificado"},
            inplace=True,
        )
        if "contagem_pedidos" in self.df.columns:
            self.df["contagem_pedidos"] = (
                pd.to_numeric(self.df["contagem_pedidos"].astype(object), errors="coerce").fillna(1).astype(int)
            )
        if "Id do Pedido Unificado" in self.df.columns:
            self.df["Id do Pedido Unificado"] = pd.to_numeric(
                self.df["Id do Pedido Unificado"].astype(object), errors="coerce"
            ).astype("Int64")

        # Agregação por ID do pedido
        if "Id do Pedido Unificado" in self.df.columns:
            # Filtra IDs nulos se houver
            self.df = self.df[self.df["Id do Pedido Unificado"].notna()]
            
            agg_dict = {}
            for col in ["faturamento", "comissoes", "frete", "cancelamentos", "lucro_liquido", "contagem_pedidos"]:
                if col in self.df.columns:
                    agg_dict[col] = "sum"
            
            # Metadados
            for col in ["Produto", "SKU", "Estado", "dia", "mes", "ano"]:
                if col in self.df.columns:
                    agg_dict[col] = "first"
                    
            if agg_dict:
                self.df = self.df.groupby("Id do Pedido Unificado", as_index=False).agg(agg_dict)

    def _extract_dates(self) -> None:
        if "Data da venda" not in self.df.columns:
            self.df["dia"] = pd.NA
            self.df["mes"] = "Desconhecido"
            self.df["ano"] = pd.NA
            return

        # Regex robusto: "12 de dezembro de 2025" ou "12 de dez de 2025"
        regex_data = r"(\d+)\s+de\s+([a-zA-ZçÇ]+)\s+de\s+(\d{4})"
        datas_regex = self.df["Data da venda"].astype(str).str.lower().str.extract(regex_data)
        
        if not datas_regex.empty and 0 in datas_regex.columns:
            self.df["dia"] = pd.to_numeric(datas_regex[0].astype(object), errors="coerce").astype("Int64")
            self.df["ano"] = pd.to_numeric(datas_regex[2].astype(object), errors="coerce").astype("Int64")
            
            mes_raw = datas_regex[1].astype(str).str.strip()
            self.df["mes"] = mes_raw.map(MESES_REGEX).fillna("Desconhecido")
            
            # Fallback para nomes curtos (dez -> Dezembro)
            mask_desc = self.df["mes"] == "Desconhecido"
            if mask_desc.any():
                self.df.loc[mask_desc, "mes"] = (
                    mes_raw[mask_desc].str[:3].map(lambda x: MESES_REGEX.get(x, "Desconhecido"))
                )

        # Fallback para DD/MM/YYYY se ainda houver Desconhecido ou falhou regex
        mask_fail = (self.df["mes"] == "Desconhecido") | (self.df["dia"].isna())
        if mask_fail.any():
            def _parse(x: object) -> pd.Timestamp:
                s = str(x).strip()
                if not s or s == "-" or s.lower() == "nan":
                    return pd.NaT
                if s[:4].isdigit() and "-" in s[:5]:
                    return pd.to_datetime(s, errors="coerce")
                return pd.to_datetime(s, dayfirst=True, errors="coerce")

            datas_fmt = self.df.loc[mask_fail, "Data da venda"].apply(_parse)
            self.df.loc[mask_fail, "dia"] = datas_fmt.dt.day.astype("Int64")
            self.df.loc[mask_fail, "ano"] = datas_fmt.dt.year.astype("Int64")
            self.df.loc[mask_fail, "mes"] = datas_fmt.dt.month.map(MESES_MAPA).fillna("Desconhecido")
