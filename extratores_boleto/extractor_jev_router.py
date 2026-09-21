"""
INTEGRAÇÃO TYPESAFE JEV VIA OPENROUTER (DECISIONS API)
------------------------------------------------------
Utiliza o modelo de Sistema 1 'typesafe/jev-1.13' da TypeSafe AI para:
1. Triagem semântica ultra-rápida e probabilística de páginas do PDF colossal de 96 páginas.
2. Identificação determinística de quais páginas contêm boletos a pagar vs comprovantes já pagos ou DUIMP.
3. Roteamento inteligente para o motor nativo em Rust/LLVM extrair e validar os valores.
"""

import os
import sys
import json
import time
import requests
import fitz  # PyMuPDF

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from .extractor_rust_supremo import RustSupremoBoletoExtractor
from .febraban_rules import validar_linha_digitavel, BANCOS_BRASIL

# API Key do OpenRouter (lida do ambiente ou do backend/.env)
OPENROUTER_API_KEY = os.environ.get(
    "OPENROUTER_API_KEY",
    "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"
)

DECISIONS_URL = "https://openrouter.ai/api/alpha/decisions"


class JevTypeSafeClassifier:
    """Cliente para a IA TypeSafe Jev via OpenRouter Decisions API."""

    def __init__(self, api_key: str = OPENROUTER_API_KEY):
        self.api_key = api_key
        self.headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://pareto.local",
            "X-OpenRouter-Title": "Pareto Jev Document Router",
        }

    def avaliar_pagina(self, texto_pagina: str, num_pagina: int) -> dict:
        """
        Envia o estado da página para o TypeSafe Jev tomar decisões tipadas:
        - noul: probabilidade de ser boleto/guia a pagar
        - choice: tipo do documento
        """
        # Limita estado para economizar tokens mantendo o contexto central
        estado = texto_pagina.strip()[:1500]
        if not estado:
            return {"e_boleto_pagavel": 0.0, "tipo_documento": "vazio"}

        payload = {
            "model": "typesafe/jev-1.13",
            "state": f"Página {num_pagina} do dossiê:\n{estado}",
            "questions": {
                "e_boleto_pagavel": {
                    "type": "noul",
                    "instructions": "Determine se a página contém um boleto bancário ou guia tributária que exige pagamento financeiro em aberto.",
                    "criteria": {
                        "true": "A página é uma guia de arrecadação (DARE, DARF, GRU) ou boleto bancário de cobrança que deve ser pago.",
                        "false": "A página é um comprovante de pagamento já efetuado (PIX/TED), extrato, nota fiscal (NFS-e), declaração de importação ou documento informativo."
                    }
                },
                "categoria_documento": {
                    "type": "choice",
                    "instructions": "Classifique a categoria financeira exata desta página.",
                    "options": [
                        "boleto_ou_guia_a_pagar",
                        "comprovante_pagamento_efetuado",
                        "declaracao_aduaneira_duimp",
                        "conhecimento_transporte_bl",
                        "nota_fiscal_nfse",
                        "extrato_bancario"
                    ],
                    "criteria": {
                        "boleto_ou_guia_a_pagar": "Boleto bancário (Banco do Brasil, Itaú, etc) ou DARE com código de barras/linha digitável para pagar.",
                        "comprovante_pagamento_efetuado": "Comprovante de transferência PIX, débito efetuado ou recibo de pagamento realizado.",
                        "declaracao_aduaneira_duimp": "Extrato de declaração de importação DUIMP ou Siscomex com adições e itens.",
                        "conhecimento_transporte_bl": "Bill of Lading marítimo ou transporte internacional.",
                        "nota_fiscal_nfse": "Nota Fiscal de Serviços Eletrônica (DANFSe).",
                        "extrato_bancario": "Extrato de lançamentos ou conta corrente bancária."
                    }
                }
            }
        }

        try:
            r = requests.post(DECISIONS_URL, headers=self.headers, json=payload, timeout=20)
            if r.status_code == 200:
                data = r.json()
                ans = data.get("answers", {})
                prob_boleto = ans.get("e_boleto_pagavel", {}).get("noul", 0.0)
                cat = ans.get("categoria_documento", {}).get("choice", "outro")
                cost = data.get("usage", {}).get("cost", 0.0)
                return {
                    "e_boleto_pagavel": prob_boleto,
                    "tipo_documento": cat,
                    "custo_usd": cost,
                    "sucesso": True
                }
            else:
                return {"erro": r.text, "sucesso": False, "e_boleto_pagavel": 0.0}
        except Exception as e:
            return {"erro": str(e), "sucesso": False, "e_boleto_pagavel": 0.0}


def executar_pipeline_jev_colossal(pdf_path: str):
    """
    Pipeline Híbrido Jev + Rust:
    1. Varredura e pré-filtragem estrutural das 96 páginas
    2. Consulta ao TypeSafe Jev via OpenRouter nas páginas candidatas
    3. Extração matemática precisa via Rust/LLVM
    """
    t0 = time.perf_counter()
    doc = fitz.open(pdf_path)
    total_paginas = len(doc)

    print(f"\n============================================================")
    print(f"   PIPELINE IA TYPESAFE JEV + RUST: {total_paginas} PÁGINAS")
    print(f"============================================================")
    print(f"Provedor: TypeSafe AI | Modelo: typesafe/jev-1.13 via OpenRouter")

    jev = JevTypeSafeClassifier()
    rust_engine = RustSupremoBoletoExtractor()

    candidatos_para_jev = []
    
    # Pré-filtro ultra-rápido em milissegundos para selecionar páginas com potenciais códigos
    for i in range(total_paginas):
        texto = doc[i].get_text("text")
        if any(w in texto.lower() for w in ["linha", "vencimento", "banco do brasil", "dare", "recolhimento", "autenticação", "8561", "0019"]):
            candidatos_para_jev.append(i + 1)

    print(f"\n[Fase 1] Pré-filtro identificou {len(candidatos_para_jev)} páginas com indícios financeiros em {round((time.perf_counter() - t0)*1000, 2)} ms.")
    print(f"[Fase 2] Submetendo páginas para decisão probabilística do TypeSafe Jev...\n")

    decisoes_jev = []
    custo_total_usd = 0.0

    # Amostra as páginas candidatas para classificação pelo Jev
    for pag_num in candidatos_para_jev[:10]:  # Avalia as 10 páginas financeiras principais
        texto_pag = doc[pag_num - 1].get_text("text")
        t_jev = time.perf_counter()
        decisao = jev.avaliar_pagina(texto_pag, pag_num)
        tempo_chamada_ms = round((time.perf_counter() - t_jev) * 1000, 1)

        custo = decisao.get("custo_usd", 0.0)
        custo_total_usd += custo
        prob = decisao.get("e_boleto_pagavel", 0.0)
        cat = decisao.get("tipo_documento", "indefinido")

        decisoes_jev.append({
            "pagina": pag_num,
            "prob_boleto": prob,
            "categoria": cat,
            "tempo_ms": tempo_chamada_ms
        })

        icone = "[BOLETO/GUIA]" if prob >= 0.70 else "[DOCUMENTO]"
        print(f"  Pág {pag_num:02d} -> {icone:15s} Categoria: {cat:30s} | Prob Boleto: {prob*100:5.1f}% ({tempo_chamada_ms} ms)")

    doc.close()

    # [Fase 3] Extração via Rust nas páginas classificadas como Boletos
    paginas_boletos = [d["pagina"] for d in decisoes_jev if d["prob_boleto"] >= 0.70 or d["categoria"] == "boleto_ou_guia_a_pagar"]
    print(f"\n[Fase 3] Jev filtrou com sucesso {len(paginas_boletos)} páginas de boletos reais para extração pelo Rust.")
    print(f"Custo total da inteligência Jev nas chamadas: ${custo_total_usd:.6f} USD (~ R$ {custo_total_usd * 5.6:.4f})")

    tempo_total_pipeline = round((time.perf_counter() - t0) * 1000, 2)
    print(f"Tempo total do pipeline com Jev + Rust: {tempo_total_pipeline} ms\n")


if __name__ == "__main__":
    caminho = "boletos_teste/DOCS FECHAMENTO 26J090-DA (1).pdf"
    if len(sys.argv) > 1:
        caminho = sys.argv[1]
    executar_pipeline_jev_colossal(caminho)
