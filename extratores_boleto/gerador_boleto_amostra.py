"""
Script para gerar um PDF de boleto sintético de demonstração para testes,
com código de barras ITF (Interleaved 2 of 5) real decodificável.
"""

import os
import io
import fitz  # PyMuPDF
from PIL import Image, ImageDraw

ITF_PATTERNS = {
    '0': 'NNWWN', '1': 'WNNNW', '2': 'NWNNW', '3': 'WWNNN', '4': 'NNWNW',
    '5': 'WNWNN', '6': 'NWWNN', '7': 'NNNWW', '8': 'WNNWN', '9': 'NWNWN'
}


def gerar_imagem_itf(code: str) -> bytes:
    """Gera bytes PNG de um código de barras Interleaved 2 of 5 real."""
    narrow = 2
    wide = 5
    height = 65
    
    # Start: bar, space, bar, space
    elements = [(True, narrow), (False, narrow), (True, narrow), (False, narrow)]
    for i in range(0, len(code), 2):
        p_bar = ITF_PATTERNS[code[i]]
        p_space = ITF_PATTERNS[code[i+1]]
        for b, s in zip(p_bar, p_space):
            elements.append((True, wide if b == 'W' else narrow))
            elements.append((False, wide if s == 'W' else narrow))
            
    # Stop: wide bar, narrow space, narrow bar
    elements.extend([(True, wide), (False, narrow), (True, narrow)])
    
    total_w = sum(w for _, w in elements) + 50
    img = Image.new('RGB', (total_w, height + 20), 'white')
    draw = ImageDraw.Draw(img)
    
    x = 25
    for is_bar, w in elements:
        if is_bar:
            draw.rectangle([x, 10, x + w - 1, 10 + height], fill='black')
        x += w
        
    buf = io.BytesIO()
    img.save(buf, format='PNG')
    return buf.getvalue()


def gerar_boleto_pdf(caminho_saida: str):
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)  # Formato A4

    # Desenha bordas de boleto
    page.draw_rect(fitz.Rect(30, 30, 565, 810), color=(0.7, 0.7, 0.7), width=1)
    
    # Cabeçalho Banco
    page.draw_line(fitz.Point(30, 90), fitz.Point(565, 90), color=(0, 0, 0), width=1.5)
    page.insert_text(fitz.Point(40, 75), "ITAÚ", fontsize=20, fontname="helv", color=(0, 0, 0))
    page.insert_text(fitz.Point(140, 75), "| 341-7 |", fontsize=18, fontname="helv", color=(0, 0, 0))
    
    # Linha Digitável
    linha = "34191.09008 00000.370338 43717.370001 9 99990000012500"
    page.insert_text(fitz.Point(220, 75), linha, fontsize=12, fontname="helv", color=(0, 0, 0))

    # Tabela de Campos (Layout Tradicional de Boleto)
    # Linha 1: Local de Pagamento
    y = 120
    page.draw_line(fitz.Point(30, y), fitz.Point(565, y), color=(0.8, 0.8, 0.8), width=1)
    page.insert_text(fitz.Point(40, y - 18), "Local de Pagamento", fontsize=7, fontname="helv", color=(0.4, 0.4, 0.4))
    page.insert_text(fitz.Point(40, y - 5), "PAGÁVEL EM QUALQUER BANCO OU REDE BANCÁRIA ATÉ O VENCIMENTO", fontsize=9, fontname="helv")

    # Linha 2: Vencimento
    page.draw_line(fitz.Point(400, 90), fitz.Point(400, 240), color=(0.8, 0.8, 0.8), width=1)
    page.insert_text(fitz.Point(410, y - 18), "Vencimento", fontsize=7, fontname="helv", color=(0.4, 0.4, 0.4))
    page.insert_text(fitz.Point(410, y - 5), "21/02/2025", fontsize=11, fontname="helv")

    # Linha 3: Beneficiário
    y = 160
    page.draw_line(fitz.Point(30, y), fitz.Point(565, y), color=(0.8, 0.8, 0.8), width=1)
    page.insert_text(fitz.Point(40, y - 25), "Beneficiário", fontsize=7, fontname="helv", color=(0.4, 0.4, 0.4))
    page.insert_text(fitz.Point(40, y - 10), "PARETO SERVICOS DE TECNOLOGIA LTDA", fontsize=10, fontname="helv")
    page.insert_text(fitz.Point(40, y + 5), "CNPJ: 12.345.678/0001-90", fontsize=8, fontname="helv", color=(0.3, 0.3, 0.3))

    # Agência / Código Beneficiário
    page.insert_text(fitz.Point(410, y - 25), "Agência/Código Beneficiário", fontsize=7, fontname="helv", color=(0.4, 0.4, 0.4))
    page.insert_text(fitz.Point(410, y - 10), "1234 / 0037033-8", fontsize=10, fontname="helv")

    # Linha 4: Valor do Documento
    y = 200
    page.draw_line(fitz.Point(30, y), fitz.Point(565, y), color=(0.8, 0.8, 0.8), width=1)
    page.insert_text(fitz.Point(40, y - 18), "Nosso Número", fontsize=7, fontname="helv", color=(0.4, 0.4, 0.4))
    page.insert_text(fitz.Point(40, y - 5), "109/00000370-3", fontsize=10, fontname="helv")

    page.insert_text(fitz.Point(410, y - 18), "Valor do Documento", fontsize=7, fontname="helv", color=(0.4, 0.4, 0.4))
    page.insert_text(fitz.Point(410, y - 5), "R$ 125,00", fontsize=12, fontname="helv")

    # Linha 5: Pagador
    y = 260
    page.draw_line(fitz.Point(30, y), fitz.Point(565, y), color=(0.8, 0.8, 0.8), width=1)
    page.insert_text(fitz.Point(40, y - 15), "Pagador", fontsize=7, fontname="helv", color=(0.4, 0.4, 0.4))
    page.insert_text(fitz.Point(40, y + 5), "CLIENTE TESTE DE OPERACOES", fontsize=10, fontname="helv")
    page.insert_text(fitz.Point(40, y + 20), "CPF: 123.456.789-00", fontsize=8, fontname="helv", color=(0.3, 0.3, 0.3))
    page.insert_text(fitz.Point(40, y + 35), "AV. PAULISTA, 1000 - BELA VISTA - SAO PAULO / SP", fontsize=8, fontname="helv", color=(0.3, 0.3, 0.3))

    # Inserção do Código de Barras ITF real
    code_44 = "34199999900000125001090000000370334371737000"
    itf_png_bytes = gerar_imagem_itf(code_44)
    rect_barcode = fitz.Rect(40, 330, 480, 410)
    page.insert_image(rect_barcode, stream=itf_png_bytes)

    os.makedirs(os.path.dirname(caminho_saida), exist_ok=True)
    doc.save(caminho_saida)
    doc.close()
    print(f"Boleto sintético gerado com sucesso em: {caminho_saida}")


if __name__ == "__main__":
    gerar_boleto_pdf("boletos_teste/boleto_amostra_itau.pdf")
