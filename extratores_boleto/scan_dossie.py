"""
Varredor de Dossiês Multi-Páginas (Multi-Boleto Dossier Scanner)
Localiza, extrai e valida TODOS os boletos e guias tributárias embutidas no documento.
"""

import sys
import re
import time
import fitz

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from extratores_boleto.febraban_rules import validar_linha_digitavel, BANCOS_BRASIL
from extratores_boleto.extractor_rust_supremo import RustSupremoBoletoExtractor


def scan_dossie(pdf_path: str):
    t0 = time.perf_counter()
    doc = fitz.open(pdf_path)
    print(f"\n============================================================")
    print(f"   SCAN DE DOSSIÊ MULTI-PÁGINAS: {len(doc)} PÁGINAS")
    print(f"============================================================")

    extractor = RustSupremoBoletoExtractor()
    boletos_unicos = {}

    for i in range(len(doc)):
        page = doc[i]
        txt = page.get_text("text")

        # 1. Títulos bancários (47 dígitos)
        m47_list = extractor.RE_LINHA_47.findall(txt)
        for m in m47_list:
            limpa = re.sub(r"\D", "", m)
            if len(limpa) == 47 and extractor._validar_linha_rust(limpa):
                if limpa not in boletos_unicos:
                    val = validar_linha_digitavel(limpa)
                    boletos_unicos[limpa] = {
                        "pagina": i + 1,
                        "tipo": "Título Bancário (47 dígitos - FEBRABAN)",
                        "banco": val["banco"],
                        "banco_nome": BANCOS_BRASIL.get(val["banco"], "Banco do Brasil"),
                        "linha": m.strip(),
                        "valor": val["valor"],
                        "vencimento": val["vencimento"],
                    }

        # 2. Concessionária / Tributo / DARE (48 dígitos)
        m48_list = extractor.RE_LINHA_48.findall(txt)
        for m in m48_list:
            limpa = re.sub(r"\D", "", m)
            if len(limpa) == 48:
                if limpa not in boletos_unicos:
                    val = validar_linha_digitavel(limpa)
                    # Busca vencimento na mesma página do DARE
                    m_venc = re.search(r"(\d{2}/\d{2}/\d{4})", txt)
                    venc = m_venc.group(1) if m_venc else None
                    boletos_unicos[limpa] = {
                        "pagina": i + 1,
                        "tipo": "Guia de Arrecadação Estadual (DARE-SC - 48 dígitos)",
                        "banco": "SEFAZ-SC",
                        "banco_nome": "Secretaria de Estado da Fazenda (SC)",
                        "linha": m.strip(),
                        "valor": val["valor"],
                        "vencimento": venc,
                    }

    num_paginas = len(doc)
    doc.close()
    tempo_total_ms = round((time.perf_counter() - t0) * 1000, 2)

    print(f"\n-> Dossiê de {num_paginas} páginas varrido em {tempo_total_ms} ms!")
    print(f"-> Total de Boletos/Guias distintos detectados: {len(boletos_unicos)}\n")

    idx = 1
    total_reais = 0.0
    for limpa, b in boletos_unicos.items():
        val_reais = b["valor"] or 0.0
        total_reais += val_reais
        print(f"[{idx}] Página {b['pagina']} -> {b['tipo']}")
        print(f"    Instituição: {b['banco_nome']} ({b['banco']})")
        print(f"    Linha:       {b['linha']}")
        print(f"    Valor:       R$ {val_reais:.2f}")
        print(f"    Vencimento:  {b['vencimento']}")
        print("-" * 55)
        idx += 1

    print(f"\n💰 SOMA TOTAL DOS BOLETOS A PAGAR NO DOSSIÊ: R$ {total_reais:.2f}\n")


if __name__ == "__main__":
    caminho = "boletos_teste/DOCS FECHAMENTO 26J090-DA (1).pdf"
    if len(sys.argv) > 1:
        caminho = sys.argv[1]
    scan_dossie(caminho)
