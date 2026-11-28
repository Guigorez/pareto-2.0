"""Processador Mercado Livre - logica identica ao mercado_livre_as.py original."""
from typing import Optional

import pandas as pd

from .base import MESES_MAPA, MarketplaceProcessor

MESES_REGEX = {
    "janeiro": "Janeiro", "fevereiro": "Fevereiro", "março": "Março", "abril": "Abril",
    "maio": "Maio", "junho": "Junho", "julho": "Julho", "agosto": "Agosto",
    "setembro": "Setembro", "outubro": "Outubro", "novembro": "Novembro", "dezembro": "Dezembro",
}

COLUNAS_REMOVER = [
    "Depósito", "Descrição do status", "Pacote de diversos produtos", "Pertence a um kit",
    "Receita por acréscimo no preço (pago pelo comprador)",
    "Taxa de parcelamento equivalente ao acréscimo",
    "Custo de envio por troca de produto",
    "Custo de envio com base nas medidas e peso declarados",
    "Custo por diferenças nas medidas e no peso do pacote",
    "Descontos e bônus", "Total (BRL)",
    "Mês de faturamento das suas tarifas", "Pedido de compra",
    "Venda por publicidade", "# de anúncio", "Loja oficial", "Variação",
    "Preço unitário de venda do anúncio (BRL)", "Tipo de anúncio",
    "NF-e em anexo", "Dados pessoais ou da empresa", "Tipo e número do documento",
    "Endereço", "Tipo de contribuinte", "Inscrição estadual", "Comprador", "Negócio",
    "CPF", "Endereço.1", "Cidade", "Estado.1", "CEP", "País",
    "Forma de entrega", "Data a caminho", "Data de entrega",
    "Motorista", "Transportador", "Identificador do envio",
    "Número de rastreamento", "URL de acompanhamento", "Unidades.1",
    "Forma de entrega.1", "Data a caminho.1", "Data de entrega.1",
    "Motorista.1", "Transportador.1",
    "Número de rastreamento.1", "URL de acompanhamento.1", "Revisado pelo Mercado Livre",
    "Data de revisão", "Dinheiro liberado", "Resultado", "Destino", "Motivo do resultado",
    "Unidades.2", "Reclamação aberta", "Reclamação encerrada", "Em mediação",
]

ORDER_ID_COLUMNS = [
    "N.º de venda",
    "N.o de venda",
    "Número da venda",
    "Numero da venda",
]

DATE_COLUMNS = [
    "Data de venda",
    "Data da venda",
]

STATUS_CANCELADOS = [
    "Cancelada pelo comprador",
    "Pacote cancelado pelo Mercado Livre",
    "Você cancelou a venda",
    "Cancelad",
    "Devolução",
    "Devoluc",
    "Devolvid",
    "Reembols",
    "Devolvemos o dinheiro",
    "Pacote não entregue",
    "Pacote nao entregue",
]

FINANCIAL_PRESENCE_COLUMNS = [
    "Receita por produtos (BRL)",
    "Tarifa de venda e impostos (BRL)",
    "Receita por envio (BRL)",
    "Tarifas de envio (BRL)",
    "Total (BRL)",
]


def _has_ml_header(df: Optional[pd.DataFrame]) -> bool:
    if df is None or df.empty:
        return False
    cols_lower = {str(c).strip().lower() for c in df.columns}
    expected = {c.lower() for c in (*ORDER_ID_COLUMNS, *DATE_COLUMNS, "Receita por produtos (BRL)")}
    return bool(cols_lower & expected)


class MercadoLivreProcessor(MarketplaceProcessor):
    marketplace_name = "Mercado Livre"

    def _read_bytes(self, file_bytes: bytes, filename: str) -> Optional[pd.DataFrame]:
        # Fast path: ML costuma ter cabecalho na linha 5 (indice 5)
        df = self._read_excel_bytes(file_bytes, header=5)
        if _has_ml_header(df):
            return df

        # Fallback dinamico: procura a linha do cabecalho nas primeiras 20 linhas
        df_raw = self._read_excel_bytes(file_bytes, header=None)
        if df_raw is not None and not df_raw.empty:
            tokens = {c.lower() for c in ORDER_ID_COLUMNS}
            for i in range(min(20, len(df_raw))):
                row_vals = {str(v).strip().lower() for v in df_raw.iloc[i] if pd.notna(v)}
                if row_vals & tokens:
                    df_detected = self._read_excel_bytes(file_bytes, header=i)
                    if _has_ml_header(df_detected):
                        return df_detected

        if df is not None and not df.empty:
            return df

        # Tenta CSV se falhar
        return self._read_csv_bytes(file_bytes)

    def _filter_cancelations(self) -> None:
        if "Estado" in self.df.columns:
            estado_series = self.df["Estado"]
            if isinstance(estado_series, pd.DataFrame):
                estado_series = estado_series.iloc[:, 0]
            regex_cancelados = "|".join(STATUS_CANCELADOS)
            self.df = self.df[
                ~estado_series.astype(str).str.contains(regex_cancelados, case=False, na=False)
            ]

        # Descarta linhas sem nenhum dado financeiro preenchido (ex: pacotes/pedidos ainda sem faturamento de tarifa)
        present_fin_cols = [c for c in FINANCIAL_PRESENCE_COLUMNS if c in self.df.columns]
        if present_fin_cols and not self.df.empty:
            has_any_financial = pd.Series(False, index=self.df.index)
            for col in present_fin_cols:
                vals = self.df[col].astype(object).astype(str).str.strip().str.lower()
                has_any_financial = has_any_financial | ~vals.isin(["", "nan", "none", "<na>", "-"])
            self.df = self.df[has_any_financial]

    def _custom_preprocessing(self) -> None:
        # Remove colunas Unnamed ou geradas para cabecalhos vazios (col_N)
        self.df = self.df.loc[:, ~self.df.columns.str.contains(r"^(?:Unnamed|col_\d+$)")]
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
                self._clean_numeric_col(col)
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

        rename_map = {"Unidades": "contagem_pedidos"}
        for col in ORDER_ID_COLUMNS:
            if col in self.df.columns:
                rename_map[col] = "Id do Pedido Unificado"
                break
        self.df.rename(columns=rename_map, inplace=True)

        if "contagem_pedidos" in self.df.columns:
            unidades_col = self.df["contagem_pedidos"]
            if isinstance(unidades_col, pd.DataFrame):
                unidades_col = unidades_col.iloc[:, 0]
            self.df["contagem_pedidos"] = (
                pd.to_numeric(unidades_col.astype(object), errors="coerce").fillna(1).astype(int)
            )
        if "Id do Pedido Unificado" in self.df.columns:
            def _clean_order_id(val: object) -> str:
                if val is None or (isinstance(val, float) and pd.isna(val)):
                    return ""
                s = str(val).strip()
                if not s or s.lower() in ("nan", "none", "<na>"):
                    return ""
                if s.endswith(".0"):
                    s = s[:-2]
                return s

            self.df["Id do Pedido Unificado"] = self.df["Id do Pedido Unificado"].apply(_clean_order_id)

    def _extract_dates(self) -> None:
        self.df["dia"] = pd.NA
        self.df["mes"] = "Desconhecido"
        self.df["ano"] = pd.NA

        col_data = next((c for c in DATE_COLUMNS if c in self.df.columns), None)
        if col_data is None:
            cols_lower = {c.lower(): c for c in self.df.columns}
            col_data = next(
                (cols_lower[c.lower()] for c in DATE_COLUMNS if c.lower() in cols_lower),
                None,
            )

        if col_data is None or self.df.empty:
            return

        # Regex robusto: "12 de dezembro de 2025" ou "12 de dez de 2025"
        regex_data = r"(\d+)\s+de\s+([a-zA-ZçÇ]+)\s+de\s+(\d{4})"
        datas_regex = self.df[col_data].astype(str).str.lower().str.extract(regex_data)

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

            datas_fmt = self.df.loc[mask_fail, col_data].apply(_parse)
            self.df.loc[mask_fail, "dia"] = datas_fmt.dt.day.astype("Int64")
            self.df.loc[mask_fail, "ano"] = datas_fmt.dt.year.astype("Int64")
            self.df.loc[mask_fail, "mes"] = datas_fmt.dt.month.map(MESES_MAPA).fillna("Desconhecido")
