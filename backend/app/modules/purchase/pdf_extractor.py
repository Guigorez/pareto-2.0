import re
from typing import Dict
import pypdf
import io

def parse_brl_value(text: str) -> float:
    """Parses a Brazilian currency string (e.g. 16.896,60 or 21.181,28) to float."""
    if not text:
        return 0.0
    text = text.replace("R$", "").replace("$", "").strip()
    text = text.replace(".", "").replace(",", ".")
    try:
        return float(text)
    except ValueError:
        return 0.0

def extract_import_costs_from_pdf(pdf_bytes: bytes) -> Dict[str, float]:
    """
    Extracts import costs from a Costa Del Este 'Fechamento de Importação' PDF.
    Returns a dictionary mapping to ImportOperationBase fields.
    """
    reader = pypdf.PdfReader(io.BytesIO(pdf_bytes))
    
    text = ""
    if len(reader.pages) > 0:
        text = reader.pages[0].extract_text() + "\n"
        
    data = {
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
        "thc_value": 0.0, # Will be left as 0 since it's bundled in freight_agent_fee in the closing
    }
    
    # 1. Exchange Rate
    # E.g. Taxas: R$ 5,2001 | R$ 6,0742 | R$ 0,0330
    taxas_match = re.search(r"Taxas:\s*R\$\s*([\d,]+)", text)
    if taxas_match:
        data["exchange_rate"] = parse_brl_value(taxas_match.group(1))

    # 2. Freight (USD)
    # E.g. Frete $ 2.400,00 R$ 12.480,24
    frete_match = re.search(r"Frete\s+\$\s+([\d.,]+)\s+R\$", text)
    if frete_match:
        data["freight_value"] = parse_brl_value(frete_match.group(1))

    # 3. Seguro (BRL)
    # E.g. Seguro $ 100,00 R$ 520,01
    seguro_match = re.search(r"Seguro\s+\$[^R]+R\$\s+([\d.,]+)", text)
    if seguro_match:
        data["insurance_value"] = parse_brl_value(seguro_match.group(1))

    # 4. Despesas Aduaneiras
    # Armazenagem R$ 4.176,00
    armazenagem_match = re.search(r"Armazenagem\s+R\$\s+([\d.,]+)", text)
    if armazenagem_match:
        data["storage_fee"] = parse_brl_value(armazenagem_match.group(1))

    # Agente De Cargas R$ 21.181,28
    agente_match = re.search(r"Agente [Dd]e Cargas[^\d]+([\d.,]+)", text)
    if agente_match:
        data["freight_agent_fee"] = parse_brl_value(agente_match.group(1))

    # Despacho Aduaneiro R$ 1.621,00
    despacho_match = re.search(r"Despacho Aduaneiro\s+R\$\s+([\d.,]+)", text)
    if despacho_match:
        data["customs_broker_fee"] = parse_brl_value(despacho_match.group(1))

    # Marinha Mercante R$ 1.492,66
    marinha_match = re.search(r"Marinha Mercante\s+R\$\s+([\d.,]+)", text)
    if marinha_match:
        data["merchant_marine_tax"] = parse_brl_value(marinha_match.group(1))

    # Taxa Siscomex R$ 377,90
    siscomex_match = re.search(r"Taxa Siscomex\s+R\$\s+([\d.,]+)", text)
    if siscomex_match:
        data["siscomex_value"] = parse_brl_value(siscomex_match.group(1))

    # Anuência L.I. R$ 53,53
    li_match = re.search(r"Anuência L\.I\.\s+R\$\s+([\d.,]+)", text)
    if li_match:
        data["li_licensing_fee"] = parse_brl_value(li_match.group(1))

    # 5. Impostos
    ii_match = re.search(r"II\s+R\$\s+([\d.,]+)", text)
    if ii_match: data["ii_value"] = parse_brl_value(ii_match.group(1))

    ipi_match = re.search(r"IPI\s+R\$\s+([\d.,]+)", text)
    if ipi_match: data["ipi_value"] = parse_brl_value(ipi_match.group(1))

    pis_match = re.search(r"PIS\s+R\$\s+([\d.,]+)", text)
    if pis_match: data["pis_value"] = parse_brl_value(pis_match.group(1))

    cofins_match = re.search(r"COFINS\s+R\$\s+([\d.,]+)", text)
    if cofins_match: data["cofins_value"] = parse_brl_value(cofins_match.group(1))

    icms_match = re.search(r"ICMS\s+R\$\s+([\d.,]+)", text)
    if icms_match: data["icms_value"] = parse_brl_value(icms_match.group(1))

    return data

if __name__ == "__main__":
    pdf_path = r"C:\Users\MatheusSampaio\.gemini\antigravity\brain\ed93107a-c42b-4e9b-956e-7e20779f3ba6\.user_uploaded\media__1785265363359.pdf"
    with open(pdf_path, 'rb') as f:
        bts = f.read()
    print(extract_import_costs_from_pdf(bts))
