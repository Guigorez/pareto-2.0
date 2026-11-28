"""Processador Shopee - logica identica ao shopee_as.py original."""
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
        for status_col in ["Status do pedido", "Order Status"]:
            if status_col in self.df.columns:
                self.df = self.df[
                    ~self.df[status_col]
                    .astype(str)
                    .str.contains(r"cancel|devolv|reembols|refund|return", case=False, na=False, regex=True)
                ]
                break

        for refund_col in ["Status da Devolução / Reembolso", "Return / Refund Status", "Return/Refund Status"]:
            if refund_col in self.df.columns:
                raw = self.df[refund_col].fillna("").astype(str).str.strip()
                low = raw.str.lower()
                is_empty_or_rejected = (
                    low.isin(["", "nan", "none", "-", "não", "nao", "no"])
                    | low.str.contains(r"cancel|recus|rejeit|reject|declin|sem devol", regex=True)
                )
                self.df = self.df[is_empty_or_rejected]
                break

    def _custom_preprocessing(self) -> None:
        self._remove_columns(self.COLUNAS_REMOVER)
        # Produto
        for col in ["Nome do Produto", "Product Name", "Product"]:
            if col in self.df.columns:
                self.df.rename(columns={col: "Produto"}, inplace=True)
                break
        # SKU
        for col in ["Número de referência SKU", "SKU Reference No.", "Reference No."]:
            if col in self.df.columns:
                self.df.rename(columns={col: "SKU"}, inplace=True)
                break
        # ID do pedido
        for col in ["ID do pedido", "Order ID"]:
            if col in self.df.columns:
                self.df.rename(columns={col: "Id do Pedido Unificado"}, inplace=True)
                break

    def _calculate_metrics(self) -> None:
        colunas_numericas = [
            'Valor estimado do frete', 'Desconto de Frete Aproximado', 'Taxa de transação',
            'Taxa de comissão', 'Taxa de comissão bruta', 'Taxa de serviço', 
            'Taxa de serviço bruta', 'Taxa de serviço líquida',
            'Taxa de comissão líquida', 'Taxa de envio pagas pelo comprador',
            'Total global', 'Reembolso Shopee', 'Valor Total',
            'Preço acordado', 'Número de produtos pedidos', 'Quantity'
        ]
        for col in colunas_numericas:
            if col in self.df.columns:
                self._clean_numeric_col(col)

        def get_series(col_name):
            if col_name in self.df.columns:
                return pd.to_numeric(self.df[col_name], errors='coerce').fillna(0.0)
            return pd.Series([0.0] * len(self.df), index=self.df.index)

        taxa_envio_comprador = get_series('Taxa de envio pagas pelo comprador')
        desc_frete = get_series('Desconto de Frete Aproximado')
        val_frete_estimado = get_series('Valor estimado do frete')

        self.df['frete'] = (taxa_envio_comprador + desc_frete) - val_frete_estimado
        self.df['frete'] = self.df['frete'].fillna(0.0)

        taxa_comissao_liq = get_series('Taxa de comissão líquida')
        taxa_servico_liq = get_series('Taxa de serviço líquida')

        self.df['comissoes'] = (taxa_comissao_liq + taxa_servico_liq).abs()
        self.df['comissoes'] = self.df['comissoes'].fillna(0.0)

        if 'Total global' in self.df.columns:
            total_global = pd.to_numeric(self.df['Total global'], errors='coerce').fillna(0.0)
            self.df['faturamento'] = (total_global - taxa_envio_comprador).clip(lower=0.0)
        elif 'Subtotal do produto' in self.df.columns:
            self.df['faturamento'] = pd.to_numeric(self.df['Subtotal do produto'], errors='coerce').fillna(0.0)
        elif 'Valor Total' in self.df.columns:
            valor_total = pd.to_numeric(self.df['Valor Total'], errors='coerce').fillna(0.0)
            self.df['faturamento'] = (valor_total - taxa_envio_comprador).clip(lower=0.0)
        else:
            self.df['faturamento'] = 0.0

        self.df['lucro_liquido'] = (self.df['faturamento'] - (self.df['comissoes'] + self.df['frete'])).fillna(0.0)

        if "Número de produtos pedidos" in self.df.columns:
            self.df["contagem_pedidos"] = get_series("Número de produtos pedidos")
        elif "Quantity" in self.df.columns:
             self.df["contagem_pedidos"] = get_series("Quantity")
        else:
            self.df["contagem_pedidos"] = 0.0

        for col in ["ID do pedido", "Order ID"]:
            if col in self.df.columns:
                self.df.rename(columns={col: "Id do Pedido Unificado"}, inplace=True)
                break
                
        if "Id do Pedido Unificado" in self.df.columns:
            self.df["Id do Pedido Unificado"] = self.df["Id do Pedido Unificado"].astype(str)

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
