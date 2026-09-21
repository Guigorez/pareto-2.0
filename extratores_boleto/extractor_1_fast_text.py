"""
EXTRATOR 1: Ultra-Fast Text & Regex Engine (PyMuPDF / fitz)
------------------------------------------------------------
FOCO: Máxima velocidade de execução e baixo consumo de memória.
Ideal para processamento em lote (milhares de boletos/min) onde os PDFs possuem camada vetorial de texto.
"""

import time
import re
from typing import Dict, Any, Optional
import fitz  # PyMuPDF

from .febraban_rules import (
    validar_linha_digitavel,
    barcode_para_linha_digitavel,
    BANCOS_BRASIL
)


class FastTextBoletoExtractor:
    """
    Extrator de boletos de alta performance focado em velocidade bruta.
    Lê a árvore de texto vetorial do PDF via PyMuPDF e aplica regex otimizada
    com validação de checksum FEBRABAN.
    """

    # Regex para linha digitável de título bancário (47 dígitos)
    RE_LINHA_47 = re.compile(
        r"(\d{5}[\.\s]?\d{5}\s*[\.\s]?\s*\d{5}[\.\s]?\d{6}\s*[\.\s]?\s*\d{5}[\.\s]?\d{6}\s*[\.\s]?\s*\d\s*[\.\s]?\s*\d{14})",
        re.MULTILINE
    )

    # Regex para linha digitável de concessionária / arrecadação (48 dígitos)
    RE_LINHA_48 = re.compile(
        r"(\d{11,12}[-\s]?\d\s+\d{11,12}[-\s]?\d\s+\d{11,12}[-\s]?\d\s+\d{11,12}[-\s]?\d)",
        re.MULTILINE
    )

    # Regex para sequência direta de dígitos (44, 47 ou 48 números sem pontuação)
    RE_NUMEROS_PUROS = re.compile(r"\b(\d{44}|\d{47}|\d{48})\b")

    # Regex para campos contextuais do boleto
    RE_VENCIMENTO = re.compile(
        r"(?:vencimento|vcto|data\s+de\s+vencimento)[\s:]*([0-3]?\d[/\-.][0-1]?\d[/\-.][12]\d{3})",
        re.IGNORECASE
    )
    RE_VALOR = re.compile(
        r"(?:valor\s*(?:do\s*documento)?|valor\s*cobrado|total\s*(?:a\s*pagar)?)[\s:]*R?\$?\s*([0-9]{1,3}(?:\.[0-9]{3})*,[0-9]{2})",
        re.IGNORECASE
    )
    RE_BENEFICIARIO = re.compile(
        r"(?:benefici[aá]rio(?:\s*final)?|cedente|raz[aã]o\s*social)[\s:]*([A-Za-z0-9\.\,\-\s]{4,60}?)(?=\s*(?:cpf|cnpj|ag[eê]ncia|endere[cç]o|sacador|\n|$))",
        re.IGNORECASE
    )
    RE_PAGADOR = re.compile(
        r"(?:pagador|sacado|cliente)[\s:]*([A-Za-z0-9\.\,\-\s]{4,60}?)(?=\s*(?:cpf|cnpj|endere[cç]o|bairro|\n|$))",
        re.IGNORECASE
    )
    RE_CNPJ_CPF = re.compile(
        r"(\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2})",
    )
    RE_NOSSO_NUMERO = re.compile(
        r"(?:nosso\s*n[uú]mero)[\s:]*([0-9\/\-\.]+)",
        re.IGNORECASE
    )

    def extract(self, pdf_path: str) -> Dict[str, Any]:
        t_inicio = time.perf_counter()

        resultado = {
            "extrator": "1. Fast Text & Regex (PyMuPDF)",
            "sucesso": False,
            "tempo_ms": 0.0,
            "linha_digitavel": None,
            "codigo_barras": None,
            "banco": None,
            "banco_nome": None,
            "valor": None,
            "vencimento": None,
            "beneficiario": None,
            "pagador": None,
            "cnpj_cpf_encontrados": [],
            "nosso_numero": None,
            "tipo_documento": None,
            "metodo_extracao": "texto_vetorial",
            "detalhes": {}
        }

        try:
            doc = fitz.open(pdf_path)
            texto_completo = []
            for pagina in doc:
                texto_completo.append(pagina.get_text("text"))
            doc.close()

            texto_unificado = "\n".join(texto_completo)

            # Verifica se o PDF é uma imagem pura escaneada
            if not texto_unificado.strip():
                resultado["erro"] = "PDF escaneado/imagem sem camada de texto vetorial (requer OCR ou decodificador visual de código de barras)"
                resultado["detalhes"]["tipo_pdf"] = "raster_scanned"
                resultado["tempo_ms"] = round((time.perf_counter() - t_inicio) * 1000, 2)
                return resultado

            # 1. Procura Linha Digitável (47 dígitos de boleto bancário)
            linha_candidata = None
            match_47 = self.RE_LINHA_47.search(texto_unificado)
            if match_47:
                linha_candidata = match_47.group(1).strip()
            else:
                # 2. Procura Linha Digitável de concessionária (48 dígitos)
                match_48 = self.RE_LINHA_48.search(texto_unificado)
                if match_48:
                    linha_candidata = match_48.group(1).strip()
                else:
                    # 3. Procura sequência pura de números
                    for num_match in self.RE_NUMEROS_PUROS.finditer(texto_unificado):
                        candidato = num_match.group(1)
                        if len(candidato) in (47, 48):
                            linha_candidata = candidato
                            break
                        elif len(candidato) == 44:
                            # Converte barcode de 44 dígitos para linha digitável
                            linha_conv = barcode_para_linha_digitavel(candidato)
                            if linha_conv:
                                linha_candidata = linha_conv
                                break

            # Se encontrou linha, valida matematicamente com regras FEBRABAN
            if linha_candidata:
                validacao = validar_linha_digitavel(linha_candidata)
                resultado["linha_digitavel"] = validacao.get("linha_digitavel")
                resultado["codigo_barras"] = validacao.get("codigo_barras")
                resultado["tipo_documento"] = validacao.get("tipo")
                resultado["banco"] = validacao.get("banco")
                if resultado["banco"]:
                    resultado["banco_nome"] = BANCOS_BRASIL.get(resultado["banco"], "Banco não catalogado")
                resultado["valor"] = validacao.get("valor")
                resultado["vencimento"] = validacao.get("vencimento")
                resultado["detalhes"]["febraban_valido"] = validacao.get("valida")
                resultado["detalhes"]["febraban_erro"] = validacao.get("erro")
                resultado["sucesso"] = True

            # 4. Extração de Campos Auxiliares via Regex Contextual
            # Vencimento (fallback ou confirmação)
            if not resultado["vencimento"]:
                m_venc = self.RE_VENCIMENTO.search(texto_unificado)
                if m_venc:
                    resultado["vencimento"] = m_venc.group(1).strip()

            # Valor (fallback ou confirmação)
            if not resultado["valor"]:
                m_val = self.RE_VALOR.search(texto_unificado)
                if m_val:
                    val_limpo = m_val.group(1).replace(".", "").replace(",", ".")
                    try:
                        resultado["valor"] = float(val_limpo)
                    except ValueError:
                        pass

            # Beneficiário
            m_ben = self.RE_BENEFICIARIO.search(texto_unificado)
            if m_ben:
                ben_str = m_ben.group(1).strip().strip("-: ")
                if len(ben_str) > 3:
                    resultado["beneficiario"] = ben_str

            # Pagador
            m_pag = self.RE_PAGADOR.search(texto_unificado)
            if m_pag:
                pag_str = m_pag.group(1).strip().strip("-: ")
                if len(pag_str) > 3:
                    resultado["pagador"] = pag_str

            # CNPJ / CPF
            cnpjs = list(set(self.RE_CNPJ_CPF.findall(texto_unificado)))
            resultado["cnpj_cpf_encontrados"] = cnpjs

            # Nosso Número
            m_nn = self.RE_NOSSO_NUMERO.search(texto_unificado)
            if m_nn:
                resultado["nosso_numero"] = m_nn.group(1).strip()

        except Exception as e:
            resultado["erro"] = str(e)
            resultado["sucesso"] = False

        resultado["tempo_ms"] = round((time.perf_counter() - t_inicio) * 1000, 2)
        return resultado
