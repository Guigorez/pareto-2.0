"""Processador TikTok Shop - processamento em memoria para Pareto."""
import re
from typing import Optional

import pandas as pd

from .base import MESES_MAPA, MarketplaceProcessor


class TikTokProcessor(MarketplaceProcessor):
    marketplace_name = "TikTok"

    def _read_bytes(self, file_bytes: bytes, filename: str) -> Optional[pd.DataFrame]:
        df = None
        is_excel = (
            filename.lower().endswith((".xlsx", ".xls", ".xlsm"))
            or file_bytes.startswith(b"PK\x03\x04")
            or file_bytes.startswith(b"\xd0\xcf\x11\xe0")
        )

        if is_excel:
            df = self._read_excel_bytes(file_bytes)
            if df is None or df.empty:
                # Fallback para CSV se o arquivo tiver extensão .xlsx mas for texto/csv
                for enc in ["utf-8-sig", "utf-8", "latin-1", "cp1252"]:
                    try:
                        df = self._read_csv_bytes(file_bytes, encoding=enc, sep=",")
                        if df is not None and not df.empty and ("Order ID" in df.columns or any("order" in str(c).lower() for c in df.columns)):
                            break
                    except Exception:
                        continue
        else:
            for enc in ["utf-8-sig", "utf-8", "latin-1", "cp1252"]:
                try:
                    df = self._read_csv_bytes(file_bytes, encoding=enc, sep=",")
                    if df is not None and not df.empty and ("Order ID" in df.columns or any("order" in str(c).lower() for c in df.columns)):
                        break
                except Exception:
                    continue

            if df is None or df.empty:
                df = self._read_csv_bytes(file_bytes)

            if df is None or df.empty:
                df = self._read_excel_bytes(file_bytes)

        if df is None or df.empty:
            return None

        # Limpeza de linhas descritivas de metadados do TikTok (ex: 'Platform unique order ID.')
        order_col = next((c for c in df.columns if "order" in str(c).lower()), df.columns[0])
        df = df[
            ~df[order_col]
            .astype(str)
            .str.lower()
            .str.contains("platform unique|the order's", na=False)
        ].reset_index(drop=True)

        return df

    def _filter_cancelations(self) -> None:
        for col in ["Order Status", "Status do pedido", "Status"]:
            if col in self.df.columns:
                self.df = self.df[
                    ~self.df[col].astype(str).str.contains("cancel", case=False, na=False)
                ]
                break

    def _custom_preprocessing(self) -> None:
        # Renomeia ID do pedido
        for col in ["Order ID", "ID do pedido", "Order Id", "order_id"]:
            if col in self.df.columns:
                self.df.rename(columns={col: "Id do Pedido Unificado"}, inplace=True)
                break

        # Renomeia Produto
        for col in ["Product Name", "Nome do Produto", "Product"]:
            if col in self.df.columns:
                self.df.rename(columns={col: "Produto"}, inplace=True)
                break

        # Renomeia SKU
        for col in ["Seller SKU", "SKU ID", "SKU", "Número de referência SKU"]:
            if col in self.df.columns:
                self.df.rename(columns={col: "SKU"}, inplace=True)
                break

    def _calculate_metrics(self) -> None:
        colunas_numericas = [
            "Order Amount", "SKU Subtotal After Discount", "SKU Subtotal Before Discount",
            "Shipping Fee After Discount", "Original Shipping Fee",
            "SKU Platform Discount", "SKU Seller Discount",
            "Shipping Fee Seller Discount", "Shipping Fee Platform Discount",
            "Payment platform discount", "Quantity", "Valor Total", "Valor"
        ]
        for col in colunas_numericas:
            if col in self.df.columns:
                self.df[col] = (
                    self.df[col]
                    .astype(object)
                    .astype(str)
                    .str.replace("BRL", "", regex=False)
                    .str.replace("R$", "", regex=False)
                    .str.strip()
                )
                self._clean_numeric_col(col)

        def get_series(col_name: str) -> pd.Series:
            if col_name in self.df.columns:
                return pd.to_numeric(self.df[col_name], errors="coerce").fillna(0.0)
            return pd.Series(0.0, index=self.df.index)

        # Faturamento
        if "Order Amount" in self.df.columns:
            self.df["faturamento"] = get_series("Order Amount")
        elif "SKU Subtotal After Discount" in self.df.columns:
            self.df["faturamento"] = get_series("SKU Subtotal After Discount")
        else:
            self.df["faturamento"] = 0.0

        # Frete
        self.df["frete"] = get_series("Shipping Fee After Discount")

        # Comissoes / Descontos da plataforma
        pl_disc = get_series("SKU Platform Discount")
        sel_disc = get_series("SKU Seller Discount")
        self.df["comissoes"] = (pl_disc + sel_disc).abs()

        # Lucro liquido estimado
        self.df["lucro_liquido"] = (self.df["faturamento"] - (self.df["comissoes"] + self.df["frete"])).fillna(0.0)

        # Contagem de pedidos / itens
        if "Quantity" in self.df.columns:
            self.df["contagem_pedidos"] = get_series("Quantity")
        else:
            self.df["contagem_pedidos"] = 1.0

    def _extract_dates(self) -> None:
        date_col = None
        for col in ["Created Time", "Paid Time", "RTS Time", "Data"]:
            if col in self.df.columns:
                date_col = col
                break

        if not date_col:
            self.df["dia"] = 1
            self.df["mes"] = "Janeiro"
            self.df["ano"] = 2026
            return

        dt = pd.to_datetime(self.df[date_col], errors="coerce")
        self.df["dia"] = dt.dt.day.fillna(1).astype(int)
        self.df["mes"] = dt.dt.month.fillna(1).astype(int).map(MESES_MAPA).fillna("Janeiro")
        self.df["ano"] = dt.dt.year.fillna(2026).astype(int)
