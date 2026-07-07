import os
import glob
import re
import unicodedata
import zlib
from datetime import date
from decimal import Decimal
from io import BytesIO
from typing import List, Tuple

try:
    from pypdf import PdfReader
    HAS_PYPDF = True
except ImportError:
    HAS_PYPDF = False
    print("Warning: pypdf not installed. Please install pypdf via 'pip install pypdf'")

LINE_REGEX = re.compile(
    r"^(?P<service>.+?)\s+(?P<unit>-?[\d\.,]+)\s+(?P<qty>-?[\d\.,]+)\s+(?P<total>-?[\d\.,]+)$"
)
DATE_RANGE_REGEX = re.compile(r"(\d{2}/\d{2}/\d{4})\s+a\s+(\d{2}/\d{2}/\d{4})", re.IGNORECASE)
TOTAL_REGEX = re.compile(r"TOTAL DOS SERVICOS[^R$]*R\$\s*([\d\.,]+)", re.IGNORECASE | re.DOTALL)
STREAM_REGEX = re.compile(rb"stream\r?\n(.*?)\r?\nendstream", re.DOTALL)
PDF_TEXT_TOKEN_REGEX = re.compile(rb"\((?:\\.|[^\\()])*\)")

FIXED_KEYWORDS = ("ARM POSICAO", "ARMAZEN", "PALLET", "PALETE", "SEGURO", "ESTOC")
VARIABLE_KEYWORDS = ("PICKING", "EXPEDICAO", "ETIQUETA", "REEMBALAGEM", "LOGISTICA REVERSA", "CANCELAMENTO", "IMPRESSAO", "PACOTE")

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

def _decode_pdf_token(token: bytes) -> str:
    inner = token[1:-1]
    inner = inner.replace(rb"\(", b"(").replace(rb"\)", b")").replace(rb"\\", b"\\")
    try:
        return inner.decode("latin-1", errors="ignore").strip()
    except Exception:
        return ""

def _extract_text_from_pdf_streams(file_bytes: bytes) -> str:
    extracted = []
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
    return "\n".join(extracted)

def _extract_pdf_text(file_bytes: bytes) -> str:
    if HAS_PYPDF:
        try:
            reader = PdfReader(BytesIO(file_bytes))
            pages_text = [page.extract_text() or "" for page in reader.pages]
            text = "\n".join(pages_text).strip()
            if text:
                return text
        except Exception:
            pass
    try:
        fallback = _extract_text_from_pdf_streams(file_bytes)
        if fallback and "SERV" in fallback.upper():
            return fallback
    except Exception:
        pass
    raw_text = file_bytes.decode("latin-1", errors="ignore")
    return raw_text

def _parse_service_lines(text: str) -> List[Tuple[str, Decimal, Decimal, Decimal]]:
    lines = []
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

    tokens = [re.sub(r"\s+", " ", t).strip() for t in text.splitlines() if t.strip()]
    normalized_tokens = [_normalize(t) for t in tokens]
    try:
        start = next(i for i, t in enumerate(normalized_tokens) if t == "SERVICO") + 1
    except StopIteration:
        start = 0

    def is_number_like(val: str) -> bool:
        return bool(re.fullmatch(r"-?[\d\.,]+", val.strip()))

    parsed = []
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
        numeric = []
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


pdf_dir = r"c:\Users\MatheusSampaio\Documents\Pareto 2.0\lisalog"
pdfs = glob.glob(os.path.join(pdf_dir, "*.pdf"))

all_services = set()
services_dict = {}

for pdf in pdfs:
    print(f"\n--- {os.path.basename(pdf)} ---")
    with open(pdf, "rb") as f:
        file_bytes = f.read()
        try:
            text = _extract_pdf_text(file_bytes)
            lines = _parse_service_lines(text)
            for s, u, q, t in lines:
                clean_s = s.strip()
                print(f"{clean_s:<40} | Unit: {u:8} | Qty: {q:8} | Total: {t:8}")
                all_services.add(clean_s)
                if clean_s not in services_dict:
                    services_dict[clean_s] = []
                if u not in services_dict[clean_s]:
                    services_dict[clean_s].append(u)
        except Exception as e:
            print(f"Error: {e}")

print("\n\n=== UNIQUE SERVICES ACROSS ALL FILES ===")
for s in sorted(all_services):
    units = ", ".join(map(str, services_dict[s]))
    print(f"{s:<40} | Observed unit prices: {units}")
