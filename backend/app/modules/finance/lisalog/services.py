from __future__ import annotations

import re
import unicodedata
import zlib
from datetime import date
from decimal import Decimal
from io import BytesIO
from typing import Any, Dict, List, Optional, Tuple
from collections import Counter

from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import desc, select

from app.core.time import utcnow
from app.modules.finance.models import FinancialPosting, LisaLogUpload, LisaLogUploadLine

from .schemas import (
    LisaLogApplyRequest,
    LisaLogApplyResponse,
    LisaLogExportRequest,
    LisaLogUploadListItem,
    LisaLogUploadResponse,
)

LINE_REGEX = re.compile(
    r"^(?P<service>.+?)\s+(?P<unit>-?[\d\.,]+)\s+(?P<qty>-?[\d\.,]+)\s+(?P<total>-?[\d\.,]+)$"
)
DATE_RANGE_REGEX = re.compile(r"(\d{2}/\d{2}/\d{4})\s+a\s+(\d{2}/\d{2}/\d{4})", re.IGNORECASE)
TOTAL_REGEX = re.compile(r"TOTAL DOS SERVICOS[^R$]*R\$\s*([\d\.,]+)", re.IGNORECASE | re.DOTALL)
STREAM_REGEX = re.compile(rb"stream\r?\n(.*?)\r?\nendstream", re.DOTALL)
PDF_TEXT_TOKEN_REGEX = re.compile(rb"\((?:\\.|[^\\()])*\)")

FIXED_KEYWORDS = (
    "ARM POSICAO",
    "ARMAZEN",
    "PALLET",
    "PALETE",
    "SEGURO",
    "ESTOC",
)
VARIABLE_KEYWORDS = (
    "PICKING",
    "EXPEDICAO",
    "ETIQUETA",
    "REEMBALAGEM",
    "LOGISTICA REVERSA",
    "CANCELAMENTO",
    "IMPRESSAO",
    "PACOTE",
)


def _normalize(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text or "")
    norm = "".join(ch for ch in norm if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", norm).strip().upper()


def _parse_br_decimal(raw: str) -> Decimal:
    clean = (raw or "").strip().replace(" ", "")
    if not clean:
        return Decimal("0")
    if "," in clean:
        clean = clean.replace(".", "").replace(",", ".")
    return Decimal(clean)


def _extract_pdf_text(file_bytes: bytes) -> str:
    # 1. Fast-Path com PyMuPDF (fitz): alta performance nativa em memória (~4ms)
    try:
        try:
            import pymupdf as fitz
        except ImportError:
            import fitz
        doc = fitz.open(stream=file_bytes, filetype="pdf")
        pages_text = [page.get_text() or "" for page in doc]
        text = "\n".join(pages_text).strip()
        if text:
            return text
    except Exception:
        pass

    # 2. Fallback secundário com pypdf
    try:
        from pypdf import PdfReader  # type: ignore

        reader = PdfReader(BytesIO(file_bytes))
        pages_text = [page.extract_text() or "" for page in reader.pages]
        text = "\n".join(pages_text).strip()
        if text:
            return text
    except Exception:
        pass

    # 3. Fallback legado para streams comprimidos
    try:
        fallback = _extract_text_from_pdf_streams(file_bytes)
        if fallback and "SERV" in fallback.upper():
            return fallback
    except Exception:
        pass

    raw_text = file_bytes.decode("latin-1", errors="ignore")
    if "SERV" not in raw_text.upper():
        raise RuntimeError(
            "Nao foi possivel extrair texto do PDF. "
            "Instale o parser de PDF no backend (pip install PyMuPDF) ou use um PDF com texto selecionavel."
        )
    return raw_text


def _decode_pdf_token(token: bytes) -> str:
    # token vem no formato b'(texto)'
    inner = token[1:-1]
    inner = inner.replace(rb"\(", b"(").replace(rb"\)", b")").replace(rb"\\", b"\\")
    try:
        return inner.decode("latin-1", errors="ignore").strip()
    except Exception:
        return ""


def _extract_text_from_pdf_streams(file_bytes: bytes) -> str:
    extracted: List[str] = []
    for match in STREAM_REGEX.finditer(file_bytes):
        stream = match.group(1)
        if not stream:
            continue
        candidates = [stream]
        try:
            candidates.insert(0, zlib.decompress(stream))
        except Exception:
            pass

        for chunk in candidates:
            if b"BT" not in chunk and b"Tj" not in chunk and b"TJ" not in chunk:
                continue
            for tok in PDF_TEXT_TOKEN_REGEX.findall(chunk):
                txt = _decode_pdf_token(tok)
                if txt:
                    extracted.append(txt)

    # quebra em linhas "lógicas" para favorecer o parser de tabela por linha
    # (com um token por linha, o parser alternativo abaixo trata o agrupamento por colunas).
    return "\n".join(extracted)


def _suggest_class(service_name: str) -> str:
    s = _normalize(service_name)
    if any(k in s for k in VARIABLE_KEYWORDS):
        return "variable"
    if any(k in s for k in FIXED_KEYWORDS):
        return "fixed"
    return "ignore"


def _parse_period(text: str) -> Tuple[Optional[date], Optional[date]]:
    match = DATE_RANGE_REGEX.search(text)
    if not match:
        return None, None
    start = date.fromisoformat("-".join(reversed(match.group(1).split("/"))))
    end = date.fromisoformat("-".join(reversed(match.group(2).split("/"))))
    return start, end


def _parse_total_services(text: str) -> Decimal:
    match = TOTAL_REGEX.search(text)
    if not match:
        return Decimal("0")
    try:
        return _parse_br_decimal(match.group(1))
    except Exception:
        return Decimal("0")


def _parse_service_lines(text: str) -> List[Tuple[str, Decimal, Decimal, Decimal]]:
    lines: List[Tuple[str, Decimal, Decimal, Decimal]] = []
    in_table = False
    for raw_line in text.splitlines():
        line = re.sub(r"\s+", " ", raw_line).strip()
        norm = _normalize(line)
        if not line:
            continue
        if "SERVICO" in norm and "VALOR DO SERVICO" in norm:
            in_table = True
            continue
        if not in_table:
            continue
        if "TOTAL DOS SERVICOS" in norm:
            break

        match = LINE_REGEX.match(line)
        if not match:
            continue

        service = match.group("service").strip()
        if _normalize(service) in {"SERVICO", "VALOR DO SERVICO"}:
            continue

        try:
            unit = _parse_br_decimal(match.group("unit"))
            qty = _parse_br_decimal(match.group("qty"))
            total = _parse_br_decimal(match.group("total"))
        except Exception:
            continue

        lines.append((service, unit, qty, total))
    if lines:
        return lines

    # Fallback: parser por tokens sequenciais (comum quando PDF perde layout de colunas)
    tokens = [re.sub(r"\s+", " ", t).strip() for t in text.splitlines() if t.strip()]
    normalized_tokens = [_normalize(t) for t in tokens]
    try:
        start = next(i for i, t in enumerate(normalized_tokens) if t == "SERVICO") + 1
    except StopIteration:
        start = 0

    def is_number_like(val: str) -> bool:
        return bool(re.fullmatch(r"-?[\d\.,]+", val.strip()))

    parsed: List[Tuple[str, Decimal, Decimal, Decimal]] = []
    i = start
    while i < len(tokens):
        service = tokens[i]
        norm_service = normalized_tokens[i]
        if "TOTAL DOS SERVICOS" in norm_service:
            break
        if is_number_like(service):
            i += 1
            continue

        j = i + 1
        numeric: List[str] = []
        while j < len(tokens) and len(numeric) < 3:
            if is_number_like(tokens[j]):
                numeric.append(tokens[j])
            elif "TOTAL DOS SERVICOS" in normalized_tokens[j]:
                break
            j += 1

        if len(numeric) == 3:
            try:
                unit = _parse_br_decimal(numeric[0])
                qty = _parse_br_decimal(numeric[1])
                total = _parse_br_decimal(numeric[2])
                parsed.append((service, unit, qty, total))
                i = j + 1
                continue
            except Exception:
                pass
        i += 1

    return parsed


def _default_competence(due_date: date) -> date:
    year = due_date.year
    month = due_date.month - 1
    if month == 0:
        month = 12
        year -= 1
    return date(year, month, 1)


def parse_lisalog_invoice(file_bytes: bytes) -> Dict[str, Any]:
    """
    Extrai período, totais e linhas de serviços de fatura LisaLog.
    Prioriza o motor nativo em Rust (sub-milissegundo, Zero-GC) com fallback em Python.
    """
    try:
        from app.core.rust_engine import extrair_fatura_lisalog_rust
        res_rust = extrair_fatura_lisalog_rust(file_bytes)
        if res_rust and res_rust.get("sucesso"):
            return res_rust
    except Exception:
        pass

    text = _extract_pdf_text(file_bytes)
    start_d, end_d = _parse_period(text)
    total_svc = _parse_total_services(text)
    lines = _parse_service_lines(text)
    linhas_out = []
    tot_fixo = Decimal("0")
    tot_var = Decimal("0")
    for s_name, u_price, qty, l_total in lines:
        cat = _suggest_class(s_name)
        if cat == "fixed":
            tot_fixo += l_total
        elif cat == "variable":
            tot_var += l_total
        linhas_out.append({
            "servico": s_name,
            "categoria": cat,
            "valor_unitario": float(u_price),
            "quantidade": float(qty),
            "valor_total": float(l_total),
        })

    return {
        "sucesso": bool(linhas_out or total_svc > 0),
        "periodo_inicio": start_d.isoformat() if start_d else None,
        "periodo_fim": end_d.isoformat() if end_d else None,
        "total_servicos": float(total_svc),
        "total_fixo": float(tot_fixo),
        "total_variavel": float(tot_var),
        "linhas": linhas_out,
        "erro": None,
    }


class LisaLogService:
    @staticmethod
    async def _get_upload_with_lines(
        session: AsyncSession,
        company_id: int,
        upload_id: int,
        for_update: bool = False,
    ) -> Tuple[LisaLogUpload, List[LisaLogUploadLine]]:
        upload_query = select(LisaLogUpload).where(
            LisaLogUpload.id == upload_id,
            LisaLogUpload.company_id == company_id,
        )
        if for_update:
            upload_query = upload_query.with_for_update()
        upload_res = await session.execute(upload_query)
        upload = upload_res.scalars().first()
        if not upload:
            raise ValueError("Upload nao encontrado.")

        lines_res = await session.execute(
            select(LisaLogUploadLine).where(
                LisaLogUploadLine.upload_id == upload_id,
                LisaLogUploadLine.company_id == company_id,
            )
        )
        lines = list(lines_res.scalars().all())
        return upload, lines

    @staticmethod
    async def process_upload(
        session: AsyncSession,
        company_id: int,
        filename: str,
        file_bytes: bytes,
    ) -> LisaLogUploadResponse:
        import asyncio

        parsed_data = await asyncio.to_thread(parse_lisalog_invoice, file_bytes)
        raw_lines = parsed_data.get("linhas") or []
        if not raw_lines:
            raise RuntimeError("Nenhuma linha de servico foi identificada no extrato.")

        p_ini = parsed_data.get("periodo_inicio")
        p_fim = parsed_data.get("periodo_fim")
        reference_start = date.fromisoformat(p_ini) if p_ini else None
        reference_end = date.fromisoformat(p_fim) if p_fim else None
        total_services = Decimal(str(parsed_data.get("total_servicos", 0.0)))
        parsed_lines = [
            (
                l["servico"],
                Decimal(str(l["valor_unitario"])),
                Decimal(str(l["quantidade"])),
                Decimal(str(l["valor_total"])),
            )
            for l in raw_lines
        ]

        fixed_total = Decimal("0")
        variable_total = Decimal("0")

        upload = LisaLogUpload(
            company_id=company_id,
            original_filename=filename,
            reference_start=reference_start,
            reference_end=reference_end,
            total_services=total_services,
            status="parsed",
        )
        session.add(upload)
        await session.flush()

        for service_name, unit_price, quantity, line_total in parsed_lines:
            suggested = _suggest_class(service_name)
            if suggested == "fixed":
                fixed_total += line_total
            elif suggested == "variable":
                variable_total += line_total

            session.add(
                LisaLogUploadLine(
                    upload_id=upload.id,  # type: ignore[arg-type]
                    company_id=company_id,
                    service_name=service_name,
                    unit_price=unit_price,
                    quantity=quantity,
                    line_total=line_total,
                    suggested_class=suggested,
                    final_class=suggested,
                )
            )

        upload.fixed_suggested_total = fixed_total
        upload.variable_suggested_total = variable_total

        await session.commit()
        await session.refresh(upload)
        return await LisaLogService.get_upload(session, company_id, upload.id or 0)

    @staticmethod
    async def list_uploads(
        session: AsyncSession,
        company_id: int,
        offset: int = 0,
        limit: int = 20,
    ) -> List[LisaLogUploadListItem]:
        result = await session.execute(
            select(LisaLogUpload)
            .where(LisaLogUpload.company_id == company_id)
            .order_by(desc(LisaLogUpload.created_at))
            .offset(offset)
            .limit(limit)
        )
        uploads = list(result.scalars().all())
        upload_ids = [up.id for up in uploads if up.id is not None]
        line_counts: Dict[int, int] = {}
        if upload_ids:
            count_rows = (
                await session.execute(
                    select(
                        LisaLogUploadLine.upload_id,
                        func.count(LisaLogUploadLine.id),
                    )
                    .where(
                        LisaLogUploadLine.upload_id.in_(upload_ids),
                        LisaLogUploadLine.company_id == company_id,
                    )
                    .group_by(LisaLogUploadLine.upload_id)
                )
            ).all()
            line_counts = {row[0]: int(row[1]) for row in count_rows}
        items: List[LisaLogUploadListItem] = []
        for up in uploads:
            total_lines = line_counts.get(up.id, 0)
            items.append(
                LisaLogUploadListItem(
                    upload_id=up.id or 0,
                    original_filename=up.original_filename,
                    reference_start=up.reference_start,
                    reference_end=up.reference_end,
                    total_services=up.total_services,
                    fixed_suggested_total=up.fixed_suggested_total,
                    variable_suggested_total=up.variable_suggested_total,
                    total_lines=total_lines,
                    created_at=up.created_at,
                    applied_at=up.applied_at,
                    status=up.status,
                )
            )
        return items

    @staticmethod
    async def get_upload(
        session: AsyncSession,
        company_id: int,
        upload_id: int,
    ) -> LisaLogUploadResponse:
        upload, lines = await LisaLogService._get_upload_with_lines(session, company_id, upload_id)

        return LisaLogUploadResponse(
            upload_id=upload.id or 0,
            original_filename=upload.original_filename,
            reference_start=upload.reference_start,
            reference_end=upload.reference_end,
            total_services=upload.total_services,
            fixed_suggested_total=upload.fixed_suggested_total,
            variable_suggested_total=upload.variable_suggested_total,
            lines=[
                {
                    "id": ln.id or 0,
                    "service_name": ln.service_name,
                    "unit_price": ln.unit_price,
                    "quantity": ln.quantity,
                    "line_total": ln.line_total,
                    "suggested_class": ln.suggested_class,
                    "final_class": ln.final_class,
                }
                for ln in lines
            ],
            created_at=upload.created_at,
            applied_at=upload.applied_at,
        )

    @staticmethod
    async def apply_to_postings(
        session: AsyncSession,
        company_id: int,
        upload_id: int,
        payload: LisaLogApplyRequest,
    ) -> LisaLogApplyResponse:
        upload, lines = await LisaLogService._get_upload_with_lines(
            session, company_id, upload_id, for_update=True
        )
        if upload.applied_at is not None or (upload.status or "").lower() == "applied":
            raise ValueError("Este upload ja foi aplicado em lancamentos.")
        if not lines:
            raise ValueError("Upload sem linhas para aplicar.")

        force = bool(getattr(payload, "force", False))
        if not force:
            duplicate_query = select(LisaLogUpload.id).where(
                LisaLogUpload.company_id == company_id,
                LisaLogUpload.id != upload_id,
                LisaLogUpload.original_filename == upload.original_filename,
                LisaLogUpload.status == "applied",
            )
            if upload.reference_start is None:
                duplicate_query = duplicate_query.where(LisaLogUpload.reference_start.is_(None))
            else:
                duplicate_query = duplicate_query.where(
                    LisaLogUpload.reference_start == upload.reference_start
                )
            if upload.reference_end is None:
                duplicate_query = duplicate_query.where(LisaLogUpload.reference_end.is_(None))
            else:
                duplicate_query = duplicate_query.where(
                    LisaLogUpload.reference_end == upload.reference_end
                )
            duplicate_id = (await session.execute(duplicate_query)).scalars().first()
            if duplicate_id is not None:
                raise ValueError(
                    "Ja existe um upload aplicado com o mesmo arquivo e periodo de referencia."
                )

        override_map: Dict[int, str] = {
            item.line_id: item.final_class for item in payload.line_classifications
        }

        fixed_total = Decimal("0")
        variable_total = Decimal("0")
        for ln in lines:
            cls = override_map.get(ln.id or 0, ln.final_class or ln.suggested_class)
            if cls not in ("fixed", "variable", "ignore"):
                cls = "ignore"
            ln.final_class = cls
            session.add(ln)
            if cls == "fixed":
                fixed_total += ln.line_total
            elif cls == "variable":
                variable_total += ln.line_total

        label = payload.reference_label
        if not label:
            if upload.reference_start and upload.reference_end:
                label = f"{upload.reference_start.strftime('%d/%m/%Y')} a {upload.reference_end.strftime('%d/%m/%Y')}"
            else:
                label = payload.due_date.strftime("%m/%Y")

        postings_created: List[int] = []
        competence_date = payload.competence_date or _default_competence(payload.due_date)
        if fixed_total > 0:
            fixed_posting = FinancialPosting(
                company_id=company_id,
                type="payable",
                title=f"LisaLog Fixo - {label}",
                due_date=payload.due_date,
                competence_date=competence_date,
                amount=fixed_total,
                status="pending",
                beneficiary=payload.beneficiary,
                observation=f"Gerado automaticamente a partir do extrato {upload.original_filename}",
                dre_subcategory="lisa_fixo",
            )
            session.add(fixed_posting)
            await session.flush()
            postings_created.append(fixed_posting.id or 0)

        if variable_total > 0:
            variable_posting = FinancialPosting(
                company_id=company_id,
                type="payable",
                title=f"LisaLog Variavel - {label}",
                due_date=payload.due_date,
                competence_date=competence_date,
                amount=variable_total,
                status="pending",
                beneficiary=payload.beneficiary,
                observation=f"Gerado automaticamente a partir do extrato {upload.original_filename}",
                dre_subcategory="lisa_variavel",
            )
            session.add(variable_posting)
            await session.flush()
            postings_created.append(variable_posting.id or 0)

        upload.status = "applied"
        upload.applied_at = upload.applied_at or utcnow()
        session.add(upload)
        await session.commit()

        return LisaLogApplyResponse(
            upload_id=upload_id,
            fixed_total=fixed_total,
            variable_total=variable_total,
            postings_created=postings_created,
            message="Extrato aplicado com sucesso em lancamentos do DRE.",
        )

    @staticmethod
    async def export_excel(
        session: AsyncSession,
        company_id: int,
        upload_id: int,
        payload: LisaLogExportRequest,
    ) -> Tuple[bytes, str]:
        try:
            import pandas as pd  # type: ignore
        except Exception as exc:
            raise RuntimeError("Pandas nao disponivel no backend para exportacao.") from exc

        upload, lines = await LisaLogService._get_upload_with_lines(session, company_id, upload_id)
        if not lines:
            raise ValueError("Upload sem linhas para exportar.")

        override_map: Dict[int, str] = {
            item.line_id: item.final_class for item in payload.line_classifications
        }

        rows: List[Dict[str, object]] = []
        fixed_total = Decimal("0")
        variable_total = Decimal("0")
        ignored_total = Decimal("0")

        for ln in lines:
            final_class = override_map.get(ln.id or 0, ln.final_class or ln.suggested_class)
            if final_class not in ("fixed", "variable", "ignore"):
                final_class = "ignore"
            if final_class == "fixed":
                fixed_total += ln.line_total
            elif final_class == "variable":
                variable_total += ln.line_total
            else:
                ignored_total += ln.line_total

            rows.append(
                {
                    "Servico": ln.service_name,
                    "Valor Unitario": float(ln.unit_price),
                    "Quantidade": float(ln.quantity),
                    "Valor Total": float(ln.line_total),
                    "Classificacao Sugerida": ln.suggested_class,
                    "Classificacao Final": final_class,
                }
            )

        import asyncio

        def _build_excel_bytes() -> bytes:
            summary = pd.DataFrame(
                [
                    {"Indicador": "Arquivo", "Valor": upload.original_filename},
                    {"Indicador": "Referencia Inicio", "Valor": str(upload.reference_start or "")},
                    {"Indicador": "Referencia Fim", "Valor": str(upload.reference_end or "")},
                    {"Indicador": "Referencia Label", "Valor": payload.reference_label or ""},
                    {"Indicador": "Total Extrato", "Valor": float(upload.total_services)},
                    {"Indicador": "Total Lisa Fixo", "Valor": float(fixed_total)},
                    {"Indicador": "Total Lisa Variavel", "Valor": float(variable_total)},
                    {"Indicador": "Total Ignorado", "Valor": float(ignored_total)},
                ]
            )
            details = pd.DataFrame(rows)
            class_count = pd.DataFrame(
                [{"Classificacao": key, "Linhas": value} for key, value in Counter(r["Classificacao Final"] for r in rows).items()]
            )

            output = BytesIO()
            with pd.ExcelWriter(output, engine="openpyxl") as writer:
                summary.to_excel(writer, index=False, sheet_name="Resumo")
                class_count.to_excel(writer, index=False, sheet_name="Resumo", startrow=len(summary) + 2)
                details.to_excel(writer, index=False, sheet_name="Linhas")
            return output.getvalue()

        try:
            excel_bytes = await asyncio.to_thread(_build_excel_bytes)
        except Exception as exc:
            raise RuntimeError(
                "Falha ao gerar Excel. Verifique se 'openpyxl' esta instalado no backend."
            ) from exc

        safe_name = re.sub(r"[^A-Za-z0-9_-]+", "_", upload.original_filename.rsplit(".", 1)[0]).strip("_")
        filename = f"lisalog_{safe_name or upload_id}.xlsx"
        return excel_bytes, filename

    @staticmethod
    async def extract_unit_rates(
        session: AsyncSession,
        company_id: int,
        upload_id: int,
    ) -> Dict[str, float]:
        upload, lines = await LisaLogService._get_upload_with_lines(session, company_id, upload_id)
        if not lines:
            raise ValueError("Upload sem linhas para extrair taxas.")

        # Keywords for the key services to extract
        # Returning a dictionary with service keys and their unit prices
        rates = {}
        
        for ln in lines:
            service_norm = _normalize(ln.service_name)
            
            if "PICKING POR CAIXA MASTER" in service_norm:
                rates["picking_master"] = float(ln.unit_price)
            elif "PICKING POR UNIDADE FRACIONADA" in service_norm:
                rates["picking_fracionado"] = float(ln.unit_price)
            elif "PICKING" in service_norm and "picking" not in rates:
                rates["picking"] = float(ln.unit_price)
                
            if "ETIQUETA" in service_norm:
                rates["etiqueta"] = float(ln.unit_price)
                
            if "IMPRESSAO" in service_norm:
                rates["impressao"] = float(ln.unit_price)
                
            if "EXPEDICAO POR VOLUME" in service_norm or "EXPEDICAO POR CAIXA" in service_norm:
                rates["expedicao"] = float(ln.unit_price)
                
        # Fill defaults if missing from parsing
        if "picking_master" not in rates and "picking" in rates:
            rates["picking_master"] = rates["picking"]
        
        return {
            "picking_master": rates.get("picking_master", 1.60),
            "picking_fracionado": rates.get("picking_fracionado", 1.28),
            "etiqueta": rates.get("etiqueta", 0.48),
            "impressao": rates.get("impressao", 0.48),
            "expedicao": rates.get("expedicao", 1.60),
        }
