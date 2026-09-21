"""
EXTRATOR 3: Hybrid Positional & Spatial Layout Engine
------------------------------------------------------
FOCO: Máxima versatilidade e completude de dados (Template Agnostic).
Não depende de o PDF ter a ordem de texto padronizada nem de expressões regulares
lineares simples que quebram quando um banco muda a disposição das colunas.

Utiliza análise geométrica de proximidade espacial (Bounding Boxes / Bounding Rectangles):
- Mapeia as coordenadas (x0, y0, x1, y1) dos rótulos fundamentais
  ("Vencimento", "Valor do Documento", "Beneficiário/Cedente", "Pagador/Sacado", "Nosso Número").
- Busca o valor correspondente no espaço físico imediatamente adjacente (abaixo ou à direita).
- Cruza com a validação matemática FEBRABAN para reconciliação automática de integridade.
"""

import time
import re
from typing import Dict, Any, List, Tuple, Optional
import fitz  # PyMuPDF

try:
    import pdfplumber
    HAS_PDFPLUMBER = True
except ImportError:
    HAS_PDFPLUMBER = False

from .febraban_rules import (
    validar_linha_digitavel,
    barcode_para_linha_digitavel,
    linha_digitavel_para_barcode,
    BANCOS_BRASIL
)


class HybridLayoutBoletoExtractor:
    """
    Extrator Híbrido com Análise Espacial de Bounding Boxes.
    Independente de templates específicos de bancos.
    """

    # Rótulos canônicos procurados espacialmente
    LABELS_MAP = {
        "vencimento": [
            "vencimento", "vcto", "data de vencimento"
        ],
        "valor": [
            "valor do documento", "valor documento", "(=) valor do documento",
            "valor cobrado", "total a pagar", "valor (r$)"
        ],
        "beneficiario": [
            "beneficiário", "beneficiario", "beneficiário final", "cedente",
            "nome do beneficiário", "razão social"
        ],
        "pagador": [
            "pagador", "sacado", "nome do pagador", "pagador / avalista"
        ],
        "nosso_numero": [
            "nosso número", "nosso numero", "identificação do título"
        ],
        "agencia_codigo": [
            "agência/código beneficiário", "agencia/codigo beneficiario",
            "agência / código do beneficiário", "agência/cód. beneficiário"
        ]
    }

    RE_DATA = re.compile(r"\b([0-3]?\d[/\-.][0-1]?\d[/\-.][12]\d{3})\b")
    RE_VALOR_NUM = re.compile(r"R?\$?\s*([0-9]{1,3}(?:\.[0-9]{3})*,[0-9]{2})\b")
    RE_CNPJ_CPF = re.compile(r"(\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2})")

    def _extrair_blocos_espaciais(self, page: fitz.Page) -> List[Dict[str, Any]]:
        """Extrai todos os blocos de texto da página com suas coordenadas exatas (x0, y0, x1, y1)."""
        blocos_raw = page.get_text("blocks")
        blocos = []
        for b in blocos_raw:
            # b: (x0, y0, x1, y1, text, block_no, block_type)
            if b[6] == 0:  # Tipo 0 é bloco de texto
                texto = b[4].strip()
                if texto:
                    blocos.append({
                        "bbox": (b[0], b[1], b[2], b[3]),
                        "x0": b[0],
                        "y0": b[1],
                        "x1": b[2],
                        "y1": b[3],
                        "texto": texto,
                        "linhas": [l.strip() for l in texto.split("\n") if l.strip()]
                    })
        return blocos

    def _buscar_vizinho_espacial(
        self,
        label_bbox: Tuple[float, float, float, float],
        candidatos: List[Dict[str, Any]],
        direcao: str = "abaixo_ou_direita",
        max_dist_y: float = 60.0,
        max_dist_x: float = 250.0
    ) -> Optional[str]:
        """
        Encontra o texto do bloco espacialmente posicionado logo abaixo ou
        à direita do retângulo do rótulo encontrado.
        """
        lx0, ly0, lx1, ly1 = label_bbox
        melhor_candidato = None
        menor_distancia = 999999.0

        for c in candidatos:
            cx0, cy0, cx1, cy1 = c["bbox"]
            if c["bbox"] == label_bbox:
                continue

            # Caso 1: Bloco logo abaixo (mesma coluna / X overlap)
            # cy0 deve estar abaixo de ly1
            delta_y_abaixo = cy0 - ly1
            x_overlap = min(lx1, cx1) - max(lx0, cx0)

            if 0 <= delta_y_abaixo <= max_dist_y and (x_overlap > -30 or abs(cx0 - lx0) < 60):
                dist = delta_y_abaixo + abs(cx0 - lx0) * 0.2
                if dist < menor_distancia:
                    menor_distancia = dist
                    melhor_candidato = c["texto"]

            # Caso 2: Bloco à direita (mesma linha / Y overlap)
            # cx0 deve estar à direita de lx1
            delta_x_direita = cx0 - lx1
            y_overlap = min(ly1, cy1) - max(ly0, cy0)

            if 0 <= delta_x_direita <= max_dist_x and (y_overlap > 0 or abs(cy0 - ly0) < 15):
                dist = delta_x_direita * 0.5 + abs(cy0 - ly0)
                if dist < menor_distancia:
                    menor_distancia = dist
                    melhor_candidato = c["texto"]

        return melhor_candidato

    def extract(self, pdf_path: str) -> Dict[str, Any]:
        t_inicio = time.perf_counter()

        resultado = {
            "extrator": "3. Hybrid Positional & Spatial Layout Engine",
            "sucesso": False,
            "tempo_ms": 0.0,
            "linha_digitavel": None,
            "codigo_barras": None,
            "banco": None,
            "banco_nome": None,
            "valor": None,
            "vencimento": None,
            "beneficiario": None,
            "beneficiario_cnpj": None,
            "pagador": None,
            "pagador_cpf_cnpj": None,
            "nosso_numero": None,
            "agencia_codigo": None,
            "tipo_documento": None,
            "metodo_extracao": "analise_geometrica_espacial",
            "reconciliacao": {},
            "detalhes": {}
        }

        try:
            doc = fitz.open(pdf_path)
            todos_blocos = []
            texto_geral = []

            for pag_num in range(len(doc)):
                pag = doc[pag_num]
                blocos_pag = self._extrair_blocos_espaciais(pag)
                todos_blocos.extend(blocos_pag)
                texto_geral.append(pag.get_text("text"))

            doc.close()
            texto_unificado = "\n".join(texto_geral)

            # Se o PDF for 100% imagem escaneada (sem texto), aciona fallback visual do código de barras
            if not texto_unificado.strip():
                from .extractor_2_barcode_vision import BarcodeVisionBoletoExtractor
                res_visual = BarcodeVisionBoletoExtractor().extract(pdf_path)
                res_visual["extrator"] = "3. Hybrid Positional & Spatial Layout Engine (Fallback Visual)"
                res_visual["metodo_extracao"] = "fallback_visual_escaneado"
                return res_visual

            # 1. Encontrar Linha Digitável com validação FEBRABAN rigorosa
            linha_candidata = None
            
            # 1.1 Tenta regex de 47 dígitos diretamente no texto unificado
            m_linha = re.search(
                r"(\d{5}[\.\s]?\d{5}\s*[\.\s]?\s*\d{5}[\.\s]?\d{6}\s*[\.\s]?\s*\d{5}[\.\s]?\d{6}\s*[\.\s]?\s*\d\s*[\.\s]?\s*\d{14})",
                texto_unificado
            )
            if m_linha:
                val_teste = validar_linha_digitavel(m_linha.group(1).strip())
                if val_teste["valida"]:
                    linha_candidata = m_linha.group(1).strip()

            # 1.2 Tenta regex de 48 dígitos (concessionária)
            if not linha_candidata:
                m_linha_48 = re.search(
                    r"(\d{11,12}[-\s]?\d\s+\d{11,12}[-\s]?\d\s+\d{11,12}[-\s]?\d\s+\d{11,12}[-\s]?\d)",
                    texto_unificado
                )
                if m_linha_48:
                    val_teste = validar_linha_digitavel(m_linha_48.group(1).strip())
                    if val_teste["valida"]:
                        linha_candidata = m_linha_48.group(1).strip()

            # 1.3 Tenta blocos individuais se ainda não encontrou
            if not linha_candidata:
                for b in todos_blocos:
                    t_limpo = re.sub(r"[^\d]", "", b["texto"])
                    if len(t_limpo) in (44, 47, 48):
                        cand = barcode_para_linha_digitavel(t_limpo) if len(t_limpo) == 44 else b["texto"]
                        if cand:
                            val_teste = validar_linha_digitavel(cand)
                            if val_teste["valida"]:
                                linha_candidata = cand
                                break

            # 1.4 Se ainda não encontrou linha de texto, tenta decodificar código de barras
            if not linha_candidata:
                from .extractor_2_barcode_vision import BarcodeVisionBoletoExtractor
                res_bc = BarcodeVisionBoletoExtractor().extract(pdf_path)
                if res_bc.get("sucesso") and res_bc.get("linha_digitavel"):
                    linha_candidata = res_bc["linha_digitavel"]

            # Validação matemática da linha
            if linha_candidata:
                val = validar_linha_digitavel(linha_candidata)
                resultado["linha_digitavel"] = val.get("linha_digitavel")
                resultado["codigo_barras"] = val.get("codigo_barras")
                resultado["banco"] = val.get("banco")
                if resultado["banco"]:
                    resultado["banco_nome"] = BANCOS_BRASIL.get(resultado["banco"], "Banco não catalogado")
                resultado["valor"] = val.get("valor")
                resultado["vencimento"] = val.get("vencimento")
                resultado["tipo_documento"] = val.get("tipo")
                resultado["detalhes"]["febraban_valido"] = val.get("valida")
                resultado["sucesso"] = True

            # 2. Extração Espacial dos Campos Chave (Bounding Box matching)
            for b in todos_blocos:
                texto_lower = b["texto"].lower()

                # Vencimento Espacial
                if any(v in texto_lower for v in self.LABELS_MAP["vencimento"]):
                    # O valor pode estar dentro do mesmo bloco (ex: linha seguinte) ou em bloco vizinho
                    m_data = self.RE_DATA.search(b["texto"])
                    if m_data:
                        venc_spatial = m_data.group(1)
                    else:
                        vizinho = self._buscar_vizinho_espacial(b["bbox"], todos_blocos)
                        m_viz = self.RE_DATA.search(vizinho) if vizinho else None
                        venc_spatial = m_viz.group(1) if m_viz else None

                    if venc_spatial:
                        resultado["reconciliacao"]["vencimento_layout"] = venc_spatial
                        if not resultado["vencimento"]:
                            resultado["vencimento"] = venc_spatial

                # Valor do Documento Espacial
                if any(v in texto_lower for v in self.LABELS_MAP["valor"]):
                    m_val = self.RE_VALOR_NUM.search(b["texto"])
                    if m_val:
                        val_str = m_val.group(1)
                    else:
                        vizinho = self._buscar_vizinho_espacial(b["bbox"], todos_blocos)
                        m_viz = self.RE_VALOR_NUM.search(vizinho) if vizinho else None
                        val_str = m_viz.group(1) if m_viz else None

                    if val_str:
                        try:
                            val_float = float(val_str.replace(".", "").replace(",", "."))
                            resultado["reconciliacao"]["valor_layout"] = val_float
                            if not resultado["valor"]:
                                resultado["valor"] = val_float
                        except ValueError:
                            pass

                # Beneficiário Espacial
                if any(v in texto_lower for v in self.LABELS_MAP["beneficiario"]):
                    vizinho = self._buscar_vizinho_espacial(b["bbox"], todos_blocos, max_dist_y=40)
                    texto_cand = vizinho if vizinho else b["texto"]
                    # Limpa rótulo
                    for rot in self.LABELS_MAP["beneficiario"]:
                        texto_cand = re.sub(re.escape(rot), "", texto_cand, flags=re.IGNORECASE)
                    
                    linhas_cand = [l.strip("-: ") for l in texto_cand.split("\n") if len(l.strip("-: ")) > 3]
                    if linhas_cand and not resultado["beneficiario"]:
                        resultado["beneficiario"] = linhas_cand[0]
                        # Procura CNPJ associado
                        m_cnpj = self.RE_CNPJ_CPF.search(texto_cand)
                        if m_cnpj:
                            resultado["beneficiario_cnpj"] = m_cnpj.group(1)

                # Pagador Espacial
                if any(v in texto_lower for v in self.LABELS_MAP["pagador"]):
                    vizinho = self._buscar_vizinho_espacial(b["bbox"], todos_blocos, max_dist_y=40)
                    texto_cand = vizinho if vizinho else b["texto"]
                    for rot in self.LABELS_MAP["pagador"]:
                        texto_cand = re.sub(re.escape(rot), "", texto_cand, flags=re.IGNORECASE)
                    linhas_cand = [l.strip("-: ") for l in texto_cand.split("\n") if len(l.strip("-: ")) > 3]
                    if linhas_cand and not resultado["pagador"]:
                        resultado["pagador"] = linhas_cand[0]
                        m_cpf = self.RE_CNPJ_CPF.search(texto_cand)
                        if m_cpf:
                            resultado["pagador_cpf_cnpj"] = m_cpf.group(1)

                # Nosso Número Espacial
                if any(v in texto_lower for v in self.LABELS_MAP["nosso_numero"]):
                    vizinho = self._buscar_vizinho_espacial(b["bbox"], todos_blocos, max_dist_y=35)
                    texto_cand = vizinho if vizinho else b["texto"]
                    m_nn = re.search(r"([0-9\/\-\.]{5,25})", texto_cand)
                    if m_nn and not resultado["nosso_numero"]:
                        resultado["nosso_numero"] = m_nn.group(1).strip()

            # 3. Fallback com pdfplumber para tabelas estruturadas (se campos cruciais faltarem)
            if HAS_PDFPLUMBER and (not resultado["beneficiario"] or not resultado["pagador"]):
                try:
                    with pdfplumber.open(pdf_path) as pdf:
                        for p in pdf.pages:
                            tabelas = p.extract_tables()
                            for tab in tabelas:
                                for linha in tab:
                                    for celula in linha:
                                        if not celula:
                                            continue
                                        cel_low = celula.lower()
                                        if not resultado["beneficiario"] and any(b in cel_low for b in self.LABELS_MAP["beneficiario"]):
                                            resultado["beneficiario"] = celula.split("\n")[-1].strip()
                                        if not resultado["pagador"] and any(p_ in cel_low for p_ in self.LABELS_MAP["pagador"]):
                                            resultado["pagador"] = celula.split("\n")[-1].strip()
                except Exception:
                    pass

            # Reconciliação: se o valor matemático bate com o valor do layout espacial
            if resultado["valor"] and "valor_layout" in resultado["reconciliacao"]:
                dif = abs(resultado["valor"] - resultado["reconciliacao"]["valor_layout"])
                resultado["reconciliacao"]["valor_reconciliado"] = (dif < 0.01)

            if resultado["vencimento"] and "vencimento_layout" in resultado["reconciliacao"]:
                resultado["reconciliacao"]["vencimento_reconciliado"] = (
                    resultado["vencimento"] == resultado["reconciliacao"]["vencimento_layout"]
                )

        except Exception as e:
            resultado["erro"] = str(e)
            resultado["sucesso"] = False

        resultado["tempo_ms"] = round((time.perf_counter() - t_inicio) * 1000, 2)
        return resultado
