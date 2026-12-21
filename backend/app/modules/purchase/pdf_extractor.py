from __future__ import annotations

import io
import re
from typing import Any, Dict, Tuple

try:
    import pymupdf as fitz  # PyMuPDF
    HAS_FITZ = True
except ImportError:
    try:
        import fitz
        HAS_FITZ = True
    except ImportError:
        HAS_FITZ = False


def parse_brl_value(text: str) -> float:
    """
    Converte uma string contendo valor monetário em float.
    Trata formato brasileiro (16.896,60) e formatos com símbolos de moeda (R$, $).
    """
    if not text:
        return 0.0
    s = str(text).replace("R$", "").replace("$", "").strip()
    s = re.sub(r"[^\d.,\-]", "", s)
    if not s:
        return 0.0

    # Trata separadores
    if "." in s and "," in s:
        if s.rfind(",") > s.rfind("."):
            # Padrão BR: 1.234,56
            s = s.replace(".", "").replace(",", ".")
        else:
            # Padrão US: 1,234.56
            s = s.replace(",", "")
    elif "," in s:
        parts = s.split(",")
        if len(parts) > 1 and len(parts[-1]) == 3 and len(parts[0]) <= 3:
            s = s.replace(",", "")
        else:
            s = s.replace(",", ".")

    try:
        return float(s)
    except ValueError:
        return 0.0


def _score_closing_page(text: str) -> int:
    """Avalia se uma página de PDF contém um Fechamento de Importação."""
    keywords = [
        "fechamento de importacao",
        "fechamento de importação",
        "valores aduaneiros",
        "despesas aduaneiras",
        "impostos federais",
        "costa del este",
        "demonstrativo de custos",
        "taxa siscomex",
        "agente de cargas",
        "marinha mercante",
        "valor aduaneiro",
    ]
    t_lower = text.lower()
    score = sum(1 for kw in keywords if kw in t_lower)
    return score


def _find_closing_pages_fitz(doc: Any) -> Tuple[str, int]:
    """
    Varre dinamicamente as páginas do documento PyMuPDF
    e retorna o texto consolidado da página de fechamento e o índice da página.
    """
    best_score = -1
    best_page_idx = 0
    best_text = ""

    for i, page in enumerate(doc):
        t = page.get_text() or ""
        score = _score_closing_page(t)
        if score > best_score:
            best_score = score
            best_page_idx = i
            best_text = t

        # Se encontrou uma página com alta densidade de termos de fechamento (>= 5),
        # interrompe imediatamente a busca sem varrer dezenas de anexos/manifestos.
        if score >= 5:
            return t, i

        # Se já varreu 15 páginas e achou um bom candidato (score >= 3), encerra a busca
        if i >= 15 and best_score >= 3:
            return best_text, best_page_idx

    if best_score > 0:
        return best_text, best_page_idx
    elif len(doc) > 0:
        return doc[0].get_text() or "", 0
    return "", 0


def _find_closing_pages_pypdf(pdf_bytes: bytes) -> Tuple[str, int]:
    """Fallback legado com pypdf varrendo páginas dinamicamente com early-exit."""
    import pypdf

    reader = pypdf.PdfReader(io.BytesIO(pdf_bytes))
    best_score = -1
    best_page_idx = 0
    best_text = ""

    for i, page in enumerate(reader.pages):
        t = page.extract_text() or ""
        score = _score_closing_page(t)
        if score > best_score:
            best_score = score
            best_page_idx = i
            best_text = t

        if score >= 5:
            return t, i

        if i >= 15 and best_score >= 3:
            return best_text, best_page_idx

    if best_score > 0:
        return best_text, best_page_idx
    elif len(reader.pages) > 0:
        return reader.pages[0].extract_text() or "", 0
    return "", 0


def extract_import_costs_from_pdf(pdf_bytes: bytes) -> Dict[str, Any]:
    """
    Extrai custos e premissas de importação a partir do PDF de Fechamento de Importação
    (como Costa Del Este, Tradings ou Despachantes Aduaneiros).

    Retorna um dicionário 100% compatível com ImportOperationBase e a tela de simulação rápida.
    """
    if not pdf_bytes:
        return {}

    # 0. Fast-Path Nativo em Rust (sub-milissegundo, Zero GC, thread-safe)
    try:
        from app.core.rust_engine import extrair_fechamento_importacao_rust
        res_rust = extrair_fechamento_importacao_rust(pdf_bytes)
        if res_rust and res_rust.get("sucesso"):
            return {
                "ii_value": res_rust.get("ii_value", 0.0),
                "ipi_value": res_rust.get("ipi_value", 0.0),
                "pis_value": res_rust.get("pis_value", 0.0),
                "cofins_value": res_rust.get("cofins_value", 0.0),
                "icms_value": res_rust.get("icms_value", 0.0),
                "freight_value": res_rust.get("freight_value", 0.0),
                "insurance_value": res_rust.get("insurance_value", 0.0),
                "storage_fee": res_rust.get("storage_fee", 0.0),
                "freight_agent_fee": res_rust.get("freight_agent_fee", 0.0),
                "customs_broker_fee": res_rust.get("customs_broker_fee", 0.0),
                "merchant_marine_tax": res_rust.get("merchant_marine_tax", 0.0),
                "siscomex_value": res_rust.get("siscomex_value", 0.0),
                "li_licensing_fee": res_rust.get("li_licensing_fee", 0.0),
                "exchange_rate": res_rust.get("exchange_rate", 1.0),
                "thc_value": res_rust.get("thc_value", 0.0),
                "process_number": res_rust.get("process_number"),
                "di_number": res_rust.get("di_number"),
                "invoice_number": res_rust.get("invoice_number"),
                "ship_name": res_rust.get("ship_name"),
                "closing_date": res_rust.get("closing_date"),
                "importer": res_rust.get("importer"),
                "page_found": res_rust.get("page_found", 1),
            }
    except Exception:
        pass

    text = ""
    page_found = 0

    if HAS_FITZ:
        try:
            with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
                text, page_found = _find_closing_pages_fitz(doc)
        except Exception:
            text = ""

    if not text.strip():
        try:
            text, page_found = _find_closing_pages_pypdf(pdf_bytes)
        except Exception:
            text = ""

    data: Dict[str, Any] = {
        "ii_value": 0.0,
        "ipi_value": 0.0,
        "pis_value": 0.0,
        "cofins_value": 0.0,
        "icms_value": 0.0,
        "freight_value": 0.0,
        "insurance_value": 0.0,
        "storage_fee": 0.0,
        "freight_agent_fee": 0.0,
        "customs_broker_fee": 0.0,
        "merchant_marine_tax": 0.0,
        "siscomex_value": 0.0,
        "li_licensing_fee": 0.0,
        "exchange_rate": 1.0,
        "thc_value": 0.0,
        # Metadados adicionais do processo
        "process_number": None,
        "di_number": None,
        "invoice_number": None,
        "ship_name": None,
        "closing_date": None,
        "importer": None,
        "page_found": page_found + 1,
    }

    if not text.strip():
        return data

    # 1. Taxa de Câmbio (Exchange Rate)
    # Ex: Taxas: R$ 5,2001 | R$ 6,0742
    taxas_match = re.search(r"Taxas:?\s*R?\$?\s*([\d,.]+)", text, re.IGNORECASE)
    if taxas_match:
        data["exchange_rate"] = parse_brl_value(taxas_match.group(1))

    # 2. Frete Internacional (USD)
    # Ex: Frete $ 6.500,00 R$ 33.556,25
    frete_match = re.search(r"Frete\s+\$\s*([\d.,]+)", text, re.IGNORECASE)
    if frete_match:
        data["freight_value"] = parse_brl_value(frete_match.group(1))
    else:
        # Fallback genérico para Frete Internacional
        frete_gen = re.search(r"Frete\s+(?:Internacional)?\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
        if frete_gen:
            data["freight_value"] = parse_brl_value(frete_gen.group(1))

    # 3. Seguro Internacional (BRL / USD)
    # Ex: Seguro $ 35,00 R$ 180,69
    seguro_brl = re.search(r"Seguro\s+(?:\$\s*[\d.,]+\s+)?R\$\s*([\d.,]+)", text, re.IGNORECASE)
    if seguro_brl:
        data["insurance_value"] = parse_brl_value(seguro_brl.group(1))
    else:
        seguro_match = re.search(r"Seguro\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
        if seguro_match:
            data["insurance_value"] = parse_brl_value(seguro_match.group(1))

    # 4. Despesas Aduaneiras
    # Armazenagem R$ 3.204,00
    armazenagem_match = re.search(r"Armazenagem\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
    if armazenagem_match:
        data["storage_fee"] = parse_brl_value(armazenagem_match.group(1))

    # Agente de Cargas R$ 44.457,68
    agente_match = re.search(r"Agente\s+[Dd]e\s+Cargas\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
    if agente_match:
        data["freight_agent_fee"] = parse_brl_value(agente_match.group(1))

    # Despacho Aduaneiro R$ 1.621,00
    despacho_match = re.search(r"Despacho\s+Aduaneiro\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
    if despacho_match:
        data["customs_broker_fee"] = parse_brl_value(despacho_match.group(1))

    # Marinha Mercante R$ 2.879,60
    marinha_match = re.search(r"(?:Marinha\s+Mercante|AFRMM)\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
    if marinha_match:
        data["merchant_marine_tax"] = parse_brl_value(marinha_match.group(1))

    # Taxa Siscomex R$ 331,62
    siscomex_match = re.search(r"(?:Taxa\s+)?Siscomex\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
    if siscomex_match:
        data["siscomex_value"] = parse_brl_value(siscomex_match.group(1))

    # Anuência L.I. R$ 53,53
    li_match = re.search(r"(?:Anu[êe]ncia\s+(?:L\.?I\.?|\d+)|Licen[çc]a\s+de\s+Importa[çc][ãa]o)\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
    if li_match:
        data["li_licensing_fee"] = parse_brl_value(li_match.group(1))

    # THC
    thc_match = re.search(r"\bTHC\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
    if thc_match:
        data["thc_value"] = parse_brl_value(thc_match.group(1))

    # 5. Impostos Federais e Estaduais
    ii_match = re.search(r"(?:\bII|Imposto\s+de\s+Importa[çc][ãa]o)\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
    if ii_match:
        data["ii_value"] = parse_brl_value(ii_match.group(1))

    ipi_match = re.search(r"\bIPI\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
    if ipi_match:
        data["ipi_value"] = parse_brl_value(ipi_match.group(1))

    pis_match = re.search(r"\bPIS\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
    if pis_match:
        data["pis_value"] = parse_brl_value(pis_match.group(1))

    cofins_match = re.search(r"\bCOFINS\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
    if cofins_match:
        data["cofins_value"] = parse_brl_value(cofins_match.group(1))

    icms_match = re.search(r"(?<!BC\s)(?<!BC\s:)\bICMS\s+R\$\s*([\d.,]+)", text, re.IGNORECASE)
    if not icms_match:
        icms_match = re.search(r"(?<!BC\s)\bICMS\s*[:$R\s]+([\d.,]+)", text, re.IGNORECASE)
    if icms_match:
        data["icms_value"] = parse_brl_value(icms_match.group(1))

    # 6. Metadados do Processo
    ref_match = re.search(r"\bREF:?\s*([A-Za-z0-9\-]+)", text, re.IGNORECASE)
    if ref_match:
        data["process_number"] = ref_match.group(1).strip()

    di_match = re.search(r"\bD\.?I:?\s*([A-Za-z0-9\-]+)", text, re.IGNORECASE)
    if di_match:
        data["di_number"] = di_match.group(1).strip()

    inv_match = re.search(r"\bInvoice:?\s*([A-Za-z0-9\-]+)", text, re.IGNORECASE)
    if inv_match:
        data["invoice_number"] = inv_match.group(1).strip()

    nav_match = re.search(r"\bNavio:?\s*([^\n\r]+)", text, re.IGNORECASE)
    if nav_match:
        data["ship_name"] = nav_match.group(1).strip()

    data_match = re.search(r"\bData:?\s*(\d{2}[-/\.]\d{2}[-/\.]\d{4})", text, re.IGNORECASE)
    if data_match:
        data["closing_date"] = data_match.group(1).strip()

    imp_match = re.search(r"\bImportador:?\s*([^\n\r]+)", text, re.IGNORECASE)
    if imp_match:
        data["importer"] = imp_match.group(1).strip()

    return data
