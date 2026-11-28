"""Processador TikTok Shop - processamento em memoria para Pareto."""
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
            if df is not None and not df.empty:
                cols_lower = {str(c).strip().lower() for c in df.columns}
                if "order id" not in cols_lower and "id do pedido" not in cols_lower:
                    for idx, row in df.head(15).iterrows():
                        vals_lower = {
                            str(v).strip().lower()
                            for v in row.values
                            if pd.notna(v)
                        }
                        if "id do pedido" in vals_lower or "order id" in vals_lower:
                            shifted = self._read_excel_bytes(file_bytes, header=int(idx) + 1)
                            if shifted is not None and not shifted.empty:
                                df = shifted
                            break
            if df is None or df.empty:
                # Fallback para CSV se o arquivo tiver extensão .xlsx mas for texto/csv
                for enc in ["utf-8-sig", "utf-8", "latin-1", "cp1252"]:
                    try:
                        df = self._read_csv_bytes(file_bytes, encoding=enc, sep=",")
                        if df is not None and not df.empty and ("Order ID" in df.columns or "ID do pedido" in df.columns or any("order" in str(c).lower() for c in df.columns)):
                            break
                    except Exception:
                        continue
        else:
            for enc in ["utf-8-sig", "utf-8", "latin-1", "cp1252"]:
                try:
                    df = self._read_csv_bytes(file_bytes, encoding=enc, sep=",")
                    if df is not None and not df.empty and ("Order ID" in df.columns or "ID do pedido" in df.columns or any("order" in str(c).lower() for c in df.columns)):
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
        order_col = next(
            (c for c in df.columns if str(c).strip().lower() in ("order id", "id do pedido", "order_id")),
            next((c for c in df.columns if "order" in str(c).lower()), df.columns[0]),
        )
        df = df[df[order_col].notna()].copy()
        df = df[
            ~df[order_col]
            .astype(str)
            .str.lower()
            .str.contains("platform unique|the order's|observa|total de transa|^id do pedido$|^nan$|^none$|^$", na=False, regex=True)
        ].reset_index(drop=True)

        return df

    def _is_financial_statement(self) -> bool:
        return (
            "Receita do pedido" in self.df.columns
            and (
                "Tarifa de comissão da plataforma" in self.df.columns
                or "Taxa de serviço do SFP" in self.df.columns
            )
        )

    def _filter_cancelations(self) -> None:
        is_financial = self._is_financial_statement()

        for col in ["Order Status", "Status do pedido", "Status"]:
            if col in self.df.columns:
                self.df = self.df[
                    ~self.df[col].astype(str).str.contains(
                        r"cancel|refund|return|devolv|reembols", case=False, na=False, regex=True
                    )
                ]
                break

        for ret_col in ["Cancelation/Return Type", "Cancellation/Return Type"]:
            if ret_col in self.df.columns:
                self.df = self.df[
                    ~self.df[ret_col].astype(str).str.contains(
                        r"cancel|refund|return|devolv|reembols", case=False, na=False, regex=True
                    )
                ]
                break

        if "Reembolsos de produtos" in self.df.columns:
            self._clean_numeric_col("Reembolsos de produtos")
            self.df = self.df[self.df["Reembolsos de produtos"] >= -0.001]

        if is_financial and "Receita do pedido" in self.df.columns:
            self._clean_numeric_col("Receita do pedido")
            self.df = self.df[self.df["Receita do pedido"] > 0]

    def _custom_preprocessing(self) -> None:
        # Renomeia ID do pedido
        for col in ["Order ID", "ID do pedido", "Order Id", "order_id"]:
            if col in self.df.columns:
                self.df.rename(columns={col: "Id do Pedido Unificado"}, inplace=True)
                break

        # Renomeia Produto
        for col in ["Product Name", "Nome do Produto", "Nome do produto", "Product"]:
            if col in self.df.columns:
                self.df.rename(columns={col: "Produto"}, inplace=True)
                break

        # Renomeia SKU
        for col in ["Seller SKU", "ID do SKU", "SKU ID", "SKU", "Número de referência SKU", "Nome do SKU"]:
            if col in self.df.columns:
                self.df.rename(columns={col: "SKU"}, inplace=True)
                break

    def _calculate_metrics(self) -> None:
        def get_series(col_name: str) -> pd.Series:
            if col_name in self.df.columns:
                return pd.to_numeric(self.df[col_name], errors="coerce").fillna(0.0)
            return pd.Series(0.0, index=self.df.index)

        if self._is_financial_statement():
            fin_numeric_cols = [
                "Receita do pedido",
                "Itens vendidos",
                "Tarifa de comissão da plataforma",
                "Comissão paga aos criadores",
                "Comissão paga às agências parceiras",
                "Comissão de Anúncios da loja paga aos criadores",
                "Comissão de Anúncios da loja paga às agências parceiras",
                "Taxa de anúncio de GMV Max",
                "Taxa por item vendido",
                "Taxa de serviço do SFP",
                "Custo de frete coberto pelo TikTok Shop",
                "Taxa de envio do cliente",
                "Taxa de envio do cliente reembolsada",
                "Custo de frete para devoluções",
                "Custo do frete",
            ]
            for col in fin_numeric_cols:
                if col in self.df.columns:
                    self._clean_numeric_col(col)

            self.df["faturamento"] = get_series("Receita do pedido")
            self.df["comissoes"] = (
                get_series("Tarifa de comissão da plataforma").abs()
                + get_series("Taxa por item vendido").abs()
                + get_series("Comissão paga aos criadores").abs()
                + get_series("Comissão paga às agências parceiras").abs()
                + get_series("Comissão de Anúncios da loja paga aos criadores").abs()
                + get_series("Comissão de Anúncios da loja paga às agências parceiras").abs()
                + get_series("Taxa de anúncio de GMV Max").abs()
            )
            net_shipping = -(
                get_series("Custo do frete")
                + get_series("Custo de frete coberto pelo TikTok Shop")
                + get_series("Taxa de envio do cliente")
                + get_series("Taxa de envio do cliente reembolsada")
                + get_series("Custo de frete para devoluções")
            )
            self.df["frete"] = get_series("Taxa de serviço do SFP").abs() + net_shipping
            self.df["lucro_liquido"] = (
                self.df["faturamento"] - (self.df["comissoes"] + self.df["frete"])
            ).fillna(0.0)
            if "Itens vendidos" in self.df.columns:
                self.df["contagem_pedidos"] = get_series("Itens vendidos").clip(lower=1.0)
            else:
                self.df["contagem_pedidos"] = 1.0
            return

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

        # Faturamento
        if "Order Amount" in self.df.columns:
            self.df["faturamento"] = get_series("Order Amount")
        elif "SKU Subtotal After Discount" in self.df.columns:
            self.df["faturamento"] = get_series("SKU Subtotal After Discount")
        else:
            self.df["faturamento"] = 0.0

        # Frete
        self.df["frete"] = get_series("Shipping Fee After Discount")

        # Comissoes: OrderSKUList nao exporta comissão financeira do TikTok Shop;
        # descontos de SKU ja foram abatidos antes de Order Amount e nao sao comissao.
        # Se vierem colunas de liquidacao/comissao explicita, soma-las.
        commission_cols = [
            c for c in [
                "TikTok Shop commission fee",
                "Platform commission",
                "Affiliate commission",
                "Transaction fee",
                "Total fees",
            ]
            if c in self.df.columns
        ]
        if commission_cols:
            for col in commission_cols:
                self.df[col] = (
                    self.df[col]
                    .astype(object)
                    .astype(str)
                    .str.replace("BRL", "", regex=False)
                    .str.replace("R$", "", regex=False)
                    .str.strip()
                )
                self._clean_numeric_col(col)
            com_series = pd.Series(0.0, index=self.df.index)
            for col in commission_cols:
                com_series = com_series + pd.to_numeric(self.df[col], errors="coerce").fillna(0.0).abs()
            self.df["comissoes"] = com_series
        else:
            self.df["comissoes"] = 0.0

        # Lucro liquido estimado
        self.df["lucro_liquido"] = (self.df["faturamento"] - (self.df["comissoes"] + self.df["frete"])).fillna(0.0)

        # Contagem de pedidos / itens
        if "Quantity" in self.df.columns:
            self.df["contagem_pedidos"] = get_series("Quantity")
        else:
            self.df["contagem_pedidos"] = 1.0

    def _extract_dates(self) -> None:
        date_cols = [
            c
            for c in [
                "Created Time",
                "Paid Time",
                "Data de pagamento do pedido",
                "Data de envio do pedido",
                "Data de liquidação do pedido",
                "RTS Time",
                "Data",
            ]
            if c in self.df.columns
        ]

        if not date_cols:
            self.df["dia"] = 1
            self.df["mes"] = "Janeiro"
            self.df["ano"] = 2026
            return

        dt = pd.Series(pd.NaT, index=self.df.index, dtype="datetime64[ns]")
        for col in date_cols:
            raw_str = (
                self.df[col]
                .astype(object)
                .astype(str)
                .str.strip()
                .str.replace(r"\.0$", "", regex=True)
            )
            mask_yyyymmdd = raw_str.str.fullmatch(r"\d{8}", na=False)
            parsed = pd.Series(pd.NaT, index=self.df.index, dtype="datetime64[ns]")
            if mask_yyyymmdd.any():
                parsed.loc[mask_yyyymmdd] = pd.to_datetime(
                    raw_str.loc[mask_yyyymmdd], format="%Y%m%d", errors="coerce"
                )
            if (~mask_yyyymmdd).any():
                parsed.loc[~mask_yyyymmdd] = pd.to_datetime(
                    self.df.loc[~mask_yyyymmdd, col], errors="coerce"
                )
            dt = dt.fillna(parsed)

        self.df["dia"] = dt.dt.day.fillna(1).astype(int)
        self.df["mes"] = dt.dt.month.fillna(1).astype(int).map(MESES_MAPA).fillna("Janeiro")
        self.df["ano"] = dt.dt.year.fillna(2026).astype(int)
