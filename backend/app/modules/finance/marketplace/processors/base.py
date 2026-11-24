"""
Base class para todos os processadores de marketplace do Pareto.
Adaptado do taxas-e-comissoes-main para funcionar em memoria (sem I/O de disco).
Recebe bytes do arquivo e retorna DataFrame processado.
"""
import io
import warnings
from abc import ABC, abstractmethod
from typing import Optional

import pandas as pd

try:
    import polars as pl
except ImportError:
    pl = None  # type: ignore

warnings.filterwarnings("ignore")

MESES_MAPA = {
    1: "Janeiro", 2: "Fevereiro", 3: "Março", 4: "Abril",
    5: "Maio", 6: "Junho", 7: "Julho", 8: "Agosto",
    9: "Setembro", 10: "Outubro", 11: "Novembro", 12: "Dezembro",
}

# Regex para detectar produtos Novoon (AirFryer/Mixer) na AnimoShop
# Lógica idêntica ao legacy: AirFryer é sempre Novoon.
# Mixer/Misturador é Novoon EXCETO se for de "bebidas", "portátil" ou "oikos" (esses são AnimoShop).
NOVOON_AIRFRYER_REGEX = r"air\s*fryer"
NOVOON_MIXER_REGEX = r"mixer|misturador"
NOVOON_MIXER_EXCLUSION_REGEX = r"bebidas|portátil|portatil|oikos"
# Regex simplificada (sem exclusão) para uso em contextos que não suportam lógica composta
NOVOON_PRODUCT_REGEX = r"air\s*fryer|mixer|misturador"


class MarketplaceProcessor(ABC):
    """
    Classe base para processadores de marketplace no Pareto.
    Toda logica de arquivo foi removida — recebe bytes em memoria.
    """

    marketplace_name: str = ""

    def process_file(self, file_bytes: bytes, filename: str) -> pd.DataFrame:
        """
        Ponto de entrada principal. Recebe bytes do arquivo,
        processa e retorna DataFrame padronizado.
        """
        self.filename = filename
        self._forced_year = None
        self._forced_month_num = None
        
        import re
        match = re.search(r'(\d{4})[.-](\d{1,2})', filename)
        if match:
            self._forced_year = int(match.group(1))
            self._forced_month_num = int(match.group(2))

        df = self._read_bytes(file_bytes, filename)
        if df is None or df.empty:
            return pd.DataFrame()

        # Padroniza nomes de colunas
        df.columns = df.columns.astype(str).str.strip()
        self.df = df

        self._filter_cancelations()
        self._standardize_product_name()
        self._custom_preprocessing()
        self._extract_dates()
        self._calculate_metrics()

        # Arredondamento final
        for col in ["faturamento", "frete", "comissoes", "lucro_liquido"]:
            if col in self.df.columns:
                try:
                    self.df[col] = self.df[col].round(2)
                except Exception:
                    pass

        # Adiciona coluna MarketPlace
        self.df["MarketPlace"] = self.marketplace_name

        return self.df

    # ------------------------------------------------------------------ #
    #  Metodos abstratos — cada marketplace implementa o seu              #
    # ------------------------------------------------------------------ #

    @abstractmethod
    def _read_bytes(self, file_bytes: bytes, filename: str) -> Optional[pd.DataFrame]:
        """Le os bytes e retorna um DataFrame bruto."""
        ...

    def _filter_cancelations(self) -> None:
        """Hook — sobrescrever se necessario."""
        pass

    def _custom_preprocessing(self) -> None:
        """Hook — sobrescrever para limpar/renomear colunas especificas."""
        pass

    @abstractmethod
    def _calculate_metrics(self) -> None:
        """Calcula faturamento, frete, comissoes e lucro_liquido."""
        ...

    @abstractmethod
    def _extract_dates(self) -> None:
        """Extrai dia, mes (nome PT), ano."""
        ...

    # ------------------------------------------------------------------ #
    #  Utilitarios compartilhados (identicos ao original)                 #
    # ------------------------------------------------------------------ #

    def _clean_numeric_col(self, col_name: str) -> None:
        """
        Converte coluna para float tratando R$ e formato brasileiro (1.234,56).
        Mantido identico ao original para garantir mesmos resultados.
        """
        if col_name not in self.df.columns:
            self.df[col_name] = 0.0
            return

        # Força cast para object antes de tratar strings para evitar conflitos de dtypes do pandas 3.0 (Arrow)
        s = (
            self.df[col_name]
            .astype(object)
            .astype(str)
            .str.replace("R$", "", regex=False)
            .str.replace(" ", "", regex=False)
            .str.strip()
        )

        mask_comma = s.str.contains(",", regex=False)
        s_br = s[mask_comma].str.replace(".", "", regex=False).str.replace(",", ".", regex=False)
        s_us = s[~mask_comma]

        # Criamos um Series temporario para o resultado numerico
        numeric_series = pd.Series(0.0, index=self.df.index)
        numeric_series[mask_comma] = pd.to_numeric(s_br, errors="coerce")
        numeric_series[~mask_comma] = pd.to_numeric(s_us, errors="coerce")
        
        self.df[col_name] = numeric_series.fillna(0.0)

    def _standardize_product_name(self) -> None:
        """Garante que a coluna de produto se chame 'Produto'."""
        if "Produto" not in self.df.columns:
            for possible in [
                "produto",
                "Título do anúncio",
                "Nome do Produto",
                "Título do produto",
                "TÃ­tulo do produto",
            ]:
                if possible in self.df.columns:
                    self.df.rename(columns={possible: "Produto"}, inplace=True)
                    break

    def _remove_columns(self, columns_to_remove: list[str]) -> None:
        cols_existing = set(self.df.columns)
        cols_drop = [c for c in columns_to_remove if c in cols_existing]
        if not cols_drop:
            cols_lower = {c.lower(): c for c in self.df.columns}
            for c_rem in columns_to_remove:
                if c_rem.lower() in cols_lower:
                    cols_drop.append(cols_lower[c_rem.lower()])
        self.df.drop(columns=cols_drop, errors="ignore", inplace=True)

    @staticmethod
    def _deduplicate_columns(cols: list[str]) -> list[str]:
        """Desduplica nomes de colunas repetidos como o pandas (Col, Col.1, Col.2)."""
        seen: dict[str, int] = {}
        result: list[str] = []
        for col in cols:
            if col not in seen:
                seen[col] = 0
                result.append(col)
            else:
                seen[col] += 1
                candidate = f"{col}.{seen[col]}"
                while candidate in seen:
                    seen[col] += 1
                    candidate = f"{col}.{seen[col]}"
                seen[candidate] = 0
                result.append(candidate)
        return result

    @staticmethod
    def _read_excel_bytes(file_bytes: bytes, header: int = 0, engine: str = "openpyxl") -> Optional[pd.DataFrame]:
        # Fast path com python-calamine (Rust): lê .xlsx e .xls 5x-15x mais rápido preservando tipos nativos
        try:
            from python_calamine import CalamineWorkbook

            wb = CalamineWorkbook.from_object(io.BytesIO(file_bytes))
            rows = wb.get_sheet_by_index(0).to_python(skip_empty_area=False)
            if rows and len(rows) > header:
                header_row = rows[header]
                cols = MarketplaceProcessor._deduplicate_columns([
                    str(c).strip() if c is not None and str(c).strip() != "" else f"col_{i}"
                    for i, c in enumerate(header_row)
                ])
                if len(cols) > 1:
                    width = len(cols)
                    data_rows = [
                        list(r[:width]) + [None] * max(0, width - len(r))
                        for r in rows[header + 1 :]
                    ]
                    return pd.DataFrame(data_rows, columns=cols)
        except Exception:
            pass

        # Leitura direta com openpyxl (evita bug de read_only=True do pandas que corta colunas de planilhas como TikTok)
        try:
            import openpyxl
            wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
            ws = wb.active
            rows = list(ws.iter_rows(values_only=True))
            if rows and len(rows) > header:
                header_row = rows[header]
                cols = MarketplaceProcessor._deduplicate_columns([
                    str(c).strip() if c is not None and str(c).strip() != "" else f"col_{i}"
                    for i, c in enumerate(header_row)
                ])
                if len(cols) > 1:
                    return pd.DataFrame(rows[header + 1:], columns=cols)
        except Exception:
            pass

        # Fallback legado seguro com pandas
        try:
            return pd.read_excel(io.BytesIO(file_bytes), sheet_name=0, header=header, engine=engine)
        except Exception:
            return None

    @staticmethod
    def _read_csv_bytes(
        file_bytes: bytes,
        encoding: str = "utf-8-sig",
        sep: Optional[str] = None,
    ) -> Optional[pd.DataFrame]:
        # Fast path com Polars (Rust multithreaded SIMD CSV parser) sem depender de pyarrow
        if pl is not None and sep is not None:
            try:
                pldf = pl.read_csv(
                    io.BytesIO(file_bytes),
                    separator=sep,
                    encoding="utf8" if encoding in ("utf-8", "utf-8-sig") else "utf8-lossy",
                )
                return pd.DataFrame(pldf.to_dict(as_series=False))
            except Exception:
                pass

        # Fallback pandas com suporte a sep=None e encoding latin-1
        try:
            return pd.read_csv(
                io.BytesIO(file_bytes),
                encoding=encoding,
                sep=sep,
                engine="python",
            )
        except Exception:
            try:
                return pd.read_csv(
                    io.BytesIO(file_bytes),
                    encoding="latin-1",
                    sep=sep,
                    engine="python",
                )
            except Exception:
                return None
