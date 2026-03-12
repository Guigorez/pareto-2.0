"""Processador Magalu - logica identica ao magalu_as.py original."""
import io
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
        try:
            return pd.read_csv(io.BytesIO(file_bytes), encoding="utf-8", sep=",")
        except Exception:
            try:
                return pd.read_csv(io.BytesIO(file_bytes), encoding="latin-1", sep=";")
            except Exception:
                return None

    def _custom_preprocessing(self) -> None:
        self._remove_columns(COLUNAS_REMOVER)

        # Garante colunas essenciais
        cols = [
            "Valor bruto do pedido", "Serviços do marketplace (1+2+3)", "Tarifa fixa",
            "Coparticipação de Fretes estimada", "Valor líquido estimado a receber",
            "Quantidade de itens", "Data do Pedido", "Número do pedido",
        ]
        for c in cols:
            if c not in self.df.columns:
                self.df[c] = 0.0

        # Padronizacao do Produto (Magalu tem encoding estranho as vezes)
        col_produto = next(
            (col for col in self.df.columns if "Título do produto" in col), None
        )
        if col_produto:
            self.df.rename(columns={col_produto: "Produto"}, inplace=True)
        else:
            col_enc = next(
                (col for col in self.df.columns if "TÃ­tulo do produto" in col), None
            )
            if col_enc:
                self.df.rename(columns={col_enc: "Produto"}, inplace=True)

    def _calculate_metrics(self) -> None:
        cols_numericas = [
            "Valor bruto do pedido", "Serviços do marketplace (1+2+3)", "Tarifa fixa",
            "Coparticipação de Fretes estimada", "Valor líquido estimado a receber",
            "Quantidade de itens",
        ]
        for c in cols_numericas:
            if c in self.df.columns:
                self.df[c] = pd.to_numeric(
                    self.df[c].astype(object).astype(str).str.replace("R$", "", regex=False).str.strip(),
                    errors="coerce",
                ).fillna(0.0)

        self.df["faturamento"] = self.df["Valor bruto do pedido"]
        self.df["frete"] = self.df["Coparticipação de Fretes estimada"].abs()
        self.df["comissoes"] = (
            self.df["Serviços do marketplace (1+2+3)"].abs() + self.df["Tarifa fixa"].abs()
        )
        self.df["lucro_liquido"] = self.df["Valor líquido estimado a receber"]
        self.df["contagem_pedidos"] = self.df["Quantidade de itens"]
        self.df.rename(columns={"Número do pedido": "Id do Pedido Unificado"}, inplace=True)
        # Normalização Magalu: remover prefixo LU- se houver (o ERP costuma salvar apenas o número)
        self.df["Id do Pedido Unificado"] = (
            self.df["Id do Pedido Unificado"]
            .astype(str)
            .str.replace("LU-", "", regex=False)
            .str.strip()
        )

        # Agregação por ID do pedido para consolidar itens/pacotes
        if "Id do Pedido Unificado" in self.df.columns:
            self.df = self.df[self.df["Id do Pedido Unificado"].notna() & (self.df["Id do Pedido Unificado"] != "")]
            
            agg_dict = {}
            for col in ["faturamento", "frete", "comissoes", "lucro_liquido", "contagem_pedidos"]:
                if col in self.df.columns:
                    agg_dict[col] = "sum"
            
            # Metadados: primeiro valor encontrado
            for col in ["Produto", "SKU", "UF", "Cidade", "dia", "mes", "ano"]:
                if col in self.df.columns:
                    agg_dict[col] = "first"
            
            if agg_dict:
                self.df = self.df.groupby("Id do Pedido Unificado", as_index=False).agg(agg_dict)

    def _extract_dates(self) -> None:
        if "Data do Pedido" not in self.df.columns:
            self.df["dia"] = pd.NA
            self.df["mes"] = "Desconhecido"
            self.df["ano"] = pd.NA
            return

        def _extrair(data_str: object) -> pd.Series:
            try:
                d = str(data_str).split(" ")[0]
                dd, mm, yy = d.split("/")
                return pd.Series([int(dd), MESES_MAP_LOCAL.get(int(mm)), int(yy)])
            except Exception:
                return pd.Series([None, None, None])

        self.df[["dia", "mes", "ano"]] = self.df["Data do Pedido"].apply(_extrair)
