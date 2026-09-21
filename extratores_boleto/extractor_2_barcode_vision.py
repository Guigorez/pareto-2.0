"""
EXTRATOR 2: Barcode Vision & Image Decoder Engine (ZXing-C++ & PyMuPDF)
------------------------------------------------------------------------
FOCO: Independência total de templates visuais e máxima fidelidade de dados.
Ao invés de tentar deduzir campos de texto em layouts variados, localiza e decodifica
diretamente o Código de Barras FEBRABAN (Padrão Interleaved 2 of 5 / ITF / 44 dígitos).
A partir do código de barras, deriva a linha digitável (47 dígitos), vencimento,
valor e banco emissor com 100% de precisão matemática.
"""

import time
import io
import re
from typing import Dict, Any, Optional
import fitz  # PyMuPDF
from PIL import Image

from .febraban_rules import (
    barcode_para_linha_digitavel,
    validar_linha_digitavel,
    BANCOS_BRASIL
)

# Motor moderno de alta performance: ZXing C++
try:
    import zxingcpp
    HAS_ZXING = True
except ImportError:
    HAS_ZXING = False

# Fallback pyzbar
try:
    from pyzbar.pyzbar import decode as zbar_decode, ZBarSymbol
    HAS_PYZBAR = True
except Exception:
    HAS_PYZBAR = False


class BarcodeVisionBoletoExtractor:
    """
    Extrator baseado em visão computacional e decodificação direta de código de barras.
    Renderiza o PDF em imagem ou extrai imagens embutidas e decodifica códigos ITF (Interleaved 2 of 5).
    """

    def __init__(self):
        self.has_zxing = HAS_ZXING
        self.has_pyzbar = HAS_PYZBAR

    def _decodificar_imagem(self, img_pil: Image.Image) -> Optional[str]:
        """Tenta encontrar e decodificar código de barras ITF na imagem PIL."""
        
        # 1. Tentativa prioritária com ZXing-C++ (ultra rápido e robusto)
        if self.has_zxing:
            try:
                # Busca em formatos ITF, ITF-14 e Code128
                formatos = zxingcpp.BarcodeFormat.ITF | zxingcpp.BarcodeFormat.Code128
                resultados = zxingcpp.read_barcodes(img_pil, formats=formatos)
                for res in resultados:
                    texto = res.text.strip()
                    if len(texto) == 44 and texto.isdigit():
                        return texto
                    # Concessionária às vezes tem 44 ou 48
                    if len(texto) in (44, 48) and texto.isdigit():
                        return texto
            except Exception:
                pass

            # Tentativa com corte na metade inferior da página (onde o código de barras fica)
            try:
                w, h = img_pil.size
                corte_inferior = img_pil.crop((0, int(h * 0.55), w, h))
                formatos = zxingcpp.BarcodeFormat.ITF | zxingcpp.BarcodeFormat.Code128
                resultados = zxingcpp.read_barcodes(corte_inferior, formats=formatos)
                for res in resultados:
                    texto = res.text.strip()
                    if len(texto) == 44 and texto.isdigit():
                        return texto
            except Exception:
                pass

        # 2. Tentativa com pyzbar (se disponível)
        if self.has_pyzbar:
            try:
                codigos = zbar_decode(img_pil, symbols=[ZBarSymbol.I25, ZBarSymbol.CODE128])
                for cod in codigos:
                    dado = cod.data.decode("utf-8", errors="ignore").strip()
                    if len(dado) == 44 and dado.isdigit():
                        return dado
            except Exception:
                pass

        return None

    def extract(self, pdf_path: str) -> Dict[str, Any]:
        t_inicio = time.perf_counter()

        resultado = {
            "extrator": "2. Barcode Vision & Image Decoder (ZXing-C++)",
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
            "tipo_documento": None,
            "metodo_extracao": "codigo_de_barras_itf",
            "motores": {
                "zxingcpp": self.has_zxing,
                "pyzbar": self.has_pyzbar
            },
            "detalhes": {}
        }

        try:
            doc = fitz.open(pdf_path)
            barcode_encontrado = None

            # Estratégia A: Renderizar a página em alta definição para leitura de barras
            # Testa primeiro zoom 2.0 (rápido); se não encontrar, tenta zoom 3.0 (alta densidade)
            for pag_num in range(len(doc)):
                pagina = doc[pag_num]
                
                for zoom in [2.0, 3.0]:
                    mat = fitz.Matrix(zoom, zoom)
                    pix = pagina.get_pixmap(matrix=mat)
                    img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)

                    barcode_encontrado = self._decodificar_imagem(img)
                    if barcode_encontrado:
                        break

                if barcode_encontrado:
                    break

                # Estratégia B: Verificar imagens embutidas individualmente no PDF
                for img_info in pagina.get_images(full=True):
                    xref = img_info[0]
                    base_img = doc.extract_image(xref)
                    img_bytes = base_img["image"]
                    img_pil = Image.open(io.BytesIO(img_bytes))
                    barcode_encontrado = self._decodificar_imagem(img_pil)
                    if barcode_encontrado:
                        break
                
                if barcode_encontrado:
                    break

            doc.close()

            # Se encontrou o código de barras, faz a dedução matemática dos dados FEBRABAN
            if barcode_encontrado:
                resultado["codigo_barras"] = barcode_encontrado
                linha_calc = barcode_para_linha_digitavel(barcode_encontrado)
                resultado["linha_digitavel"] = linha_calc

                if linha_calc:
                    validacao = validar_linha_digitavel(linha_calc)
                    resultado["banco"] = validacao.get("banco")
                    if resultado["banco"]:
                        resultado["banco_nome"] = BANCOS_BRASIL.get(resultado["banco"], "Banco não catalogado")
                    resultado["valor"] = validacao.get("valor")
                    resultado["vencimento"] = validacao.get("vencimento")
                    resultado["tipo_documento"] = validacao.get("tipo")
                    resultado["detalhes"]["febraban_valido"] = validacao.get("valida")
                    resultado["sucesso"] = True
            else:
                resultado["detalhes"]["aviso"] = (
                    "Código de barras não decodificado visualmente na resolução testada."
                )

        except Exception as e:
            resultado["erro"] = str(e)
            resultado["sucesso"] = False

        resultado["tempo_ms"] = round((time.perf_counter() - t_inicio) * 1000, 2)
        return resultado
