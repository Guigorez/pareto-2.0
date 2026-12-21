from __future__ import annotations

import csv
import datetime
import hashlib
import io
import json
import re
import unicodedata
import xml.etree.ElementTree as ET
import zipfile
from datetime import date
from typing import Any, Dict, List, Optional, Set, Tuple, Union

from fastapi import HTTPException, UploadFile
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.modules.sales.ads_service import AdsService
from app.modules.sales.schemas import (
    AdSpendCreate,
)


class AdsUploadService:
    @staticmethod
    def _normalize_label(value: str) -> str:
        normalized = unicodedata.normalize("NFKD", value or "")
        normalized = "".join(c for c in normalized if not unicodedata.combining(c))
        return normalized.strip().lower()

    @staticmethod
    def _decode_csv(content: bytes) -> str:
        for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin1"):
            try:
                return content.decode(encoding)
            except UnicodeDecodeError:
                continue
        return content.decode("latin1", errors="replace")

    @staticmethod
    def safe_float(val: Any) -> float:
        """Converte strings com formato monetário brasileiro ou americano para float."""
        if val is None or val == "" or val == "-":
            return 0.0
        s = str(val).strip().replace("R$", "").replace("%", "").strip()
        if not s:
            return 0.0

        if "." in s and "," in s:
            if s.rfind(",") > s.rfind("."):
                s = s.replace(".", "").replace(",", ".")
            else:
                s = s.replace(",", "")
        elif "," in s:
            parts = s.split(",")
            if len(parts[-1]) == 3 and len(parts) > 1:
                s = s.replace(",", "")
            else:
                s = s.replace(",", ".")
        elif "." in s:
            parts = s.split(".")
            if len(parts[-1]) == 3 and len(parts) > 1:
                s = s.replace(".", "")

        try:
            return float(s)
        except ValueError:
            return 0.0

    @staticmethod
    def safe_int(v: Any) -> int:
        return int(AdsUploadService.safe_float(v))

    @staticmethod
    def _build_reader(text: str):
        # Limpa texto prévio para corrigir quebras e aspas de export da Shopee
        cleaned_lines = []
        for line in text.splitlines():
            line = line.strip()
            if line.startswith('"') and line.endswith('"') and len(line) > 2:
                inner = line[1:-1]
                if '""' in inner or ',' in inner or ';' in inner:
                    line = inner.replace('""', '"')
            cleaned_lines.append(line)
        cleaned_text = "\n".join(cleaned_lines)

        sample = cleaned_text[:8192]
        candidate_delimiters = [",", ";", "|", "\t"]
        sample_lines = [line for line in sample.splitlines() if line.strip()][:20]
        delimiter_scores = {
            delimiter: sum(line.count(delimiter) for line in sample_lines)
            for delimiter in candidate_delimiters
        }
        best_delimiter = max(delimiter_scores, key=delimiter_scores.get, default=",")
        delimiter = best_delimiter if delimiter_scores.get(best_delimiter, 0) > 0 else ","
        return csv.reader(io.StringIO(cleaned_text), delimiter=delimiter)

    @staticmethod
    def _extract_sheets_from_xlsx_bytes(content: bytes) -> List[List[List[str]]]:
        """
        Parser puro em biblioteca padrão (zipfile + xml.etree.ElementTree) para XLSX.
        Retorna todas as planilhas (abas) em ordem natural para suportar relatórios multi-aba (ex.: Mercado Livre).
        """
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as z:
                namelist = z.namelist()
                # 1. Carrega shared strings se existir (case-insensitive e agnóstico a namespace OOXML)
                shared_strings: List[str] = []
                ss_name = next((n for n in namelist if n.lower() == "xl/sharedstrings.xml"), None)
                if ss_name:
                    tree_ss = ET.fromstring(z.read(ss_name))
                    for si in tree_ss.findall(".//{*}si"):
                        t_elements = si.findall(".//{*}t")
                        shared_strings.append("".join(t.text or "" for t in t_elements))

                # 2. Localiza todas as planilhas em ordem natural (sheet1, sheet2, ..., sheet10)
                def _sheet_sort_key(path: str) -> Tuple[int, str]:
                    m = re.search(r"(\d+)\.xml$", path.lower())
                    return (int(m.group(1)) if m else 999999, path.lower())

                sheet_targets = sorted(
                    [
                        n for n in namelist
                        if n.lower().startswith("xl/worksheets/") and n.lower().endswith(".xml")
                    ],
                    key=_sheet_sort_key,
                )
                if not sheet_targets:
                    raise ValueError("Nenhuma planilha encontrada no arquivo XLSX.")

                sheets: List[List[List[str]]] = []
                for sheet_target in sheet_targets:
                    tree_sheet = ET.fromstring(z.read(sheet_target))
                    rows: List[List[str]] = []
                    for row_el in tree_sheet.findall(".//{*}row"):
                        row_cells: List[str] = []
                        for c in row_el.findall("./{*}c"):
                            # XLSX omite células vazias do XML. Use a referência da célula
                            # para manter o alinhamento com o cabeçalho quando isso ocorre.
                            cell_ref = c.get("r", "")
                            column_match = re.match(r"([A-Z]+)", cell_ref.upper())
                            column_index = None
                            if column_match:
                                column_index = 0
                                for letter in column_match.group(1):
                                    column_index = column_index * 26 + ord(letter) - ord("A") + 1
                                column_index -= 1

                            if column_index is not None and column_index < 16384:
                                if column_index >= len(row_cells):
                                    row_cells.extend([""] * (column_index - len(row_cells)))
                            else:
                                column_index = len(row_cells)

                            t = c.get("t")
                            v = c.find("./{*}v")
                            val = v.text if (v is not None and v.text is not None) else ""
                            if not val and t == "inlineStr":
                                is_t = c.findall("./{*}is//{*}t")
                                val = "".join(el.text or "" for el in is_t)
                            if t == "s" and val.isdigit():
                                idx = int(val)
                                val = shared_strings[idx] if idx < len(shared_strings) else val
                            if column_index == len(row_cells):
                                row_cells.append(val)
                            else:
                                row_cells[column_index] = val

                        # Se a linha vier com célula única contendo CSV (padrão Shopee export)
                        if len(row_cells) == 1 and ("," in row_cells[0] or ";" in row_cells[0]):
                            delim = ";" if ";" in row_cells[0] and "," not in row_cells[0] else ","
                            try:
                                parsed_csv_row = next(csv.reader([row_cells[0]], delimiter=delim))
                                rows.append([col.strip() for col in parsed_csv_row])
                            except Exception:
                                rows.append(row_cells)
                        elif row_cells:
                            rows.append([col.strip() if isinstance(col, str) else col for col in row_cells])

                    sheets.append(rows)

                return sheets
        except Exception as e:
            raise ValueError(f"Falha ao ler arquivo XLSX: {str(e)}")

    @staticmethod
    def _extract_rows_from_xlsx_bytes(content: bytes) -> List[List[str]]:
        """Extrai as linhas da primeira planilha de um XLSX."""
        return AdsUploadService._extract_sheets_from_xlsx_bytes(content)[0]

    @staticmethod
    def _extract_raw_sheets(content: bytes, filename: str = "") -> List[List[List[str]]]:
        """Extrai planilhas brutas (múltiplas abas em XLSX ou uma aba em CSV; rejeita .xls binário legado)."""
        if filename.lower().endswith(".xls") and not filename.lower().endswith(".xlsx"):
            raise ValueError(
                "Formato binário legado .xls (Excel 97-2003) não é suportado pelo backend do Pareto por motivos de segurança e compatibilidade. "
                "Exporte a planilha em formato moderno .xlsx ou .csv."
            )
        if content.startswith(b"\xd0\xcf\x11\xe0"):
            raise ValueError(
                "Arquivo detectado como formato binário legado .xls (BIFF8/OLE). "
                "O backend do Pareto aceita exclusivamente .xlsx (OpenXML) ou .csv."
            )

        is_xlsx = filename.lower().endswith(".xlsx") or content.startswith(b"PK\x03\x04")
        if is_xlsx:
            return AdsUploadService._extract_sheets_from_xlsx_bytes(content)

        return [AdsUploadService._extract_raw_rows(content, filename)]

    @staticmethod
    def _extract_raw_rows(content: bytes, filename: str = "") -> List[List[str]]:
        """Extrai linhas brutas de forma polimórfica (suporta CSV e XLSX; rejeita .xls binário legado)."""
        # Verifica se é formato binário antigo do Excel (.xls / Compound File Binary Format: D0 CF 11 E0)
        if filename.lower().endswith(".xls") and not filename.lower().endswith(".xlsx"):
            raise ValueError(
                "Formato binário legado .xls (Excel 97-2003) não é suportado pelo backend do Pareto por motivos de segurança e compatibilidade. "
                "Exporte a planilha da Shopee em formato moderno .xlsx ou .csv."
            )
        if content.startswith(b"\xd0\xcf\x11\xe0"):
            raise ValueError(
                "Arquivo detectado como formato binário legado .xls (BIFF8/OLE). "
                "O backend do Pareto aceita exclusivamente .xlsx (OpenXML) ou .csv."
            )

        is_xlsx = filename.lower().endswith(".xlsx") or content.startswith(b"PK\x03\x04")
        if is_xlsx:
            return AdsUploadService._extract_rows_from_xlsx_bytes(content)

        text = AdsUploadService._decode_csv(content)
        reader = AdsUploadService._build_reader(text)
        raw_rows = []
        for r in reader:
            if r:
                cleaned = [c.strip() if isinstance(c, str) else c for c in r]
                if any(cleaned):
                    raw_rows.append(cleaned)
        return raw_rows

    @staticmethod
    def _parse_metadata_and_header(
        raw_rows: List[List[str]]
    ) -> Tuple[Optional[date], Optional[date], bool, Optional[str], Optional[str], Optional[List[str]], List[List[str]], str]:
        """
        Localiza período nos metadados, identifica o cabeçalho real da tabela e determina o tipo do relatório.
        Retorna: (start_date, end_date, is_multi_day, raw_period_str, date_error, header_row, data_rows, report_type)
        """
        period_str: Optional[str] = None
        start_date: Optional[date] = None
        end_date: Optional[date] = None
        is_multi_day: bool = False
        date_error: Optional[str] = None

        header_row: Optional[List[str]] = None
        header_index: Optional[int] = None

        for idx, row in enumerate(raw_rows):
            if not row:
                continue

            first_col_clean = row[0].strip().lstrip("\ufeff")
            first_col_norm = AdsUploadService._normalize_label(first_col_clean)

            # Extração de período
            if first_col_norm.startswith("periodo") or first_col_norm.startswith("period"):
                if len(row) > 1 and row[1].strip():
                    period_str = row[1].strip()
                elif ":" in first_col_clean:
                    period_str = first_col_clean.split(":", 1)[1].strip()
                elif "," in first_col_clean:
                    period_str = first_col_clean.split(",", 1)[1].strip()

            # Detecção de cabeçalho
            normalized_cols = {
                AdsUploadService._normalize_label(col)
                for col in row
                if col and str(col).strip()
            }

            has_product_id = any("id do produto" in c or "id de produto" in c or c == "id do produto" for c in normalized_cols)
            has_name = any("nome do anuncio" in c or "nome do produto" in c for c in normalized_cols)

            if has_product_id and has_name:
                header_row = [c.strip().lstrip("\ufeff") for c in row if c is not None]
                header_index = idx
                break

        if not header_row or header_index is None:
            raise HTTPException(status_code=400, detail="Cabeçalho da tabela não encontrado no arquivo Shopee.")

        # Parsing rigoroso de datas do período sem fallback silencioso para hoje
        if period_str:
            try:
                # Trata formatos "15/10/2026 - 15/10/2026", "15/10/2026", "01/10/2026 a 15/10/2026"
                parts = re.split(r"\s*[-|a]\s*", period_str)
                d1 = datetime.datetime.strptime(parts[0].strip(), "%d/%m/%Y").date()
                d2 = d1
                if len(parts) > 1 and parts[1].strip():
                    d2 = datetime.datetime.strptime(parts[1].strip(), "%d/%m/%Y").date()
                start_date = d1
                end_date = d2
                is_multi_day = (d1 != d2)
            except Exception:
                start_date = None
                end_date = None
                is_multi_day = False
                date_error = f"Formato de data inválido no cabeçalho do arquivo: '{period_str}'."
        else:
            start_date = None
            end_date = None
            is_multi_day = False
            date_error = "Metadados de período ausentes ou não encontrados no arquivo exportado da Shopee."

        if is_multi_day and start_date and end_date:
            date_error = (
                f"Período agregado de múltiplos dias ({start_date.strftime('%d/%m/%Y')} a {end_date.strftime('%d/%m/%Y')}) "
                "detectado. Distribuição diária artificial não permitida pelo contrato de integridade. "
                "Importações agregadas de múltiplos dias estão bloqueadas para gravação diária direta "
                "para evitar alocação indevida de custos e distorção de KPIs diários. Exporte relatórios com granularidade de um único dia."
            )

        # Determinação do tipo de relatório
        normalized_header = {AdsUploadService._normalize_label(col) for col in header_row if col.strip()}
        has_anuncio = any("nome do anuncio" in c for c in normalized_header)
        has_produto = any("nome do produto" in c for c in normalized_header)

        # Se tem "Nome do Produto" mas NÃO "Nome do Anúncio", é a planilha de campanha específica (GMV Max)
        if has_produto and not has_anuncio:
            report_type = "GMV_MAX"
        else:
            report_type = "DADOS_GERAIS"

        data_rows = raw_rows[header_index + 1 :]
        return start_date, end_date, is_multi_day, period_str, date_error, header_row, data_rows, report_type

    @staticmethod
    def _is_revenue_column(normalized_col: str, provider: str = "SHOPEE") -> bool:
        """Identify whether a normalized header represents ad-attributed revenue/GMV."""
        collapsed = re.sub(r"\s+", " ", normalized_col or "").strip()
        excluded = ("taxa", "custo", "rate", "cost")
        if provider == "ML":
            return (
                collapsed == "receita"
                or collapsed.startswith("receita (")
                or collapsed.startswith("receita por vendas")
            ) and not any(ex in collapsed for ex in excluded)
        if provider == "TIKTOK":
            tokens = ("receita", "gmv", "vendas", "revenue")
        else:
            tokens = ("receita", "gmv", "vendas")
        return any(tok in normalized_col for tok in tokens) and not any(
            ex in normalized_col for ex in excluded
        )

    @staticmethod
    def _detect_revenue_column(header_row: List[str], provider: str = "SHOPEE") -> bool:
        """Check whether the parsed table header includes at least one recognized revenue column."""
        for col in header_row:
            if not col or not str(col).strip():
                continue
            norm = AdsUploadService._normalize_label(str(col))
            if AdsUploadService._is_revenue_column(norm, provider=provider):
                return True
        return False

    @staticmethod
    def _parse_row_metrics(row_dict: Dict[str, Any], provider: str = "SHOPEE") -> Dict[str, Any]:
        """Extrai valores numéricos de forma robusta e defensiva."""
        columns = [(AdsUploadService._normalize_label(k), str(v).strip())
                   for k, v in row_dict.items() if k]

        def select_metric(candidates, default=None):
            # Never pick Placed/Paid/Confirmed by the order of CSV columns.
            # A report must expose one order-state family for import.
            families = set()
            for label, _ in candidates:
                if re.search(r"\bplaced\b|realizad", label):
                    families.add("placed")
                elif re.search(r"\bpaid\b|\bpag[oa]s?\b", label):
                    families.add("paid")
                elif re.search(r"\bconfirmed\b|confirmad", label):
                    families.add("confirmed")
                else:
                    families.add("unspecified")
            if len(families) > 1:
                raise ValueError(
                    "Relatório com métricas de pedidos realizados, pagos ou confirmados misturadas. "
                    "Exporte apenas uma dessas bases para importar os resultados sem ambiguidade."
                )
            direct = [(k, v) for k, v in candidates if "diret" in k or "direct" in k]
            selected = direct or candidates
            if not selected:
                return default
            values = {AdsUploadService.safe_float(v) for _, v in selected}
            if len(values) > 1:
                raise ValueError("Relatório com colunas conflitantes para a mesma métrica de Ads.")
            return selected[0][1]

        excluded = ("taxa", "custo", "rate", "cost")
        if provider == "ML":
            collapsed_cols = [
                (re.sub(r"\s+", " ", k).strip(), v)
                for k, v in columns
            ]
            despesas_str = select_metric(
                [(k, v) for k, v in collapsed_cols
                 if k == "investimento" or k.startswith("investimento (") or k in ("despesas", "custo", "cost")],
                "0",
            )
            impressoes_str = select_metric([(k, v) for k, v in collapsed_cols if k in ("impressoes", "impressions")], "0")
            cliques_str = select_metric([(k, v) for k, v in collapsed_cols if k in ("cliques", "clicks")], "0")
            itens_vendidos_str = "0"

            direct_orders_str = select_metric([(k, v) for k, v in collapsed_cols if k == "vendas diretas"])
            indirect_orders_str = select_metric([(k, v) for k, v in collapsed_cols if k == "vendas indiretas"])
            total_ads_orders_str = select_metric([(k, v) for k, v in collapsed_cols if k.startswith("vendas por publicidade")])

            direct_rev_str = select_metric([(k, v) for k, v in collapsed_cols if k.startswith("receita por vendas diretas")])
            indirect_rev_str = select_metric([(k, v) for k, v in collapsed_cols if k.startswith("receita por vendas indiretas")])
            total_rev_str = select_metric([(k, v) for k, v in collapsed_cols if k == "receita" or k.startswith("receita (")])

            direct_orders = AdsUploadService.safe_int(direct_orders_str) if direct_orders_str is not None else 0
            indirect_orders = AdsUploadService.safe_int(indirect_orders_str) if indirect_orders_str is not None else 0
            conversoes = (
                AdsUploadService.safe_int(total_ads_orders_str)
                if total_ads_orders_str is not None
                else (direct_orders + indirect_orders)
            )
            direct_revenue = AdsUploadService.safe_float(direct_rev_str) if direct_rev_str is not None else 0.0
            indirect_revenue = AdsUploadService.safe_float(indirect_rev_str) if indirect_rev_str is not None else 0.0
            receita = (
                AdsUploadService.safe_float(total_rev_str)
                if total_rev_str is not None
                else round(direct_revenue + indirect_revenue, 2)
            )

            add_to_cart_str = "0"
            acos_str = select_metric([(k, v) for k, v in collapsed_cols if k == "acos" or k.startswith("acos (")])
            roas_str = select_metric([(k, v) for k, v in collapsed_cols if k == "roas" or k.startswith("roas (")])

            despesas = AdsUploadService.safe_float(despesas_str)
            impressoes = AdsUploadService.safe_int(impressoes_str)
            cliques = AdsUploadService.safe_int(cliques_str)
            parsed_acos = AdsUploadService.safe_float(acos_str) if acos_str and acos_str != "-" else None
            parsed_roas = AdsUploadService.safe_float(roas_str) if roas_str and roas_str != "-" else None
            return {
                "spent": despesas,
                "revenue": receita,
                "impressions": impressoes,
                "clicks": cliques,
                "items_sold": 0,
                "orders": conversoes,
                "add_to_cart": 0,
                "shopee_acos": parsed_acos,
                "shopee_roas": parsed_roas,
                "platform_acos": parsed_acos,
                "platform_roas": parsed_roas,
                "direct_orders": direct_orders,
                "indirect_orders": indirect_orders,
                "direct_revenue": direct_revenue,
                "indirect_revenue": indirect_revenue,
            }
        elif provider == "TIKTOK":
            despesas_str = select_metric(
                [(k, v) for k, v in columns if k in ("despesas", "custo", "investimento", "cost", "ad cost")],
                "0",
            )
            impressoes_str = select_metric([(k, v) for k, v in columns if k in ("impressoes", "impressions")], "0")
            cliques_str = select_metric([(k, v) for k, v in columns if k in ("cliques", "clicks")], "0")
            itens_vendidos_str = select_metric(
                [(k, v) for k, v in columns if "itens vendidos" in k or "items sold" in k],
                "0",
            )
            conversoes_str = select_metric(
                [(k, v) for k, v in columns
                 if ("convers" in k or "pedido" in k or "order" in k) and not any(x in k for x in excluded)]
            )
            receita_str = select_metric(
                [(k, v) for k, v in columns
                 if AdsUploadService._is_revenue_column(k, provider="TIKTOK")],
                "0",
            )
            add_to_cart_str = select_metric(
                [(k, v) for k, v in columns
                 if ("carrinho" in k or "add to cart" in k) and not any(x in k for x in ("taxa", "custo", "rate", "cost"))],
                "0",
            )
            acos_str = select_metric([(k, v) for k, v in columns if re.search(r"\bacos\b", k)])
            roas_str = select_metric([(k, v) for k, v in columns if re.search(r"\b(roas|roi)\b", k)])
        else:
            despesas_str = select_metric([(k,v) for k,v in columns if k in ("despesas", "custo", "investimento")], "0")
            impressoes_str = select_metric([(k,v) for k,v in columns if k == "impressoes"], "0")
            cliques_str = select_metric([(k,v) for k,v in columns if k == "cliques"], "0")
            itens_vendidos_str = select_metric([(k,v) for k,v in columns if "itens vendidos" in k or "items sold" in k], "0")
            conversoes_str = select_metric([(k,v) for k,v in columns
                if ("convers" in k or "pedido" in k) and not any(x in k for x in excluded)])
            receita_str = select_metric([(k,v) for k,v in columns
                if AdsUploadService._is_revenue_column(k, provider="SHOPEE")], "0")
            add_to_cart_str = select_metric([(k,v) for k,v in columns
                if "carrinho" in k and not any(x in k for x in ("taxa", "custo", "rate"))], "0")
            acos_str = select_metric([(k,v) for k,v in columns if re.search(r"\bacos\b", k)])
            roas_str = select_metric([(k,v) for k,v in columns if re.search(r"\broas\b", k)])

        despesas = AdsUploadService.safe_float(despesas_str)
        receita = AdsUploadService.safe_float(receita_str)
        impressoes = AdsUploadService.safe_int(impressoes_str)
        cliques = AdsUploadService.safe_int(cliques_str)
        itens_vendidos = AdsUploadService.safe_int(itens_vendidos_str)
        conversoes = (
            AdsUploadService.safe_int(conversoes_str)
            if conversoes_str is not None
            else itens_vendidos
        )
        add_to_cart = AdsUploadService.safe_int(add_to_cart_str)

        parsed_acos = AdsUploadService.safe_float(acos_str) if acos_str and acos_str != "-" else None
        parsed_roas = AdsUploadService.safe_float(roas_str) if roas_str and roas_str != "-" else None

        result = {
            "spent": despesas,
            "revenue": receita,
            "impressions": impressoes,
            "clicks": cliques,
            "items_sold": itens_vendidos,
            "orders": conversoes,
            "add_to_cart": add_to_cart,
            "shopee_acos": parsed_acos,
            "shopee_roas": parsed_roas,
        }
        if provider == "TIKTOK":
            result["platform_roas"] = parsed_roas
        return result

    @staticmethod
    def _is_paused_without_activity(item: Dict[str, Any]) -> bool:
        """Allow ignoring only a paused CPC listing with no activity beyond impressions.

        Inspect general metrics too: selecting direct revenue must not hide an
        attributed sale of another product in the same report row.
        """
        status = AdsUploadService._normalize_label(item.get("status") or "")
        if status not in {"pausado", "pausada", "paused"}:
            return False
        if any(item["metrics"][field] != 0 for field in (
            "spent", "revenue", "clicks", "orders", "items_sold", "add_to_cart",
        )):
            return False
        for key, value in item["row_dict"].items():
            label = AdsUploadService._normalize_label(key)
            if any(token in label for token in ("taxa", "rate", "custo por", "cost per")):
                continue
            if any(token in label for token in (
                "despesas", "investimento", "cliques", "clicks", "receita", "gmv",
                "vendas", "convers", "pedido", "itens vendidos", "items sold", "carrinho",
            )) and AdsUploadService.safe_float(value) != 0:
                return False
        return True

    @staticmethod
    def _extract_tiktok_date_from_filename(
        filename: str,
    ) -> Tuple[Optional[date], Optional[date], bool, Optional[str]]:
        """Extrai data única ou intervalo de datas a partir do nome do arquivo do TikTok Ads."""
        clean_name = (filename or "").strip()
        if not clean_name:
            return None, None, False, None

        candidates: List[date] = []

        # 1. Padrão ISO delimitado: YYYY-MM-DD / YYYY/MM/DD / YYYY_MM_DD / YYYY.MM.DD
        for y, m, d in re.findall(
            r"(?<!\d)(20\d{2})[-_/.](0[1-9]|1[0-2])[-_/.](0[1-9]|[12]\d|3[01])(?!\d)",
            clean_name,
        ):
            try:
                candidates.append(date(int(y), int(m), int(d)))
            except ValueError:
                continue

        # 2. Padrão brasileiro delimitado: DD-MM-YYYY / DD/MM/YYYY / DD_MM_YYYY / DD.MM.YYYY
        if not candidates:
            for d, m, y in re.findall(
                r"(?<!\d)(0[1-9]|[12]\d|3[01])[-_/.](0[1-9]|1[0-2])[-_/.](20\d{2})(?!\d)",
                clean_name,
            ):
                try:
                    candidates.append(date(int(y), int(m), int(d)))
                except ValueError:
                    continue

        # 3. Padrão compacto YYYYMMDD com bordas não numéricas (não confunde com IDs de campanha)
        if not candidates:
            for y, m, d in re.findall(
                r"(?<!\d)(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)",
                clean_name,
            ):
                try:
                    candidates.append(date(int(y), int(m), int(d)))
                except ValueError:
                    continue

        if not candidates:
            return None, None, False, None

        start_date = candidates[0]
        end_date = candidates[-1] if len(candidates) > 1 else candidates[0]
        is_multi_day = start_date != end_date
        date_error = None
        if is_multi_day:
            if start_date > end_date:
                start_date, end_date = end_date, start_date
            date_error = (
                f"Período agregado de múltiplos dias ({start_date.strftime('%d/%m/%Y')} a {end_date.strftime('%d/%m/%Y')}) "
                "detectado no nome do arquivo. Exporte relatórios com granularidade de um único dia."
            )
        return start_date, end_date, is_multi_day, date_error

    @staticmethod
    def _parse_tiktok_table(
        raw_rows: List[List[str]],
    ) -> Tuple[Optional[str], List[str], List[List[str]]]:
        """Identifica o cabeçalho da planilha TikTok Ads e retorna (period_str, header_row, data_rows)."""
        period_str: Optional[str] = None
        header_row: Optional[List[str]] = None
        header_index: Optional[int] = None

        for idx, row in enumerate(raw_rows):
            if not row:
                continue
            first_col_clean = str(row[0] or "").strip().lstrip("\ufeff")
            first_col_norm = AdsUploadService._normalize_label(first_col_clean)

            if (
                first_col_norm.startswith("periodo")
                or first_col_norm.startswith("period")
                or first_col_norm.startswith("data")
            ):
                if len(row) > 1 and str(row[1] or "").strip():
                    period_str = str(row[1]).strip()
                elif ":" in first_col_clean:
                    period_str = first_col_clean.split(":", 1)[1].strip()

            normalized_cols = {
                AdsUploadService._normalize_label(str(col))
                for col in row
                if col is not None and str(col).strip()
            }
            has_product_id = any(
                c in {"id do produto", "id de produto", "product id", "id do item"}
                or "id do produto" in c
                for c in normalized_cols
            )
            has_name = any(
                c in {"nome do produto", "product name", "nome do item"}
                or "nome do produto" in c
                for c in normalized_cols
            )
            if has_product_id and has_name:
                header_row = [str(c).strip().lstrip("\ufeff") for c in row if c is not None]
                header_index = idx
                break

        if not header_row or header_index is None:
            raise HTTPException(
                status_code=400,
                detail="Cabeçalho da tabela TikTok não encontrado (esperado 'Nome do produto' e 'ID do produto').",
            )

        return period_str, header_row, raw_rows[header_index + 1 :]

    _ML_MONTHS = {
        "jan": 1, "janeiro": 1, "january": 1,
        "fev": 2, "fevereiro": 2, "feb": 2, "february": 2,
        "mar": 3, "marco": 3, "march": 3,
        "abr": 4, "abril": 4, "apr": 4, "april": 4,
        "mai": 5, "maio": 5, "may": 5,
        "jun": 6, "junho": 6, "june": 6,
        "jul": 7, "julho": 7, "july": 7,
        "ago": 8, "agosto": 8, "aug": 8, "august": 8,
        "set": 9, "setembro": 9, "sep": 9, "sept": 9, "september": 9,
        "out": 10, "outubro": 10, "oct": 10, "october": 10,
        "nov": 11, "novembro": 11, "november": 11,
        "dez": 12, "dezembro": 12, "dec": 12, "december": 12,
    }

    @staticmethod
    def _normalize_ml_product_id(value: str) -> str:
        clean = (value or "").strip().upper()
        return re.sub(r"^(ML[A-Z])-(\d+)$", r"\1\2", clean)

    @staticmethod
    def _split_external_ids(value: str) -> List[str]:
        tokens = [
            AdsUploadService._normalize_ml_product_id(tok)
            for tok in re.split(r"[,;\s]+", value or "")
            if tok and tok.strip()
        ]
        return list(dict.fromkeys(tokens))

    @staticmethod
    def _extract_ml_dates(value: Any) -> List[date]:
        text = AdsUploadService._normalize_label(str(value or ""))
        if not text or text == "-":
            return []

        found: List[Tuple[int, date]] = []
        used_spans: List[Tuple[int, int]] = []

        def overlaps(span: Tuple[int, int]) -> bool:
            return any(not (span[1] <= s or span[0] >= e) for s, e in used_spans)

        # 1. Text month format: "23-nov-2026", "23 novembro 2026", "23 de novembro de 2026"
        for m in re.finditer(
            r"(?<!\d)(\d{1,2})[-/\s]+(?:de\s+)?([a-z]+)[-/\s]+(?:de\s+)?(20\d{2})(?!\d)",
            text,
        ):
            month = AdsUploadService._ML_MONTHS.get(m.group(2))
            if not month:
                continue
            try:
                dt = date(int(m.group(3)), month, int(m.group(1)))
                found.append((m.start(), dt))
                used_spans.append(m.span())
            except ValueError:
                continue

        # 2. ISO format: YYYY-MM-DD / YYYY/MM/DD
        for m in re.finditer(
            r"(?<!\d)(20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])(?!\d)",
            text,
        ):
            if overlaps(m.span()):
                continue
            try:
                dt = date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
                found.append((m.start(), dt))
                used_spans.append(m.span())
            except ValueError:
                continue

        # 3. Numeric BR format: DD/MM/YYYY / DD-MM-YYYY
        for m in re.finditer(
            r"(?<!\d)(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2})(?!\d)",
            text,
        ):
            if overlaps(m.span()):
                continue
            try:
                dt = date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
                found.append((m.start(), dt))
                used_spans.append(m.span())
            except ValueError:
                continue

        # 4. Excel serial date (e.g. 46349)
        if not found and re.fullmatch(r"\d{5}(?:\.\d+)?", text):
            serial = int(float(text))
            if 30000 <= serial <= 70000:
                found.append((0, date(1899, 12, 30) + datetime.timedelta(days=serial)))

        found.sort(key=lambda item: item[0])
        return [dt for _, dt in found]

    @staticmethod
    def _parse_ml_table(
        raw_rows_or_sheets: Union[List[List[str]], List[List[List[str]]]],
    ) -> Tuple[Optional[str], List[str], List[List[str]]]:
        """Identifica metadados e cabeçalho da planilha Mercado Livre Ads (suporta múltiplas abas XLSX)."""
        if raw_rows_or_sheets and isinstance(raw_rows_or_sheets[0], list) and raw_rows_or_sheets[0] and isinstance(raw_rows_or_sheets[0][0], list):
            sheets = raw_rows_or_sheets  # type: ignore[assignment]
        else:
            sheets = [raw_rows_or_sheets]  # type: ignore[list-item]

        period_str: Optional[str] = None
        header_row: Optional[List[str]] = None
        data_rows: List[List[str]] = []

        for sheet_rows in sheets:
            for idx, row in enumerate(sheet_rows):
                if not row:
                    continue

                # No relatório do Mercado Livre, "Período" pode aparecer em qualquer coluna (ex: col G -> col L)
                for col_i, cell in enumerate(row):
                    cell_clean = str(cell or "").strip().lstrip("\ufeff")
                    cell_norm = re.sub(r"\s+", " ", AdsUploadService._normalize_label(cell_clean)).strip()
                    if cell_norm in {"periodo", "period"} or cell_norm.startswith("periodo:") or cell_norm.startswith("period:"):
                        if ":" in cell_clean:
                            candidate = cell_clean.split(":", 1)[1].strip()
                            if candidate:
                                period_str = candidate
                        if not period_str:
                            for next_cell in row[col_i + 1 :]:
                                candidate = str(next_cell or "").strip()
                                if candidate:
                                    period_str = candidate
                                    break

                if header_row is not None:
                    continue

                normalized_cols = {
                    re.sub(r"\s+", " ", AdsUploadService._normalize_label(str(col))).strip()
                    for col in row
                    if col is not None and str(col).strip()
                }
                has_ad_code = any(
                    c in {
                        "codigo do anuncio",
                        "id do anuncio",
                        "codigo anuncio",
                        "ad code",
                        "ad id",
                        "item id",
                        "listing id",
                        "codigo da publicacao",
                        "id da publicacao",
                    }
                    or "codigo do anuncio" in c
                    or "id do anuncio" in c
                    for c in normalized_cols
                )
                has_ad_title = any(
                    c in {
                        "titulo do anuncio patrocinado",
                        "titulo do anuncio",
                        "nome do anuncio",
                        "anuncio patrocinado",
                        "titulo da publicacao",
                        "ad title",
                        "listing title",
                    }
                    or c.startswith("titulo do anuncio")
                    or c.startswith("nome do anuncio")
                    for c in normalized_cols
                )
                if has_ad_code and has_ad_title:
                    header_row = [str(c).strip().lstrip("\ufeff") for c in row if c is not None]
                    data_rows = sheet_rows[idx + 1 :]

        if not header_row:
            raise HTTPException(
                status_code=400,
                detail="Cabeçalho da tabela Mercado Livre não encontrado (esperado 'Código do anúncio' e 'Título do anúncio patrocinado').",
            )

        return period_str, header_row, data_rows

    @staticmethod
    def _resolve_catalog_mappings(
        session: Session,
        company_id: int,
        channel: str,
        profile_field: str,
        group_field: str,
        auto_prefix: str,
    ) -> Tuple[Dict[str, str], Dict[str, int], Dict[str, int]]:
        """Carrega mapeamentos de ID externo -> SKU e grupos existentes para Shopee ou TikTok."""
        from app.modules.inventory.models import ProductProfile
        from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem

        profile_col = getattr(ProductProfile, profile_field)
        group_col = getattr(AdsProductGroup, group_field)

        profiles = session.query(ProductProfile).filter(
            ProductProfile.company_id == company_id,
            profile_col.isnot(None),
        ).all()
        ext_to_sku: Dict[str, str] = {}
        for p in profiles:
            ext_val = (getattr(p, profile_field) or "").strip()
            if not ext_val:
                continue
            if channel == "ML":
                for token in AdsUploadService._split_external_ids(ext_val):
                    ext_to_sku[token] = p.product_sku
            else:
                ext_to_sku[ext_val] = p.product_sku

        skus = list(ext_to_sku.values())
        sku_to_group: Dict[str, int] = {}
        if skus:
            items = session.query(AdsProductGroupItem).filter(
                AdsProductGroupItem.company_id == company_id,
                AdsProductGroupItem.product_sku.in_(skus),
            ).all()
            camp_group_ids: Set[int] = set()
            if items:
                group_ids = {item.group_id for item in items}
                camp_group_ids = {
                    g.id
                    for g in session.query(AdsProductGroup).filter(
                        AdsProductGroup.company_id == company_id,
                        AdsProductGroup.id.in_(group_ids),
                    ).all()
                    if (g.code or "").startswith("CAMP-")
                }

            for item in items:
                if item.group_id in camp_group_ids:
                    continue
                if item.product_sku not in sku_to_group or item.is_primary:
                    sku_to_group[item.product_sku] = item.group_id

        for ext_id, p_sku in ext_to_sku.items():
            if p_sku not in sku_to_group:
                existing_grp = session.query(AdsProductGroup).filter(
                    AdsProductGroup.company_id == company_id,
                    AdsProductGroup.code == f"{auto_prefix}-{ext_id}",
                    AdsProductGroup.channel == channel,
                ).first()
                if existing_grp:
                    sku_to_group[p_sku] = existing_grp.id

        groups = session.query(AdsProductGroup).filter(
            AdsProductGroup.company_id == company_id,
            AdsProductGroup.channel.in_((channel, "GLOBAL")),
            group_col.isnot(None),
        ).all()
        profile_ext_ids = set(ext_to_sku)
        unresolved_group_ids = {
            g.id
            for g in groups
            if g.id is not None
            and getattr(g, group_field)
            and getattr(g, group_field).strip() not in profile_ext_ids
        }
        legacy_items = []
        if unresolved_group_ids:
            legacy_items = session.query(AdsProductGroupItem).filter(
                AdsProductGroupItem.company_id == company_id,
                AdsProductGroupItem.group_id.in_(unresolved_group_ids),
            ).all()

        groups_by_ext_id: Dict[str, List[Any]] = {}
        for group in groups:
            raw_ext = (getattr(group, group_field) or "").strip()
            if not raw_ext:
                continue
            tokens = AdsUploadService._split_external_ids(raw_ext) if channel == "ML" else [raw_ext]
            for ext_id in tokens:
                if ext_id not in profile_ext_ids:
                    groups_by_ext_id.setdefault(ext_id, []).append(group)

        items_by_group_id: Dict[int, Set[str]] = {}
        primary_skus_by_group_id: Dict[int, Set[str]] = {}
        for item in legacy_items:
            sku = (item.product_sku or "").strip()
            if not sku:
                continue
            items_by_group_id.setdefault(item.group_id, set()).add(sku)
            if item.is_primary is True:
                primary_skus_by_group_id.setdefault(item.group_id, set()).add(sku)

        ext_to_group_legacy: Dict[str, int] = {}
        for ext_id, candidate_groups in groups_by_ext_id.items():
            if len(candidate_groups) != 1:
                continue
            candidate_group = candidate_groups[0]
            candidate_skus = items_by_group_id.get(candidate_group.id, set())
            primary_skus = primary_skus_by_group_id.get(candidate_group.id, set())
            if not candidate_skus or len(primary_skus) > 1:
                continue
            product_sku = next(iter(primary_skus)) if primary_skus else min(candidate_skus)
            ext_to_sku[ext_id] = product_sku
            sku_to_group[product_sku] = candidate_group.id
            ext_to_group_legacy[ext_id] = candidate_group.id

        return ext_to_sku, sku_to_group, ext_to_group_legacy

    @staticmethod
    def _classify_and_build_inspection(
        *,
        session: Session,
        company_id: int,
        channel: str,
        id_key: str,
        group_field: str,
        auto_prefix: str,
        unmapped_reason: str,
        content: bytes,
        filename: str,
        raw_rows: List[List[str]],
        raw_item_records: List[Dict[str, Any]],
        aggregate_rows: List[Dict[str, Any]],
        start_date: Optional[date],
        end_date: Optional[date],
        is_multi_day: bool,
        date_error: Optional[str],
        report_type: str,
        ext_to_sku: Dict[str, str],
        sku_to_group: Dict[str, int],
        ext_to_group_legacy: Dict[str, int],
        date_source: Optional[str] = None,
        has_revenue_column: bool = True,
    ) -> Dict[str, Any]:
        """Núcleo compartilhado de conciliação, detecção de colisões e montagem da prévia."""
        from app.modules.sales.models import AdSpend

        overlap_notes: List[str] = []
        overlap_risk_detected = False

        if date_error:
            overlap_notes.append(date_error)
            overlap_risk_detected = True

        # Conciliação de Sobreposição (Anti-Duplicação) e Reconciliação Centesimal
        aggregate_items_output: List[Dict[str, Any]] = []
        if aggregate_rows and raw_item_records:
            overlap_risk_detected = True
            for agg in aggregate_rows:
                cent_diff_spent = round(abs(agg["spent"] - sum(it["metrics"]["spent"] for it in raw_item_records)), 2)
                rounding_msg = f" (diferença de precisão/arredondamento: R$ {cent_diff_spent:.2f})" if cent_diff_spent > 0 else ""
                overlap_notes.append(
                    f"Linha totalizadora '{agg['name']}' (ID: -) isolada com sucesso: "
                    f"Despesas R$ {agg['spent']:.2f} e GMV R$ {agg['gmv']:.2f} preservados "
                    f"sem soma duplicada aos itens individuais{rounding_msg}."
                )
                aggregate_items_output.append({
                    "name": agg["name"],
                    "shopee_product_id": agg["shopee_product_id"],
                    "spent": agg["spent"],
                    "gmv": agg["gmv"],
                    "impressions": agg["impressions"],
                    "clicks": agg["clicks"],
                    "orders": agg["orders"],
                    "note": "Linha totalizadora de campanha identificada; detalhamento garantido pelos itens individuais.",
                    "excluded_from_spend_to_prevent_duplication": True,
                })
        elif aggregate_rows and not raw_item_records:
            for agg in aggregate_rows:
                overlap_notes.append(
                    f"Linha agregada '{agg['name']}' (ID: -) identificada no relatório sem detalhamento de SKU. "
                    "Para alocação por SKU no Pareto, importe também o arquivo detalhado por produto."
                )
                aggregate_items_output.append({
                    "name": agg["name"],
                    "shopee_product_id": agg["shopee_product_id"],
                    "spent": agg["spent"],
                    "gmv": agg["gmv"],
                    "impressions": agg["impressions"],
                    "clicks": agg["clicks"],
                    "orders": agg["orders"],
                    "note": "Agregado sem detalhamento de produto; excluído de itens de SKU para preservar consistência.",
                    "excluded_from_spend_to_prevent_duplication": True,
                })

        # Consulta registros existentes de AdSpend na data para detectar colisões com registros manuais ou fontes concorrentes
        existing_spends_map: Dict[str, AdSpend] = {}
        existing_groups_map: Dict[int, Any] = {}
        if start_date:
            existing_records = session.query(AdSpend).filter(
                AdSpend.company_id == company_id,
                AdSpend.channel == channel,
                AdSpend.spend_date == start_date,
            ).all()
            for rec in existing_records:
                if rec.product_sku:
                    existing_spends_map[rec.product_sku.strip()] = rec

            existing_grp_ids = {rec.ads_group_id for rec in existing_records if rec.ads_group_id}
            if existing_grp_ids:
                from app.modules.sales.models import AdsProductGroup
                grps = session.query(AdsProductGroup).filter(
                    AdsProductGroup.company_id == company_id,
                    AdsProductGroup.id.in_(existing_grp_ids),
                ).all()
                for g in grps:
                    existing_groups_map[g.id] = g

        # Identificação de campanha de referência (GMV Max)
        campaign_name = "GMV Max da Loja"
        if report_type == "GMV_MAX":
            for agg in aggregate_rows:
                candidate = agg.get("name")
                if candidate:
                    campaign_name = candidate
                    break
        campaign_code = f"CAMP-{campaign_name[:30].strip()}"

        matched_items: List[Dict[str, Any]] = []
        unmapped_items: List[Dict[str, Any]] = []
        before_after_preview: List[Dict[str, Any]] = []

        manual_collision_skus: List[str] = []
        divergent_collision_skus: List[str] = []
        ambiguous_collision_skus: List[str] = []
        regressive_collision_skus: List[str] = []
        updated_skus: List[str] = []
        identical_skus: List[str] = []
        inserted_skus: List[str] = []
        ignored_skus: List[str] = []

        total_item_spent = 0.0
        total_item_gmv = 0.0
        total_item_impressions = 0
        total_item_clicks = 0
        total_item_orders = 0

        current_category = "CAMPANHA" if report_type == "GMV_MAX" else "DIARIO"

        sku_incoming_totals: Dict[str, Dict[str, Any]] = {}
        for it in raw_item_records:
            p_sku = ext_to_sku.get(it["external_id"])
            if not p_sku:
                continue
            m_it = it["metrics"]
            bucket = sku_incoming_totals.setdefault(
                p_sku,
                {
                    "spent": 0.0,
                    "revenue": 0.0,
                    "impressions": 0,
                    "clicks": 0,
                    "orders": 0,
                    "items_sold": 0,
                    "add_to_cart": 0,
                },
            )
            bucket["spent"] = round(bucket["spent"] + float(m_it["spent"] or 0.0), 2)
            bucket["revenue"] = round(bucket["revenue"] + float(m_it["revenue"] or 0.0), 2)
            bucket["impressions"] += int(m_it["impressions"] or 0)
            bucket["clicks"] += int(m_it["clicks"] or 0)
            bucket["orders"] += int(m_it["orders"] or 0)
            bucket["items_sold"] += int(m_it["items_sold"] or 0)
            bucket["add_to_cart"] += int(m_it["add_to_cart"] or 0)

        sku_eval_cache: Dict[str, Dict[str, Any]] = {}

        for it in raw_item_records:
            ext_id = it["external_id"]
            m = it["metrics"]

            total_item_spent += m["spent"]
            total_item_gmv += m["revenue"]
            total_item_impressions += m["impressions"]
            total_item_clicks += m["clicks"]
            total_item_orders += m["orders"]

            product_sku: Optional[str] = ext_to_sku.get(ext_id)
            group_id: Optional[int] = sku_to_group.get(product_sku) if product_sku else None

            if not product_sku or not group_id:
                legacy_grp = ext_to_group_legacy.get(ext_id)
                if legacy_grp:
                    group_id = group_id or legacy_grp

            if not product_sku:
                unmapped_entry: Dict[str, Any] = {
                    id_key: ext_id,
                    "name": it["name"],
                    "spent": m["spent"],
                    "gmv": m["revenue"],
                    "impressions": m["impressions"],
                    "clicks": m["clicks"],
                    "reason": unmapped_reason,
                }
                if channel in {"TIKTOK", "ML"}:
                    unmapped_entry["orders"] = m["orders"]
                if channel == "ML":
                    unmapped_entry["campaign_name"] = it.get("campaign_name") or None
                unmapped_items.append(unmapped_entry)
                continue

            agg_m = sku_incoming_totals[product_sku]
            inc_spent = round(float(agg_m["spent"] or 0.0), 2)
            inc_rev = round(float(agg_m["revenue"] or 0.0), 2)
            inc_impr = int(agg_m["impressions"] or 0)
            inc_clicks = int(agg_m["clicks"] or 0)
            inc_orders = int(agg_m["orders"] or 0)
            inc_items = int(agg_m["items_sold"] or 0)
            inc_cart = int(agg_m["add_to_cart"] or 0)

            inc_metrics = {
                "spent": inc_spent,
                "revenue": inc_rev,
                "impressions": inc_impr,
                "clicks": inc_clicks,
                "orders": inc_orders,
                "items_sold": inc_items,
                "add_to_cart": inc_cart,
            }

            if product_sku in sku_eval_cache:
                cached = sku_eval_cache[product_sku]
                action = cached["action"]
                provenance_status = cached["provenance_status"]
                is_manual_collision = cached["is_manual_collision"]
                is_divergent_collision = cached["is_divergent_collision"]
                before_metrics = cached["before_metrics"]
                after_metrics = cached["after_metrics"]
                diff_metrics = cached["diff_metrics"]
            else:
                existing_spend = existing_spends_map.get(product_sku)

                action = "insert"
                provenance_status = "new"
                is_manual_collision = False
                is_divergent_collision = False
                before_metrics = None
                after_metrics = inc_metrics
                diff_metrics = None

                if existing_spend is not None:
                    ex_spent = round(float(existing_spend.spent or 0.0), 2)
                    ex_rev = round(float(existing_spend.revenue or 0.0), 2)
                    ex_impr = int(existing_spend.impressions or 0)
                    ex_clicks = int(existing_spend.clicks or 0)
                    ex_orders = int(existing_spend.orders_with_ads or 0)
                    ex_items = int(existing_spend.items_sold or 0)
                    ex_cart = int(existing_spend.add_to_cart or 0)
                    ex_category = existing_spend.ads_category or "DIARIO"

                    before_metrics = {
                        "spent": ex_spent,
                        "revenue": ex_rev,
                        "impressions": ex_impr,
                        "clicks": ex_clicks,
                        "orders": ex_orders,
                        "items_sold": ex_items,
                        "add_to_cart": ex_cart,
                    }
                    diff_metrics = {
                        "spent": round(inc_spent - ex_spent, 2),
                        "revenue": round(inc_rev - ex_rev, 2),
                        "impressions": inc_impr - ex_impr,
                        "clicks": inc_clicks - ex_clicks,
                        "orders": inc_orders - ex_orders,
                        "items_sold": inc_items - ex_items,
                        "add_to_cart": inc_cart - ex_cart,
                    }

                    if ex_category == "MANUAL":
                        action = "collision_manual"
                        provenance_status = "manual"
                        is_manual_collision = True
                        manual_collision_skus.append(product_sku)
                    elif (
                        current_category == "DIARIO"
                        and ex_category == "CAMPANHA"
                        and AdsUploadService._is_paused_without_activity(it)
                    ):
                        action = "ignore_paused_without_activity"
                        provenance_status = "existing_campaign_preserved"
                        ignored_skus.append(product_sku)
                        after_metrics = before_metrics
                        diff_metrics = {field: 0 for field in before_metrics}
                    else:
                        is_strictly_identical = (
                            current_category == ex_category
                            and inc_spent == ex_spent
                            and inc_rev == ex_rev
                            and inc_impr == ex_impr
                            and inc_clicks == ex_clicks
                            and inc_orders == ex_orders
                            and inc_items == ex_items
                            and inc_cart == ex_cart
                        )

                        if is_strictly_identical:
                            action = "identical"
                            provenance_status = "identical_match"
                            identical_skus.append(product_sku)
                        else:
                            if current_category != ex_category:
                                action = "collision_divergent"
                                provenance_status = "divergent_report"
                                is_divergent_collision = True
                                divergent_collision_skus.append(product_sku)
                            else:
                                ex_group = existing_groups_map.get(existing_spend.ads_group_id) if existing_spend.ads_group_id else None
                                is_proven_origin = False

                                if report_type == "GMV_MAX":
                                    if ex_group and (ex_group.code == campaign_code or ex_group.name == campaign_name):
                                        is_proven_origin = True
                                else:
                                    ex_group_ext = (getattr(ex_group, group_field, None) or "").strip() if ex_group else ""
                                    ex_group_exts = (
                                        set(AdsUploadService._split_external_ids(ex_group_ext))
                                        if channel == "ML"
                                        else ({ex_group_ext} if ex_group_ext else set())
                                    )
                                    if ex_group and (
                                        ex_group.code == f"{auto_prefix}-{ext_id}"
                                        or ext_id in ex_group_exts
                                        or (channel in {"TIKTOK", "ML"} and group_id is not None and ex_group.id == group_id)
                                    ):
                                        is_proven_origin = True

                                if not is_proven_origin:
                                    action = "collision_ambiguous"
                                    provenance_status = "ambiguous_origin"
                                    is_divergent_collision = True
                                    ambiguous_collision_skus.append(product_sku)
                                    divergent_collision_skus.append(product_sku)
                                else:
                                    is_non_decreasing = (
                                        inc_spent >= ex_spent - 0.01
                                        and inc_rev >= ex_rev - 0.01
                                        and inc_impr >= ex_impr
                                        and inc_clicks >= ex_clicks
                                        and inc_orders >= ex_orders
                                        and inc_items >= ex_items
                                        and inc_cart >= ex_cart
                                    )
                                    is_strictly_greater = (
                                        inc_spent > ex_spent + 0.005
                                        or inc_rev > ex_rev + 0.005
                                        or inc_impr > ex_impr
                                        or inc_clicks > ex_clicks
                                        or inc_orders > ex_orders
                                        or inc_items > ex_items
                                        or inc_cart > ex_cart
                                    )

                                    if is_non_decreasing and is_strictly_greater:
                                        action = "update"
                                        provenance_status = "proven_same_origin"
                                        updated_skus.append(product_sku)
                                    else:
                                        action = "collision_regressive"
                                        provenance_status = "proven_same_origin"
                                        is_divergent_collision = True
                                        regressive_collision_skus.append(product_sku)
                                        divergent_collision_skus.append(product_sku)

                    before_after_preview.append({
                        "product_sku": product_sku,
                        id_key: ext_id,
                        "ad_name": it["name"],
                        "action": action,
                        "provenance": provenance_status,
                        "before": before_metrics,
                        "after": after_metrics,
                        "diff": diff_metrics,
                    })
                else:
                    inserted_skus.append(product_sku)

                sku_eval_cache[product_sku] = {
                    "action": action,
                    "provenance_status": provenance_status,
                    "is_manual_collision": is_manual_collision,
                    "is_divergent_collision": is_divergent_collision,
                    "before_metrics": before_metrics,
                    "after_metrics": after_metrics,
                    "diff_metrics": diff_metrics,
                }

            matched_entry: Dict[str, Any] = {
                id_key: ext_id,
                "ad_name": it["name"],
                "product_sku": product_sku,
                "group_id": group_id,
                "spent": m["spent"],
                "gmv": m["revenue"],
                "impressions": m["impressions"],
                "clicks": m["clicks"],
                "orders": m["orders"],
                "items_sold": m["items_sold"],
                "add_to_cart": m["add_to_cart"],
                "category": current_category,
                "status": it["status"],
                "has_manual_collision": is_manual_collision,
                "has_divergent_collision": is_divergent_collision,
                "action": action,
                "provenance_status": provenance_status,
                "before_metrics": before_metrics,
                "after_metrics": after_metrics,
                "diff_metrics": diff_metrics,
            }
            if channel == "ML":
                matched_entry["campaign_name"] = it.get("campaign_name") or None
                matched_entry["platform_acos"] = m.get("platform_acos")
                matched_entry["platform_roas"] = m.get("platform_roas")
                matched_entry["direct_orders"] = m.get("direct_orders", 0)
                matched_entry["indirect_orders"] = m.get("indirect_orders", 0)
                matched_entry["direct_revenue"] = m.get("direct_revenue", 0.0)
                matched_entry["indirect_revenue"] = m.get("indirect_revenue", 0.0)
            elif channel == "TIKTOK":
                matched_entry["platform_roas"] = m.get("platform_roas")
            else:
                matched_entry["shopee_acos"] = m["shopee_acos"]
                matched_entry["shopee_roas"] = m["shopee_roas"]

            matched_items.append(matched_entry)

        final_spent = round(total_item_spent if raw_item_records else sum(a["spent"] for a in aggregate_rows), 2)
        final_gmv = round(total_item_gmv if raw_item_records else sum(a["gmv"] for a in aggregate_rows), 2)
        final_impr = total_item_impressions if raw_item_records else sum(a["impressions"] for a in aggregate_rows)
        final_clicks = total_item_clicks if raw_item_records else sum(a["clicks"] for a in aggregate_rows)
        final_orders = total_item_orders if raw_item_records else sum(a["orders"] for a in aggregate_rows)

        if not has_revenue_column and final_spent > 0:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Coluna de receita/GMV não reconhecida no arquivo '{filename or 'upload'}' "
                    f"apesar de haver investimento registrado (R$ {final_spent:.2f}). "
                    "Verifique o cabeçalho da planilha antes de importar para evitar gravação silenciosa de receita zerada."
                ),
            )

        fmt = "xlsx" if (filename.lower().endswith(".xlsx") or content.startswith(b"PK\x03\x04")) else "csv"

        has_manual_collision = len(manual_collision_skus) > 0
        if has_manual_collision:
            overlap_risk_detected = True
            overlap_notes.append(
                f"Colisão com registro manual detectada para os SKUs: {', '.join(sorted(set(manual_collision_skus)))}. "
                "Registros manuais possuem prioridade e não podem ser sobrescritos por upload automatizado sem conciliação explícita. "
                "Gravação bloqueada para proteger a integridade dos dados manuais."
            )

        has_regressive_collision = len(regressive_collision_skus) > 0
        if has_regressive_collision:
            overlap_risk_detected = True
            reg_skus_str = ", ".join(sorted(set(regressive_collision_skus)))
            overlap_notes.append(
                f"Sobrescrita regressiva detectada para os SKUs: {reg_skus_str}. "
                "Os dados existentes no banco possuem métricas mais consolidadas ou superiores que o arquivo informado. "
                "Gravação bloqueada para prevenir perda de telemetria."
            )

        has_ambiguous_collision = len(ambiguous_collision_skus) > 0
        if has_ambiguous_collision:
            overlap_risk_detected = True
            amb_skus_str = ", ".join(sorted(set(ambiguous_collision_skus)))
            overlap_notes.append(
                f"Origem ambígua detectada para os SKUs: {amb_skus_str}. "
                "Mesma categoria encontrada no banco, porém o registro existente não possui vínculo comprovável de grupo com este relatório. "
                "Gravação bloqueada para prevenir sobrescrita destrutiva."
            )

        has_divergent_collision = len(divergent_collision_skus) > 0
        if has_divergent_collision:
            overlap_risk_detected = True
            div_skus_str = ", ".join(sorted(set(divergent_collision_skus)))
            overlap_notes.append(
                f"Colisão de telemetria concorrente detectada para os SKUs: {div_skus_str}. "
                "Já existem registros gravados para a mesma data com valores ou categorias divergentes "
                "(ex: GMV Max vs Dados Gerais/CPC). Para impedir sobrescrita destrutiva (last-write-wins) "
                "e preservar a integridade da telemetria, toda a importação foi bloqueada."
            )

        has_updates = len(updated_skus) > 0
        if has_updates and not overlap_risk_detected:
            upd_skus_str = ", ".join(sorted(set(updated_skus)))
            overlap_notes.append(
                f"Atualização legítima do mesmo relatório comprovada para os SKUs: {upd_skus_str}. "
                "Prévia antes/depois calculada com sucesso; importação explícita habilitada."
            )

        zero_rev_skus = sorted({
            item["product_sku"]
            for item in matched_items
            if item.get("action") != "ignore_paused_without_activity"
            and float(item.get("spent") or 0.0) > 0
            and float(item.get("gmv") or 0.0) <= 0
        })
        has_neighbor_revenue = (
            any(float(m.get("gmv") or 0.0) > 0 for m in matched_items)
            or any(float(u.get("gmv") or 0.0) > 0 for u in unmapped_items)
            or any(
                float(getattr(rec, "revenue", 0.0) or 0.0) > 0
                for sku, rec in existing_spends_map.items()
                if sku not in zero_rev_skus
            )
        )
        if zero_rev_skus and has_neighbor_revenue:
            overlap_notes.append(
                f"Alerta de receita zerada com gasto: os SKUs {', '.join(zero_rev_skus)} possuem "
                "investimento > 0 e receita = R$ 0,00 em uma data onde outros SKUs têm receita registrada. "
                "Verifique se o relatório está completo antes de confirmar."
            )
        elif final_spent > 0 and final_gmv == 0 and final_orders == 0:
            overlap_notes.append(
                f"Atenção: o arquivo informa investimento de R$ {final_spent:.2f} com receita e pedidos zerados. "
                "Confirme se a planilha exportada já contém as conversões do dia antes de gravar."
            )

        date_valid = bool(start_date is not None and date_error is None and not is_multi_day)
        importable_count = sum(item["action"] != "ignore_paused_without_activity" for item in matched_items)
        ignored_count = len(matched_items) - importable_count
        no_changes = bool(
            date_valid and ignored_count > 0 and importable_count == 0
            and not unmapped_items and not has_manual_collision and not has_divergent_collision
        )
        can_import = bool(
            date_valid
            and not has_manual_collision
            and not has_divergent_collision
            and importable_count > 0
        )

        summary_dict: Dict[str, Any] = {
            "filename": filename or "upload",
            "format": fmt,
            "report_type": report_type,
            "period_start": start_date.isoformat() if start_date else None,
            "period_end": end_date.isoformat() if end_date else None,
            "is_multi_day": is_multi_day,
            "date_valid": date_valid,
            "date_error": date_error,
            "can_import": can_import,
            "total_file_rows": len(raw_rows),
            "valid_data_rows": len(raw_item_records) + len(aggregate_rows),
            "matched_rows_count": len(matched_items),
            "ignored_rows_count": ignored_count,
            "ignored_skus": sorted(set(ignored_skus)),
            "importable_rows_count": importable_count,
            "no_changes": no_changes,
            "unmapped_rows_count": len(unmapped_items),
            "aggregate_rows_count": len(aggregate_rows),
            "total_spent": final_spent,
            "total_gmv": final_gmv,
            "total_impressions": final_impr,
            "total_clicks": final_clicks,
            "total_orders": final_orders,
            "overlap_risk_detected": overlap_risk_detected,
            "overlap_notes": overlap_notes,
            "has_manual_collision": has_manual_collision,
            "manual_collision_skus": sorted(set(manual_collision_skus)),
            "has_divergent_collision": has_divergent_collision,
            "divergent_collision_skus": sorted(set(divergent_collision_skus)),
            "has_updates": has_updates,
            "updated_rows_count": len(updated_skus),
            "identical_rows_count": len(identical_skus),
            "has_ambiguous_collision": has_ambiguous_collision,
            "ambiguous_collision_skus": sorted(set(ambiguous_collision_skus)),
            "has_regressive_collision": has_regressive_collision,
            "regressive_collision_skus": sorted(set(regressive_collision_skus)),
            "before_after_preview": before_after_preview,
            "zero_revenue_with_spend_skus": zero_rev_skus,
        }
        if date_source is not None:
            summary_dict["date_source"] = date_source

        return {
            "summary": summary_dict,
            "matches": matched_items,
            "unmapped_products": unmapped_items,
            "aggregate_rows": aggregate_items_output,
            "target_date": start_date,
            "date_error": date_error,
            "has_manual_collision": has_manual_collision,
            "manual_collision_skus": sorted(set(manual_collision_skus)),
            "has_divergent_collision": has_divergent_collision,
            "divergent_collision_skus": sorted(set(divergent_collision_skus)),
            "has_ambiguous_collision": has_ambiguous_collision,
            "ambiguous_collision_skus": sorted(set(ambiguous_collision_skus)),
            "has_regressive_collision": has_regressive_collision,
            "regressive_collision_skus": sorted(set(regressive_collision_skus)),
            "has_updates": has_updates,
            "updated_skus": sorted(set(updated_skus)),
            "inserted_skus": sorted(set(inserted_skus)),
            "identical_skus": sorted(set(identical_skus)),
            "before_after_preview": before_after_preview,
            "raw_item_records": raw_item_records,
            "report_type": report_type,
            "ext_to_sku": ext_to_sku,
            "sku_to_group": sku_to_group,
            "ext_to_group_legacy": ext_to_group_legacy,
            "aggregate_rows_data": aggregate_rows,
        }

    @staticmethod
    def _inspect_and_classify_tiktok_file(
        session: Session,
        company_id: int,
        content: bytes,
        filename: str = "",
        spend_date: Optional[date] = None,
    ) -> Dict[str, Any]:
        """Análise técnica e conciliação de relatórios TikTok Ads sem escrita."""
        raw_rows = AdsUploadService._extract_raw_rows(content, filename)
        if not raw_rows:
            raise HTTPException(status_code=400, detail="Arquivo vazio ou sem dados legíveis.")

        period_str, header_row, data_rows = AdsUploadService._parse_tiktok_table(raw_rows)
        fn_start, fn_end, fn_multi, fn_error = AdsUploadService._extract_tiktok_date_from_filename(filename)

        date_source = "missing"
        if fn_multi and fn_start and fn_end:
            start_date, end_date, is_multi_day, date_error = fn_start, fn_end, True, fn_error
            date_source = "filename"
        elif spend_date is not None:
            start_date, end_date, is_multi_day, date_error = spend_date, spend_date, False, None
            date_source = "manual"
        elif fn_start is not None:
            start_date, end_date, is_multi_day, date_error = fn_start, fn_end, False, None
            date_source = "filename"
        elif period_str:
            p_start, p_end, p_multi, p_error = AdsUploadService._extract_tiktok_date_from_filename(period_str)
            start_date, end_date, is_multi_day = p_start, p_end, p_multi
            date_error = p_error
            date_source = "metadata" if p_start else "missing"
            if not p_start and not date_error:
                date_error = "Data não identificada no arquivo nem no nome da planilha. Informe a data manualmente."
        else:
            start_date = None
            end_date = None
            is_multi_day = False
            date_error = "Data não identificada no nome do arquivo. Selecione a data dos dados manualmente."

        tiktok_to_sku, sku_to_group, tiktok_to_group_legacy = AdsUploadService._resolve_catalog_mappings(
            session=session,
            company_id=company_id,
            channel="TIKTOK",
            profile_field="tiktok_product_id",
            group_field="tiktok_product_id",
            auto_prefix="TT",
        )

        id_col = next(
            (
                c for c in header_row
                if AdsUploadService._normalize_label(c) in {"id do produto", "id de produto", "product id", "id do item"}
                or "id do produto" in AdsUploadService._normalize_label(c)
            ),
            "ID do produto",
        )
        name_col = next(
            (
                c for c in header_row
                if AdsUploadService._normalize_label(c) in {"nome do produto", "product name", "nome do item"}
                or "nome do produto" in AdsUploadService._normalize_label(c)
            ),
            "Nome do produto",
        )
        status_col = next(
            (c for c in header_row if AdsUploadService._normalize_label(c) in {"status", "situacao"}),
            None,
        )

        aggregate_rows: List[Dict[str, Any]] = []
        raw_item_records: List[Dict[str, Any]] = []
        records_by_ext_id: Dict[str, Dict[str, Any]] = {}

        for row in data_rows:
            if not row or not any(row):
                continue

            row_dict = dict(zip(header_row, row))
            tiktok_id = str(row_dict.get(id_col) or "").strip()
            ad_name = str(row_dict.get(name_col) or "").strip()
            status_val = str(row_dict.get(status_col) or "").strip() if status_col else ""

            metrics = AdsUploadService._parse_row_metrics(row_dict, provider="TIKTOK")
            is_aggregate_row = (
                not tiktok_id
                or tiktok_id == "-"
                or ad_name.lower() in {"total", "resumo", "summary"}
            )

            if is_aggregate_row:
                aggregate_rows.append({
                    "name": ad_name or "Resumo TikTok Ads",
                    "shopee_product_id": tiktok_id or "-",
                    "spent": metrics["spent"],
                    "gmv": metrics["revenue"],
                    "impressions": metrics["impressions"],
                    "clicks": metrics["clicks"],
                    "orders": metrics["orders"],
                    "status": status_val,
                    "row_dict": row_dict,
                })
                continue

            if (
                metrics["spent"] == 0
                and metrics["revenue"] == 0
                and metrics["orders"] == 0
                and metrics["items_sold"] == 0
                and metrics["impressions"] == 0
                and metrics["clicks"] == 0
                and metrics["add_to_cart"] == 0
            ):
                continue

            existing_rec = records_by_ext_id.get(tiktok_id)
            if existing_rec is not None:
                ex_m = existing_rec["metrics"]
                for key in ("spent", "revenue"):
                    ex_m[key] = round(ex_m[key] + metrics[key], 2)
                for key in ("impressions", "clicks", "items_sold", "orders", "add_to_cart"):
                    ex_m[key] += metrics[key]
            else:
                rec = {
                    "external_id": tiktok_id,
                    "tiktok_id": tiktok_id,
                    "name": ad_name or f"TikTok ID {tiktok_id}",
                    "status": status_val,
                    "metrics": metrics,
                    "row_dict": row_dict,
                }
                records_by_ext_id[tiktok_id] = rec
                raw_item_records.append(rec)

        return AdsUploadService._classify_and_build_inspection(
            session=session,
            company_id=company_id,
            channel="TIKTOK",
            id_key="tiktok_product_id",
            group_field="tiktok_product_id",
            auto_prefix="TT",
            unmapped_reason="TikTok ID não mapeado no ProductProfile ou catálogo de SKU",
            content=content,
            filename=filename,
            raw_rows=raw_rows,
            raw_item_records=raw_item_records,
            aggregate_rows=aggregate_rows,
            start_date=start_date,
            end_date=end_date,
            is_multi_day=is_multi_day,
            date_error=date_error,
            report_type="TIKTOK_PRODUCT",
            ext_to_sku=tiktok_to_sku,
            sku_to_group=sku_to_group,
            ext_to_group_legacy=tiktok_to_group_legacy,
            date_source=date_source,
            has_revenue_column=AdsUploadService._detect_revenue_column(header_row, provider="TIKTOK"),
        )

    @staticmethod
    def _confirm_inspection_upload(
        *,
        session: Session,
        company_id: int,
        inspection: Dict[str, Any],
        channel: str,
        id_key: str,
        group_field: str,
        auto_prefix: str,
        commit: bool = True,
    ) -> Dict[str, Any]:
        """Executa a gravação segura e atômica no banco a partir de uma inspeção classificada."""
        target_date: Optional[date] = inspection.get("target_date")
        date_error: Optional[str] = inspection.get("date_error")
        is_multi_day: bool = inspection["summary"].get("is_multi_day", False)

        if not target_date or date_error or is_multi_day:
            reason = date_error or "Data do relatório ausente ou inválida."
            raise ValueError(f"Gravação bloqueada: {reason}")

        if not inspection["matches"]:
            raise ValueError(
                "Gravação bloqueada: nenhum SKU do relatório está mapeado no catálogo. "
                "Nenhum registro ou grupo foi alterado."
            )

        if inspection.get("has_manual_collision"):
            col_skus = ", ".join(inspection.get("manual_collision_skus", []))
            raise ValueError(
                f"Gravação bloqueada: Colisão detectada com registros manuais pré-existentes para os SKUs: {col_skus}. "
                "Nenhum registro ou grupo foi alterado para preservar a integridade dos lançamentos manuais."
            )

        if inspection.get("has_divergent_collision"):
            div_skus = ", ".join(sorted(set(inspection.get("divergent_collision_skus", []))))
            detail = ""
            if inspection.get("has_regressive_collision"):
                detail = " (Sobrescrita regressiva / perda de telemetria)"
            elif inspection.get("has_ambiguous_collision"):
                detail = " (Origem ambígua / vínculo não comprovável)"
            raise ValueError(
                f"Gravação bloqueada: Colisão de telemetria concorrente detectada para os SKUs: {div_skus}{detail}. "
                "Nenhum registro ou grupo foi alterado para impedir sobrescrita destrutiva entre relatórios concorrentes (last-write-wins)."
            )

        applicable_matches = [
            item for item in inspection["matches"]
            if item["action"] != "ignore_paused_without_activity"
        ]
        if not applicable_matches:
            if not inspection["summary"]["no_changes"]:
                raise ValueError("Nenhuma linha nova pode ser importada. Revise os IDs sem vínculo no catálogo.")
            return {
                "success": True,
                "period": target_date.isoformat(),
                "report_type": inspection["report_type"],
                "replace_policy": "upsert",
                "inserted_count": 0,
                "updated_count": 0,
                "skipped_count": inspection["summary"]["ignored_rows_count"],
                "total_spent": 0.0,
                "total_gmv": 0.0,
                "no_changes": True,
                "unmapped_products": [],
                "overlap_notes": inspection["summary"]["overlap_notes"],
                "updated_skus": [],
                "inserted_skus": [],
            }

        report_type: str = inspection["report_type"]
        is_campaign = (report_type == "GMV_MAX")
        applicable_ids = {item[id_key] for item in applicable_matches}
        raw_items = [item for item in inspection["raw_item_records"] if item["external_id"] in applicable_ids]
        ext_to_sku = inspection["ext_to_sku"]
        sku_to_group = inspection["sku_to_group"]

        from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem

        effective_replace_policy = "upsert"

        try:
            campaign_group_id: Optional[int] = None
            campaign_group_items_cache: Set[str] = set()

            if is_campaign:
                campaign_name = "GMV Max da Loja"
                for agg in inspection["aggregate_rows_data"]:
                    candidate = agg.get("name")
                    if candidate:
                        campaign_name = candidate
                        break

                campaign_code = f"CAMP-{campaign_name[:30].strip()}"
                existing_group = session.query(AdsProductGroup).filter(
                    AdsProductGroup.company_id == company_id,
                    AdsProductGroup.code == campaign_code,
                    AdsProductGroup.channel == channel,
                ).first()

                if existing_group:
                    campaign_group_id = existing_group.id
                    existing_items = session.query(AdsProductGroupItem).filter(
                        AdsProductGroupItem.group_id == campaign_group_id
                    ).all()
                    campaign_group_items_cache = {item.product_sku.strip() for item in existing_items}
                else:
                    new_campaign_group = AdsProductGroup(
                        company_id=company_id,
                        code=campaign_code,
                        name=campaign_name,
                        channel=channel,
                        marketplace=channel,
                        status="active",
                    )
                    session.add(new_campaign_group)
                    session.flush()
                    campaign_group_id = new_campaign_group.id

            new_groups_to_create: Dict[str, AdsProductGroup] = {}
            new_group_items_to_create: List[AdsProductGroupItem] = []

            if not is_campaign:
                for it in raw_items:
                    ext_id = it["external_id"]
                    if ext_id in ext_to_sku:
                        p_sku = ext_to_sku[ext_id]
                        if p_sku not in sku_to_group and p_sku not in new_groups_to_create:
                            existing_grp = session.query(AdsProductGroup).filter(
                                AdsProductGroup.company_id == company_id,
                                AdsProductGroup.code == f"{auto_prefix}-{ext_id}",
                                AdsProductGroup.channel == channel,
                            ).first()
                            if existing_grp:
                                sku_to_group[p_sku] = existing_grp.id
                            else:
                                group_name = it["name"]
                                if len(group_name) > 100:
                                    group_name = group_name[:97] + "..."
                                group_kwargs: Dict[str, Any] = {
                                    "company_id": company_id,
                                    "code": f"{auto_prefix}-{ext_id}",
                                    "name": group_name,
                                    "channel": channel,
                                    "marketplace": channel,
                                    "status": "active",
                                    group_field: ext_id,
                                }
                                new_grp = AdsProductGroup(**group_kwargs)
                                session.add(new_grp)
                                new_groups_to_create[p_sku] = new_grp

                if new_groups_to_create:
                    session.flush()
                    for p_sku, grp in new_groups_to_create.items():
                        sku_to_group[p_sku] = grp.id
                        session.add(
                            AdsProductGroupItem(
                                company_id=company_id,
                                group_id=grp.id,
                                product_sku=p_sku,
                                is_primary=True,
                                allocation_weight=1.0,
                            )
                        )
                    session.flush()
            else:
                for it in raw_items:
                    ext_id = it["external_id"]
                    if ext_id in ext_to_sku:
                        p_sku = ext_to_sku[ext_id]
                        if p_sku not in campaign_group_items_cache:
                            new_group_items_to_create.append(
                                AdsProductGroupItem(
                                    company_id=company_id,
                                    group_id=campaign_group_id,
                                    product_sku=p_sku,
                                    is_primary=False,
                                    allocation_weight=1.0,
                                )
                            )
                            campaign_group_items_cache.add(p_sku)
                if new_group_items_to_create:
                    session.add_all(new_group_items_to_create)
                    session.flush()

            ad_spends_by_sku: Dict[str, AdSpendCreate] = {}
            action_by_sku: Dict[str, str] = {}

            for match in applicable_matches:
                p_sku = match["product_sku"]
                g_id = campaign_group_id if is_campaign else (sku_to_group.get(p_sku) or match.get("group_id"))
                match["group_id"] = g_id
                row_category = "CAMPANHA" if is_campaign else "DIARIO"
                action = match.get("action", "insert")
                action_by_sku.setdefault(p_sku, action)

                existing_entry = ad_spends_by_sku.get(p_sku)
                if existing_entry is None:
                    ad_spends_by_sku[p_sku] = AdSpendCreate(
                        ads_group_id=g_id,
                        product_sku=p_sku,
                        channel=channel,
                        spend_date=target_date,
                        budget=None,
                        spent=match["spent"],
                        revenue=match["gmv"],
                        orders_with_ads=match["orders"],
                        items_sold=match["items_sold"],
                        impressions=match["impressions"],
                        clicks=match["clicks"],
                        add_to_cart=match["add_to_cart"],
                        marketplace=channel,
                        ads_category=row_category,
                    )
                else:
                    existing_entry.ads_group_id = existing_entry.ads_group_id or g_id
                    existing_entry.spent = round((existing_entry.spent or 0.0) + float(match["spent"] or 0.0), 2)
                    existing_entry.revenue = round((existing_entry.revenue or 0.0) + float(match["gmv"] or 0.0), 2)
                    existing_entry.orders_with_ads = (existing_entry.orders_with_ads or 0) + int(match["orders"] or 0)
                    existing_entry.items_sold = (existing_entry.items_sold or 0) + int(match["items_sold"] or 0)
                    existing_entry.impressions = (existing_entry.impressions or 0) + int(match["impressions"] or 0)
                    existing_entry.clicks = (existing_entry.clicks or 0) + int(match["clicks"] or 0)
                    existing_entry.add_to_cart = (existing_entry.add_to_cart or 0) + int(match["add_to_cart"] or 0)

            # Contagens por SKU: uma linha idêntica não é "gravada" nem "atualizada",
            # e anúncios pausados sem atividade continuam contando como pulados.
            inserted_count = sum(1 for action in action_by_sku.values() if action not in {"update", "identical"})
            updated_count = sum(1 for action in action_by_sku.values() if action == "update")
            skipped_count = (
                inspection["summary"]["ignored_rows_count"]
                + sum(1 for action in action_by_sku.values() if action == "identical")
            )

            ad_spends = list(ad_spends_by_sku.values())

            if ad_spends:
                if commit:
                    AdsService.upsert_batch(session, company_id, ad_spends)
                else:
                    AdsService.upsert_batch(session, company_id, ad_spends, commit=False)

            return {
                "success": True,
                "period": target_date.isoformat(),
                "report_type": report_type,
                "inserted_count": inserted_count,
                "updated_count": updated_count,
                "skipped_count": skipped_count,
                "deleted_count": 0,
                "replace_policy": effective_replace_policy,
                "total_spent": inspection["summary"]["total_spent"],
                "total_gmv": inspection["summary"]["total_gmv"],
                "unmapped_products": inspection["unmapped_products"],
                "overlap_notes": inspection["summary"]["overlap_notes"],
                "updated_skus": sorted(set(inspection.get("updated_skus", []))),
                "inserted_skus": sorted(set(inspection.get("inserted_skus", []))),
            }
        except Exception:
            if commit:
                session.rollback()
            raise

    @staticmethod
    def _inspect_and_classify_file(
        session: Session,
        company_id: int,
        content: bytes,
        filename: str = "",
        include_zero_rows: bool = False,
    ) -> Dict[str, Any]:
        """
        Análise técnica e conciliação de sobreposição dos dados sem alteração em banco.
        Núcleo compartilhado entre prévia (dry-run) e confirmação.
        """
        raw_rows = AdsUploadService._extract_raw_rows(content, filename)
        if not raw_rows:
            raise HTTPException(status_code=400, detail="Arquivo vazio ou sem dados legíveis.")

        start_date, end_date, is_multi_day, period_str, date_error, header_row, data_rows, report_type = (
            AdsUploadService._parse_metadata_and_header(raw_rows)
        )

        shopee_to_sku, sku_to_group, shopee_to_group_legacy = AdsUploadService._resolve_catalog_mappings(
            session=session,
            company_id=company_id,
            channel="SHOPEE",
            profile_field="shopee_product_id",
            group_field="shopee_product_id",
            auto_prefix="SHP",
        )

        # Processamento e classificação das linhas
        aggregate_rows: List[Dict[str, Any]] = []
        raw_item_records: List[Dict[str, Any]] = []

        for row in data_rows:
            if not row or not any(row):
                continue

            row_dict = dict(zip(header_row, row))
            shopee_id = str(row_dict.get("ID do produto") or "").strip()
            ad_name = str(row_dict.get("Nome do Anúncio") or row_dict.get("Nome do Produto") or "").strip()
            status_val = str(row_dict.get("Status") or "").strip()

            metrics = AdsUploadService._parse_row_metrics(row_dict)

            # Classifica se é linha totalizadora de campanha
            is_aggregate_row = (
                not shopee_id
                or shopee_id == "-"
                or "gmv max da loja" in ad_name.lower()
            )

            if is_aggregate_row:
                aggregate_rows.append({
                    "name": ad_name or "Campanha Agregada",
                    "shopee_product_id": shopee_id or "-",
                    "spent": metrics["spent"],
                    "gmv": metrics["revenue"],
                    "impressions": metrics["impressions"],
                    "clicks": metrics["clicks"],
                    "orders": metrics["orders"],
                    "status": status_val,
                    "row_dict": row_dict,
                })
            else:
                # Linha de item individual
                # Ignora linhas totalmente zeradas
                if not include_zero_rows and (
                    metrics["spent"] == 0
                    and metrics["revenue"] == 0
                    and metrics["orders"] == 0
                    and metrics["items_sold"] == 0
                    and metrics["impressions"] == 0
                    and metrics["clicks"] == 0
                    and metrics["add_to_cart"] == 0
                ):
                    continue

                raw_item_records.append({
                    "external_id": shopee_id,
                    "shopee_id": shopee_id,
                    "name": ad_name or f"Shopee ID {shopee_id}",
                    "status": status_val,
                    "metrics": metrics,
                    "row_dict": row_dict,
                })

        return AdsUploadService._classify_and_build_inspection(
            session=session,
            company_id=company_id,
            channel="SHOPEE",
            id_key="shopee_product_id",
            group_field="shopee_product_id",
            auto_prefix="SHP",
            unmapped_reason="Shopee ID não mapeado no ProductProfile ou catálogo de SKU",
            content=content,
            filename=filename,
            raw_rows=raw_rows,
            raw_item_records=raw_item_records,
            aggregate_rows=aggregate_rows,
            start_date=start_date,
            end_date=end_date,
            is_multi_day=is_multi_day,
            date_error=date_error,
            report_type=report_type,
            ext_to_sku=shopee_to_sku,
            sku_to_group=sku_to_group,
            ext_to_group_legacy=shopee_to_group_legacy,
            has_revenue_column=AdsUploadService._detect_revenue_column(header_row, provider="SHOPEE"),
        )

    @staticmethod
    def preview_shopee_file(
        session: Session,
        company_id: int,
        content: bytes,
        filename: str = ""
    ) -> Dict[str, Any]:
        """Gera prévia completa dos dados sem escrita em banco de dados."""
        inspection = AdsUploadService._inspect_and_classify_file(
            session=session,
            company_id=company_id,
            content=content,
            filename=filename
        )

        return {
            "success": True,
            "summary": inspection["summary"],
            "matches": inspection["matches"],
            "unmapped_products": inspection["unmapped_products"],
            "aggregate_rows": inspection["aggregate_rows"],
            "updated_skus": sorted(set(inspection.get("updated_skus", []))),
            "replace_policy_options": ["upsert"],
        }

    @staticmethod
    def process_shopee_file(
        session: Session,
        company_id: int,
        content: bytes,
        filename: str = "",
        replace_policy: str = "upsert"
    ) -> Dict[str, Any]:
        """
        Executa a ingestão segura e atômica dos registros no banco via upsert por chave composta.
        NOTA DE SEGURANÇA: Exclusões indiscriminadas por período estão desabilitadas para impedir
        a destruição de registros manuais, planejamentos e dados concorrentes de outros relatórios.
        """
        inspection = AdsUploadService._inspect_and_classify_file(
            session=session,
            company_id=company_id,
            content=content,
            filename=filename
        )
        return AdsUploadService._confirm_inspection_upload(
            session=session,
            company_id=company_id,
            inspection=inspection,
            channel="SHOPEE",
            id_key="shopee_product_id",
            group_field="shopee_product_id",
            auto_prefix="SHP",
        )

    @staticmethod
    async def process_shopee_csv(
        session: Session, company_id: int, file: UploadFile, replace_policy: str = "upsert"
    ) -> Dict[str, Any]:
        """
        Método assíncrono mantido para compatibilidade 100% com contratos existentes.
        Suporta agora arquivos .csv e .xlsx com prevenção de sobreposição.
        """
        content = await file.read()
        return AdsUploadService.process_shopee_file(
            session=session,
            company_id=company_id,
            content=content,
            filename=file.filename or "upload.csv",
            replace_policy=replace_policy,
        )

    TOKEN_SUMMARY_FIELDS = (
        "report_type", "period_start", "period_end", "is_multi_day", "date_valid",
        "can_import", "total_file_rows", "valid_data_rows", "matched_rows_count",
        "ignored_rows_count", "importable_rows_count", "no_changes", "unmapped_rows_count",
        "aggregate_rows_count", "total_spent", "total_gmv", "total_orders", "has_updates",
        "updated_rows_count", "identical_rows_count", "has_manual_collision",
        "has_divergent_collision",
    )

    @staticmethod
    def _import_preview_token(
        inspection: Dict[str, Any], company_id: int, channel: str
    ) -> str:
        """Token determinístico da prévia.

        Muda quando o arquivo, a data escolhida ou o estado já gravado para os SKUs
        mudam, permitindo recusar uma confirmação feita sobre uma prévia obsoleta.
        """
        summary = inspection.get("summary") or {}
        payload = {
            "company_id": company_id,
            "channel": channel,
            "day": str(inspection.get("target_date") or ""),
            "summary": {
                field: summary.get(field) for field in AdsUploadService.TOKEN_SUMMARY_FIELDS
            },
            "matches": sorted(
                inspection.get("matches") or [],
                key=lambda item: json.dumps(item, sort_keys=True, default=str),
            ),
            "unmapped": sorted(
                inspection.get("unmapped_products") or [],
                key=lambda item: json.dumps(item, sort_keys=True, default=str),
            ),
        }
        canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
        return hashlib.sha256(canonical.encode()).hexdigest()

    @staticmethod
    def _lock_company_imports(session: Session, company_id: int) -> None:
        """Serializa confirmações da empresa, como no fluxo Shopee (ads_import_service)."""
        conn = session.connection()
        if conn.dialect.name == "postgresql":
            key = int.from_bytes(
                hashlib.sha256(f"ads-import:{company_id}".encode()).digest()[:8],
                "big",
                signed=True,
            )
            conn.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": key})
        elif conn.dialect.name == "sqlite" and not conn.connection.driver_connection.in_transaction:
            conn.exec_driver_sql("BEGIN IMMEDIATE")

    @staticmethod
    def _verify_import_token(
        inspection: Dict[str, Any], company_id: int, channel: str, expected_token: str
    ) -> None:
        """Recusa (409) a confirmação quando a prévia não corresponde mais ao estado atual."""
        if not expected_token:
            return
        current = AdsUploadService._import_preview_token(inspection, company_id, channel)
        if current != expected_token:
            raise HTTPException(
                409, "Os dados ou a escolha mudaram. Gere uma nova prévia antes de confirmar."
            )

    @staticmethod
    def preview_tiktok_file(
        session: Session,
        company_id: int,
        content: bytes,
        filename: str = "",
        spend_date: Optional[date] = None,
    ) -> Dict[str, Any]:
        """Gera prévia completa do relatório TikTok Ads sem escrita em banco de dados."""
        inspection = AdsUploadService._inspect_and_classify_tiktok_file(
            session=session,
            company_id=company_id,
            content=content,
            filename=filename,
            spend_date=spend_date,
        )

        return {
            "success": True,
            "summary": inspection["summary"],
            "matches": inspection["matches"],
            "unmapped_products": inspection["unmapped_products"],
            "aggregate_rows": inspection["aggregate_rows"],
            "updated_skus": sorted(set(inspection.get("updated_skus", []))),
            "replace_policy_options": ["upsert"],
            "preview_token": AdsUploadService._import_preview_token(
                inspection, company_id, "TIKTOK"
            ),
        }

    @staticmethod
    def process_tiktok_file(
        session: Session,
        company_id: int,
        content: bytes,
        filename: str = "",
        spend_date: Optional[date] = None,
        replace_policy: str = "upsert",
        commit: bool = True,
        expected_token: str = "",
    ) -> Dict[str, Any]:
        """Executa a ingestão segura e atômica dos registros TikTok Ads no banco via upsert."""
        AdsUploadService._lock_company_imports(session, company_id)
        session.expire_all()
        inspection = AdsUploadService._inspect_and_classify_tiktok_file(
            session=session,
            company_id=company_id,
            content=content,
            filename=filename,
            spend_date=spend_date,
        )
        AdsUploadService._verify_import_token(inspection, company_id, "TIKTOK", expected_token)
        return AdsUploadService._confirm_inspection_upload(
            session=session,
            company_id=company_id,
            inspection=inspection,
            channel="TIKTOK",
            id_key="tiktok_product_id",
            group_field="tiktok_product_id",
            auto_prefix="TT",
            commit=commit,
        )

    @staticmethod
    async def process_tiktok_csv(
        session: Session,
        company_id: int,
        file: UploadFile,
        spend_date: Optional[date] = None,
        replace_policy: str = "upsert",
    ) -> Dict[str, Any]:
        """Versão assíncrona de ingestão para arquivos .csv e .xlsx do TikTok Ads."""
        content = await file.read()
        return AdsUploadService.process_tiktok_file(
            session=session,
            company_id=company_id,
            content=content,
            filename=file.filename or "tiktok_upload.xlsx",
            spend_date=spend_date,
            replace_policy=replace_policy,
        )

    @staticmethod
    def _inspect_and_classify_ml_file(
        session: Session,
        company_id: int,
        content: bytes,
        filename: str = "",
        spend_date: Optional[date] = None,
    ) -> Dict[str, Any]:
        """Análise técnica e conciliação de relatórios Mercado Livre Ads (Product Ads) sem escrita."""
        raw_sheets = AdsUploadService._extract_raw_sheets(content, filename)
        raw_rows = [row for sheet in raw_sheets for row in sheet]
        if not raw_rows:
            raise HTTPException(status_code=400, detail="Arquivo vazio ou sem dados legíveis.")

        try:
            period_str, header_row, data_rows = AdsUploadService._parse_ml_table(raw_sheets)
        except HTTPException:
            # Fallback para CSV com delimitador alternativo (ex.: ';' ou '\t' quando o glossário contém muitas vírgulas)
            is_xlsx = filename.lower().endswith(".xlsx") or content.startswith(b"PK\x03\x04")
            if is_xlsx:
                raise
            text = AdsUploadService._decode_csv(content)
            parsed_alt = None
            for delim in (";", "\t", "|", ","):
                alt_rows = [
                    [c.strip() if isinstance(c, str) else c for c in r]
                    for r in csv.reader(io.StringIO(text), delimiter=delim)
                    if r and any(str(c or "").strip() for c in r)
                ]
                try:
                    parsed_alt = AdsUploadService._parse_ml_table(alt_rows)
                    raw_rows = alt_rows
                    break
                except HTTPException:
                    continue
            if parsed_alt is None:
                raise
            period_str, header_row, data_rows = parsed_alt

        def find_col(exact_names: Set[str], prefix_tokens: Tuple[str, ...] = ()) -> Optional[str]:
            for col in header_row:
                norm = re.sub(r"\s+", " ", AdsUploadService._normalize_label(col)).strip()
                if norm in exact_names or any(norm.startswith(tok) for tok in prefix_tokens):
                    return col
            return None

        id_col = find_col(
            {"codigo do anuncio", "id do anuncio", "codigo anuncio", "ad code", "ad id", "item id", "listing id", "codigo da publicacao", "id da publicacao"},
            ("codigo do anuncio", "id do anuncio"),
        ) or "Código do anúncio"
        name_col = find_col(
            {"titulo do anuncio patrocinado", "titulo do anuncio", "nome do anuncio", "anuncio patrocinado", "titulo da publicacao", "ad title", "listing title"},
            ("titulo do anuncio", "nome do anuncio"),
        ) or "Título do anúncio patrocinado"
        campaign_col = find_col({"campanha", "campaign"})
        status_col = find_col({"status", "situacao"})
        from_col = find_col({"desde", "from"})
        to_col = find_col({"ate", "to"})

        row_dates: List[date] = []
        row_has_multi_day_span = False
        for row in data_rows:
            if not row or not any(row):
                continue
            row_dict = dict(zip(header_row, row))
            ml_code_raw = str(row_dict.get(id_col) or "").strip()
            if not ml_code_raw or ml_code_raw == "-":
                continue
            d_from_list = AdsUploadService._extract_ml_dates(row_dict.get(from_col)) if from_col else []
            d_to_list = AdsUploadService._extract_ml_dates(row_dict.get(to_col)) if to_col else []
            if d_from_list:
                row_dates.append(d_from_list[0])
            if d_to_list:
                row_dates.append(d_to_list[0])
            if d_from_list and d_to_list and d_from_list[0] != d_to_list[0]:
                row_has_multi_day_span = True

        period_dates = AdsUploadService._extract_ml_dates(period_str) if period_str else []
        all_detected_dates = sorted(set(period_dates + row_dates))

        start_date: Optional[date] = None
        end_date: Optional[date] = None
        is_multi_day = False
        date_error: Optional[str] = None
        date_source = "missing"

        if row_has_multi_day_span or len(all_detected_dates) > 1:
            start_date = all_detected_dates[0] if all_detected_dates else None
            end_date = all_detected_dates[-1] if all_detected_dates else None
            is_multi_day = True
            date_source = "metadata" if period_dates else "row_dates"
            range_txt = (
                f"{start_date.strftime('%d/%m/%Y')} a {end_date.strftime('%d/%m/%Y')}"
                if start_date and end_date
                else (period_str or "múltiplos dias")
            )
            date_error = (
                f"Período agregado de múltiplos dias ({range_txt}) detectado. "
                "Exporte relatórios do Mercado Livre com granularidade de um único dia."
            )
        elif spend_date is not None:
            start_date = spend_date
            end_date = spend_date
            date_source = "manual"
        elif len(all_detected_dates) == 1:
            start_date = all_detected_dates[0]
            end_date = all_detected_dates[0]
            date_source = "metadata" if period_dates else "row_dates"
        else:
            date_error = "Período/data não identificado na planilha do Mercado Livre. Informe a data manualmente."

        ml_to_sku, sku_to_group, ml_to_group_legacy = AdsUploadService._resolve_catalog_mappings(
            session=session,
            company_id=company_id,
            channel="ML",
            profile_field="ml_product_id",
            group_field="ml_product_id",
            auto_prefix="MLB",
        )

        aggregate_rows: List[Dict[str, Any]] = []
        raw_item_records: List[Dict[str, Any]] = []
        records_by_ext_id: Dict[str, Dict[str, Any]] = {}

        for row in data_rows:
            if not row or not any(row):
                continue

            row_dict = dict(zip(header_row, row))
            ml_id = AdsUploadService._normalize_ml_product_id(str(row_dict.get(id_col) or ""))
            ad_name = str(row_dict.get(name_col) or "").strip()
            campaign_name = str(row_dict.get(campaign_col) or "").strip() if campaign_col else ""
            status_val = str(row_dict.get(status_col) or "").strip() if status_col else ""

            metrics = AdsUploadService._parse_row_metrics(row_dict, provider="ML")
            is_aggregate_row = (
                not ml_id
                or ml_id == "-"
                or ad_name.lower() in {"total", "resumo", "summary"}
            )

            if is_aggregate_row:
                has_activity = any(
                    metrics[k] > 0
                    for k in ("spent", "revenue", "impressions", "clicks", "orders")
                )
                if has_activity or ad_name.lower() in {"total", "resumo", "summary"}:
                    aggregate_rows.append({
                        "name": ad_name or "Resumo Mercado Livre Ads",
                        "shopee_product_id": ml_id or "-",
                        "spent": metrics["spent"],
                        "gmv": metrics["revenue"],
                        "impressions": metrics["impressions"],
                        "clicks": metrics["clicks"],
                        "orders": metrics["orders"],
                        "status": status_val,
                        "row_dict": row_dict,
                    })
                continue

            if (
                metrics["spent"] == 0
                and metrics["revenue"] == 0
                and metrics["orders"] == 0
                and metrics["items_sold"] == 0
                and metrics["impressions"] == 0
                and metrics["clicks"] == 0
                and metrics["add_to_cart"] == 0
            ):
                continue

            existing_rec = records_by_ext_id.get(ml_id)
            if existing_rec is not None:
                ex_m = existing_rec["metrics"]
                for key in ("spent", "revenue", "direct_revenue", "indirect_revenue"):
                    ex_m[key] = round(ex_m.get(key, 0.0) + metrics.get(key, 0.0), 2)
                for key in ("impressions", "clicks", "items_sold", "orders", "add_to_cart", "direct_orders", "indirect_orders"):
                    ex_m[key] = ex_m.get(key, 0) + metrics.get(key, 0)
                if campaign_name and campaign_name not in existing_rec["campaigns"]:
                    existing_rec["campaigns"].append(campaign_name)
                    existing_rec["campaign_name"] = ", ".join(existing_rec["campaigns"])
            else:
                campaigns = [campaign_name] if campaign_name else []
                rec = {
                    "external_id": ml_id,
                    "ml_id": ml_id,
                    "name": ad_name or f"Anúncio {ml_id}",
                    "campaign_name": campaign_name,
                    "campaigns": campaigns,
                    "status": status_val,
                    "metrics": metrics,
                    "row_dict": row_dict,
                }
                records_by_ext_id[ml_id] = rec
                raw_item_records.append(rec)

        return AdsUploadService._classify_and_build_inspection(
            session=session,
            company_id=company_id,
            channel="ML",
            id_key="ml_product_id",
            group_field="ml_product_id",
            auto_prefix="MLB",
            unmapped_reason="Código MLB não mapeado no ProductProfile ou catálogo de SKU",
            content=content,
            filename=filename,
            raw_rows=raw_rows,
            raw_item_records=raw_item_records,
            aggregate_rows=aggregate_rows,
            start_date=start_date,
            end_date=end_date,
            is_multi_day=is_multi_day,
            date_error=date_error,
            report_type="ML_PRODUCT",
            ext_to_sku=ml_to_sku,
            sku_to_group=sku_to_group,
            ext_to_group_legacy=ml_to_group_legacy,
            date_source=date_source,
            has_revenue_column=AdsUploadService._detect_revenue_column(header_row, provider="ML"),
        )

    @staticmethod
    def preview_ml_file(
        session: Session,
        company_id: int,
        content: bytes,
        filename: str = "",
        spend_date: Optional[date] = None,
    ) -> Dict[str, Any]:
        """Gera prévia completa do relatório Mercado Livre Ads sem escrita em banco de dados."""
        inspection = AdsUploadService._inspect_and_classify_ml_file(
            session=session,
            company_id=company_id,
            content=content,
            filename=filename,
            spend_date=spend_date,
        )

        return {
            "success": True,
            "summary": inspection["summary"],
            "matches": inspection["matches"],
            "unmapped_products": inspection["unmapped_products"],
            "aggregate_rows": inspection["aggregate_rows"],
            "updated_skus": sorted(set(inspection.get("updated_skus", []))),
            "replace_policy_options": ["upsert"],
            "preview_token": AdsUploadService._import_preview_token(inspection, company_id, "ML"),
        }

    @staticmethod
    def process_ml_file(
        session: Session,
        company_id: int,
        content: bytes,
        filename: str = "",
        spend_date: Optional[date] = None,
        replace_policy: str = "upsert",
        commit: bool = True,
        expected_token: str = "",
    ) -> Dict[str, Any]:
        """Executa a ingestão segura e atômica dos registros Mercado Livre Ads no banco via upsert."""
        AdsUploadService._lock_company_imports(session, company_id)
        session.expire_all()
        inspection = AdsUploadService._inspect_and_classify_ml_file(
            session=session,
            company_id=company_id,
            content=content,
            filename=filename,
            spend_date=spend_date,
        )
        AdsUploadService._verify_import_token(inspection, company_id, "ML", expected_token)
        return AdsUploadService._confirm_inspection_upload(
            session=session,
            company_id=company_id,
            inspection=inspection,
            channel="ML",
            id_key="ml_product_id",
            group_field="ml_product_id",
            auto_prefix="MLB",
            commit=commit,
        )

    @staticmethod
    async def process_ml_csv(
        session: Session,
        company_id: int,
        file: UploadFile,
        spend_date: Optional[date] = None,
        replace_policy: str = "upsert",
    ) -> Dict[str, Any]:
        """Versão assíncrona de ingestão para arquivos .csv e .xlsx do Mercado Livre Ads."""
        content = await file.read()
        return AdsUploadService.process_ml_file(
            session=session,
            company_id=company_id,
            content=content,
            filename=file.filename or "mercadolivre_upload.csv",
            spend_date=spend_date,
            replace_policy=replace_policy,
        )
