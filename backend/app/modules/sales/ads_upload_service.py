from __future__ import annotations

import csv
import datetime
import io
import re
import unicodedata
import xml.etree.ElementTree as ET
import zipfile
from datetime import date
from typing import Any, Dict, List, Optional, Set, Tuple

from fastapi import HTTPException, UploadFile
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.modules.sales.ads_service import AdsService
from app.modules.sales.schemas import (
    AdSpendCreate,
    ShopeeUploadConfirmResponse,
    ShopeeUploadPreviewAggregateItem,
    ShopeeUploadPreviewMatchItem,
    ShopeeUploadPreviewResponse,
    ShopeeUploadPreviewUnmappedItem,
    ShopeeUploadSummary,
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
    def _extract_rows_from_xlsx_bytes(content: bytes) -> List[List[str]]:
        """
        Parser puro em biblioteca padrão (zipfile + xml.etree.ElementTree) para XLSX.
        Zero dependências adicionais (dispensa openpyxl/fastexcel no runtime).
        Lida com planilhas Shopee onde as linhas vêm em células únicas ou múltiplas.
        """
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as z:
                # 1. Carrega shared strings se existir
                shared_strings: List[str] = []
                if "xl/sharedStrings.xml" in z.namelist():
                    tree_ss = ET.fromstring(z.read("xl/sharedStrings.xml"))
                    ns = {"main": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
                    si_elements = tree_ss.findall(".//main:si", ns) or tree_ss.findall(".//si")
                    for si in si_elements:
                        t_elements = si.findall(".//main:t", ns) or si.findall(".//t")
                        shared_strings.append("".join(t.text or "" for t in t_elements))

                # 2. Localiza a primeira planilha
                sheet_target = None
                for name in z.namelist():
                    if name.startswith("xl/worksheets/sheet") and name.endswith(".xml"):
                        sheet_target = name
                        break
                if not sheet_target:
                    raise ValueError("Nenhuma planilha encontrada no arquivo XLSX.")

                sheet_xml = z.read(sheet_target)
                tree_sheet = ET.fromstring(sheet_xml)
                ns = {"main": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}

                rows: List[List[str]] = []
                row_elements = tree_sheet.findall(".//main:row", ns) or tree_sheet.findall(".//row")

                for row_el in row_elements:
                    row_cells: List[str] = []
                    cell_elements = row_el.findall("./main:c", ns) or row_el.findall("./c")
                    for c in cell_elements:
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
                        v = c.find("./main:v", ns)
                        if v is None:
                            v = c.find("./v")
                        val = v.text if v is not None else ""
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

                return rows
        except Exception as e:
            raise ValueError(f"Falha ao ler arquivo XLSX Shopee: {str(e)}")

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
    def _parse_row_metrics(row_dict: Dict[str, Any]) -> Dict[str, Any]:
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
        despesas_str = select_metric([(k,v) for k,v in columns if k in ("despesas", "custo", "investimento")], "0")
        impressoes_str = select_metric([(k,v) for k,v in columns if k == "impressoes"], "0")
        cliques_str = select_metric([(k,v) for k,v in columns if k == "cliques"], "0")
        itens_vendidos_str = select_metric([(k,v) for k,v in columns if "itens vendidos" in k or "items sold" in k], "0")
        conversoes_str = select_metric([(k,v) for k,v in columns
            if ("convers" in k or "pedido" in k) and not any(x in k for x in excluded)])
        receita_str = select_metric([(k,v) for k,v in columns
            if ("receita" in k or "gmv" in k or "vendas" in k) and not any(x in k for x in excluded)], "0")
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

        return {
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
    def _inspect_and_classify_file(
        session: Session,
        company_id: int,
        content: bytes,
        filename: str = ""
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

        from app.modules.inventory.models import ProductProfile
        from app.modules.sales.models import AdSpend, AdsProductGroup, AdsProductGroupItem

        # Carrega catálogo e mapeamentos
        profiles = session.query(ProductProfile).filter(
            ProductProfile.company_id == company_id,
            ProductProfile.shopee_product_id.isnot(None),
        ).all()
        shopee_to_sku: Dict[str, str] = {
            p.shopee_product_id.strip(): p.product_sku
            for p in profiles
            if p.shopee_product_id and p.shopee_product_id.strip()
        }

        # Carrega grupos existentes para esses SKUs
        skus = list(shopee_to_sku.values())
        sku_to_group: Dict[str, int] = {}
        if skus:
            items = session.query(AdsProductGroupItem).filter(
                AdsProductGroupItem.company_id == company_id,
                AdsProductGroupItem.product_sku.in_(skus),
            ).all()
            for item in items:
                if item.product_sku not in sku_to_group or item.is_primary:
                    sku_to_group[item.product_sku] = item.group_id

        # Mapeia tambem grupos com codigo SHP-{s_id} pre-existentes
        for s_id, p_sku in shopee_to_sku.items():
            if p_sku not in sku_to_group:
                shp_grp = session.query(AdsProductGroup).filter(
                    AdsProductGroup.company_id == company_id,
                    AdsProductGroup.code == f"SHP-{s_id}",
                    AdsProductGroup.channel == "SHOPEE",
                ).first()
                if shp_grp:
                    sku_to_group[p_sku] = shp_grp.id

        # Mapeamento legado via grupo Shopee -> itens do grupo -> SKU.
        # O ProductProfile é a fonte prioritária; o catálogo legado só resolve
        # IDs que ainda não tenham um SKU associado por ele.
        groups = session.query(AdsProductGroup).filter(
            AdsProductGroup.company_id == company_id,
            AdsProductGroup.channel.in_(("SHOPEE", "GLOBAL")),
            AdsProductGroup.shopee_product_id.isnot(None),
        ).all()
        profile_shopee_ids = set(shopee_to_sku)
        unresolved_group_ids = {
            g.id
            for g in groups
            if g.id is not None
            and g.shopee_product_id
            and g.shopee_product_id.strip() not in profile_shopee_ids
        }
        legacy_items = []
        if unresolved_group_ids:
            legacy_items = session.query(AdsProductGroupItem).filter(
                AdsProductGroupItem.company_id == company_id,
                AdsProductGroupItem.group_id.in_(unresolved_group_ids),
            ).all()

        groups_by_shopee_id: Dict[str, List[Any]] = {}
        for group in groups:
            shopee_id = (group.shopee_product_id or "").strip()
            if shopee_id and shopee_id not in profile_shopee_ids:
                groups_by_shopee_id.setdefault(shopee_id, []).append(group)

        items_by_group_id: Dict[int, Set[str]] = {}
        primary_skus_by_group_id: Dict[int, Set[str]] = {}
        for item in legacy_items:
            sku = (item.product_sku or "").strip()
            if not sku:
                continue
            items_by_group_id.setdefault(item.group_id, set()).add(sku)
            if item.is_primary is True:
                primary_skus_by_group_id.setdefault(item.group_id, set()).add(sku)

        shopee_to_group_legacy: Dict[str, int] = {}
        for shopee_id, candidate_groups in groups_by_shopee_id.items():
            # One Shopee listing can represent both voltage SKUs in one catalog
            # product. Resolve its representative SKU without splitting or
            # duplicating the listing's spend/revenue across the variants.
            if len(candidate_groups) != 1:
                continue
            candidate_group = candidate_groups[0]
            candidate_skus = items_by_group_id.get(candidate_group.id, set())
            primary_skus = primary_skus_by_group_id.get(candidate_group.id, set())
            if not candidate_skus or len(primary_skus) > 1:
                continue
            # Older groups may not have a primary. A stable representative is
            # only an identity for the group total, not a voltage allocation.
            product_sku = next(iter(primary_skus)) if primary_skus else min(candidate_skus)
            shopee_to_sku[shopee_id] = product_sku
            sku_to_group[product_sku] = candidate_group.id
            shopee_to_group_legacy[shopee_id] = candidate_group.id

        # Processamento e classificação das linhas
        aggregate_rows: List[Dict[str, Any]] = []
        raw_item_records: List[Dict[str, Any]] = []
        overlap_notes: List[str] = []
        overlap_risk_detected = False

        if date_error:
            overlap_notes.append(date_error)
            overlap_risk_detected = True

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

                raw_item_records.append({
                    "shopee_id": shopee_id,
                    "name": ad_name or f"Shopee ID {shopee_id}",
                    "status": status_val,
                    "metrics": metrics,
                    "row_dict": row_dict,
                })

        # Conciliação de Sobreposição (Anti-Duplicação) e Reconciliação Centesimal:
        # Se existem itens detalhados E linha agregada (padrão GMV Max), a linha agregada
        # é o resumo da campanha. Nunca deve ser somada em duplicidade com os itens!
        aggregate_items_output: List[Dict[str, Any]] = []
        if aggregate_rows and raw_item_records:
            overlap_risk_detected = True
            for agg in aggregate_rows:
                # Verificação de precisão matemática e arredondamento entre itens e linha agregada
                cent_diff_spent = round(abs(agg['spent'] - sum(it['metrics']['spent'] for it in raw_item_records)), 2)
                rounding_msg = f" (diferença de precisão/arredondamento Shopee: R$ {cent_diff_spent:.2f})" if cent_diff_spent > 0 else ""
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
            # Planilha contém apenas o agregado (ex: CPC export com resumo de GMV Max isolado)
            for agg in aggregate_rows:
                overlap_notes.append(
                    f"Linha agregada '{agg['name']}' (ID: -) identificada no relatório sem detalhamento de SKU. "
                    "Para alocação por SKU no Pareto, importe também o arquivo detalhado de GMV Max."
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
                AdSpend.channel == "SHOPEE",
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

        # Mapeamento de SKUs e Grupos dos Itens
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

        for it in raw_item_records:
            s_id = it["shopee_id"]
            m = it["metrics"]

            total_item_spent += m["spent"]
            total_item_gmv += m["revenue"]
            total_item_impressions += m["impressions"]
            total_item_clicks += m["clicks"]
            total_item_orders += m["orders"]

            product_sku: Optional[str] = shopee_to_sku.get(s_id)
            group_id: Optional[int] = sku_to_group.get(product_sku) if product_sku else None

            if not product_sku or not group_id:
                legacy_grp = shopee_to_group_legacy.get(s_id)
                if legacy_grp:
                    group_id = group_id or legacy_grp

            if not product_sku:
                unmapped_items.append({
                    "shopee_product_id": s_id,
                    "name": it["name"],
                    "spent": m["spent"],
                    "gmv": m["revenue"],
                    "impressions": m["impressions"],
                    "clicks": m["clicks"],
                    "reason": "Shopee ID não mapeado no ProductProfile ou catálogo de SKU",
                })
                continue

            inc_spent = round(float(m["spent"] or 0.0), 2)
            inc_rev = round(float(m["revenue"] or 0.0), 2)
            inc_impr = int(m["impressions"] or 0)
            inc_clicks = int(m["clicks"] or 0)
            inc_orders = int(m["orders"] or 0)
            inc_items = int(m["items_sold"] or 0)
            inc_cart = int(m["add_to_cart"] or 0)

            inc_metrics = {
                "spent": inc_spent,
                "revenue": inc_rev,
                "impressions": inc_impr,
                "clicks": inc_clicks,
                "orders": inc_orders,
                "items_sold": inc_items,
                "add_to_cart": inc_cart,
            }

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

                # 1. Registro Manual: prioridade absoluta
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
                    # 2. Identidade Estrita (todas as métricas idênticas -> idempotente)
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
                        # 3. Categorias divergentes -> conflito entre relatórios (ex: GMV Max vs CPC)
                        if current_category != ex_category:
                            action = "collision_divergent"
                            provenance_status = "divergent_report"
                            is_divergent_collision = True
                            divergent_collision_skus.append(product_sku)
                        else:
                            # 4. Mesma categoria, mas telemetria diferente -> verificar proveniência
                            ex_group = existing_groups_map.get(existing_spend.ads_group_id) if existing_spend.ads_group_id else None
                            is_proven_origin = False

                            if report_type == "GMV_MAX":
                                if ex_group and (ex_group.code == campaign_code or ex_group.name == campaign_name):
                                    is_proven_origin = True
                            else:
                                if ex_group and (
                                    ex_group.code == f"SHP-{s_id}"
                                    or (ex_group.shopee_product_id and ex_group.shopee_product_id.strip() == s_id)
                                ):
                                    is_proven_origin = True

                            if not is_proven_origin:
                                # Origem ambígua: mesma categoria porém sem vínculo comprovável de grupo
                                action = "collision_ambiguous"
                                provenance_status = "ambiguous_origin"
                                is_divergent_collision = True
                                ambiguous_collision_skus.append(product_sku)
                                divergent_collision_skus.append(product_sku)
                            else:
                                # Origem comprovada: verificar se é progressão válida ou regressão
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
                    "shopee_product_id": s_id,
                    "ad_name": it["name"],
                    "action": action,
                    "provenance": provenance_status,
                    "before": before_metrics,
                    "after": after_metrics,
                    "diff": diff_metrics,
                })
            else:
                inserted_skus.append(product_sku)

            matched_items.append({
                "shopee_product_id": s_id,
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
                "shopee_acos": m["shopee_acos"],
                "shopee_roas": m["shopee_roas"],
                "has_manual_collision": is_manual_collision,
                "has_divergent_collision": is_divergent_collision,
                "action": action,
                "provenance_status": provenance_status,
                "before_metrics": before_metrics,
                "after_metrics": after_metrics,
                "diff_metrics": diff_metrics,
            })

        # Se não houver itens mas houver agregados, soma os agregados na prévia
        final_spent = round(total_item_spent if raw_item_records else sum(a["spent"] for a in aggregate_rows), 2)
        final_gmv = round(total_item_gmv if raw_item_records else sum(a["gmv"] for a in aggregate_rows), 2)
        final_impr = total_item_impressions if raw_item_records else sum(a["impressions"] for a in aggregate_rows)
        final_clicks = total_item_clicks if raw_item_records else sum(a["clicks"] for a in aggregate_rows)
        final_orders = total_item_orders if raw_item_records else sum(a["orders"] for a in aggregate_rows)

        fmt = "xlsx" if (filename.lower().endswith(".xlsx") or content.startswith(b"PK")) else "csv"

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

        return {
            "summary": {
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
            },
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
            "shopee_to_sku": shopee_to_sku,
            "sku_to_group": sku_to_group,
            "shopee_to_group_legacy": shopee_to_group_legacy,
            "aggregate_rows_data": aggregate_rows,
        }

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

        target_date: Optional[datetime.date] = inspection.get("target_date")
        date_error: Optional[str] = inspection.get("date_error")
        is_multi_day: bool = inspection["summary"].get("is_multi_day", False)

        # Bloqueio seguro: rejeita gravação se data for inválida/ausente, se for relatório multidia agregado
        # ou se houver colisão não resolvida com registros manuais pré-existentes.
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
                "success": True, "period": target_date.isoformat(),
                "report_type": inspection["report_type"], "replace_policy": "upsert",
                "inserted_count": 0, "updated_count": 0,
                "skipped_count": inspection["summary"]["ignored_rows_count"],
                "total_spent": 0.0, "total_gmv": 0.0, "no_changes": True,
                "unmapped_products": [], "overlap_notes": inspection["summary"]["overlap_notes"],
                "updated_skus": [], "inserted_skus": [],
            }

        report_type: str = inspection["report_type"]
        is_campaign = (report_type == "GMV_MAX")
        applicable_ids = {item["shopee_product_id"] for item in applicable_matches}
        raw_items = [item for item in inspection["raw_item_records"] if item["shopee_id"] in applicable_ids]
        shopee_to_sku = inspection["shopee_to_sku"]
        sku_to_group = inspection["sku_to_group"]

        from app.modules.sales.models import AdSpend, AdsProductGroup, AdsProductGroupItem

        deleted_count = 0
        effective_replace_policy = "upsert"

        try:
            # Gerenciamento de Grupo de Campanha para GMV Max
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
                    AdsProductGroup.channel == "SHOPEE",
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
                        channel="SHOPEE",
                        marketplace="SHOPEE",
                        status="active",
                    )
                    session.add(new_campaign_group)
                    session.flush()
                    campaign_group_id = new_campaign_group.id

            # Resolução de novos grupos para CPC individual
            new_groups_to_create: Dict[str, AdsProductGroup] = {}
            new_group_items_to_create: List[AdsProductGroupItem] = []

            if not is_campaign:
                for it in raw_items:
                    s_id = it["shopee_id"]
                    if s_id in shopee_to_sku:
                        p_sku = shopee_to_sku[s_id]
                        if p_sku not in sku_to_group and p_sku not in new_groups_to_create:
                            existing_shp = session.query(AdsProductGroup).filter(
                                AdsProductGroup.company_id == company_id,
                                AdsProductGroup.code == f"SHP-{s_id}",
                                AdsProductGroup.channel == "SHOPEE",
                            ).first()
                            if existing_shp:
                                sku_to_group[p_sku] = existing_shp.id
                            else:
                                group_name = it["name"]
                                if len(group_name) > 100:
                                    group_name = group_name[:97] + "..."
                                new_grp = AdsProductGroup(
                                    company_id=company_id,
                                    code=f"SHP-{s_id}",
                                    name=group_name,
                                    channel="SHOPEE",
                                    marketplace="SHOPEE",
                                    shopee_product_id=s_id,
                                    status="active",
                                )
                                session.add(new_grp)
                                new_groups_to_create[p_sku] = new_grp

                if new_groups_to_create:
                    session.flush()
                    for p_sku, grp in new_groups_to_create.items():
                        sku_to_group[p_sku] = grp.id
                        new_item = AdsProductGroupItem(
                            company_id=company_id,
                            group_id=grp.id,
                            product_sku=p_sku,
                            is_primary=True,
                            allocation_weight=1.0,
                        )
                        session.add(new_item)
                    session.flush()
            else:
                for it in raw_items:
                    s_id = it["shopee_id"]
                    if s_id in shopee_to_sku:
                        p_sku = shopee_to_sku[s_id]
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

            # Construção dos registros AdSpend
            ad_spends: List[AdSpendCreate] = []
            inserted_count = 0
            updated_count = 0
            skipped_count = inspection["summary"]["ignored_rows_count"]

            for match in applicable_matches:
                p_sku = match["product_sku"]
                g_id = campaign_group_id if is_campaign else (sku_to_group.get(p_sku) or match.get("group_id"))
                match["group_id"] = g_id
                row_category = "CAMPANHA" if is_campaign else "DIARIO"
                action = match.get("action", "insert")

                if action == "update":
                    updated_count += 1
                elif action == "identical":
                    skipped_count += 1

                inserted_count += 1

                ad_spends.append(
                    AdSpendCreate(
                        ads_group_id=g_id,
                        product_sku=match["product_sku"],
                        channel="SHOPEE",
                        spend_date=target_date,
                        budget=None,  # Preserva orçamento planejado manual/existente
                        spent=match["spent"],
                        revenue=match["gmv"],
                        orders_with_ads=match["orders"],
                        items_sold=match["items_sold"],
                        impressions=match["impressions"],
                        clicks=match["clicks"],
                        add_to_cart=match["add_to_cart"],
                        marketplace="SHOPEE",
                        ads_category=row_category,
                    )
                )

            if ad_spends:
                AdsService.upsert_batch(session, company_id, ad_spends)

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
            session.rollback()
            raise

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
