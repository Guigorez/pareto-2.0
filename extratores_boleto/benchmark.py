"""
SCRIPT DE BENCHMARK COMPARATIVO DE EXTRATORES DE BOLETOS
--------------------------------------------------------
Compara os 3 extratores nos critérios solicitados:
1. Maior Velocidade (ms)
2. Melhor Desempenho / Acurácia (validação FEBRABAN e precisão matemática)
3. Maior Versatilidade (tolerância a variações de template e riqueza de metadados)
"""

import sys
import os
import json
import time
from typing import List, Dict, Any

# Garante compatibilidade UTF-8 no terminal Windows
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from extratores_boleto.extractor_1_fast_text import FastTextBoletoExtractor
from extratores_boleto.extractor_2_barcode_vision import BarcodeVisionBoletoExtractor
from extratores_boleto.extractor_3_hybrid_layout import HybridLayoutBoletoExtractor
from extratores_boleto.extractor_rust_native import RustNativeBoletoExtractor
from extratores_boleto.extractor_supremo import SupremoBoletoExtractor
from extratores_boleto.extractor_rust_supremo import RustSupremoBoletoExtractor


def executar_benchmark(pdf_paths: List[str]) -> Dict[str, Any]:
    extratores = [
        ("1. Fast Text & Regex", FastTextBoletoExtractor()),
        ("2. Barcode Vision (ITF)", BarcodeVisionBoletoExtractor()),
        ("3. Hybrid Spatial Layout", HybridLayoutBoletoExtractor()),
        ("4. RUST Architecture (LLVM)", RustNativeBoletoExtractor()),
        ("5. Python SUPREMO", SupremoBoletoExtractor()),
        ("6. RUST SUPREMO (Titã)", RustSupremoBoletoExtractor()),
    ]

    relatorio_geral = {
        "arquivos_testados": len(pdf_paths),
        "resultados_por_arquivo": [],
        "metricas_consolidadas": {}
    }

    for path in pdf_paths:
        if not os.path.exists(path):
            print(f"[AVISO] Arquivo não encontrado: {path}")
            continue

        nome_arquivo = os.path.basename(path)
        item_arquivo = {
            "arquivo": nome_arquivo,
            "caminho": path,
            "tamanho_kb": round(os.path.getsize(path) / 1024, 2),
            "execucoes": {}
        }

        print(f"\n" + "=" * 60)
        print(f"Testando Boleto: {nome_arquivo} ({item_arquivo['tamanho_kb']} KB)")
        print("=" * 60)

        for nome_extrator, extrator in extratores:
            res = extrator.extract(path)
            item_arquivo["execucoes"][nome_extrator] = res

            status_simbolo = "[SUCESSO]" if res.get("sucesso") else "[FALHA]"
            print(f"\n-> {nome_extrator}: {status_simbolo} em {res.get('tempo_ms')} ms")
            if res.get("sucesso"):
                print(f"   Banco: {res.get('banco')} ({res.get('banco_nome')})")
                print(f"   Linha: {res.get('linha_digitavel')}")
                print(f"   Valor: R$ {res.get('valor')}")
                print(f"   Vencimento: {res.get('vencimento')}")
                if res.get("beneficiario"):
                    print(f"   Beneficiário: {res.get('beneficiario')}")
                if res.get("pagador"):
                    print(f"   Pagador: {res.get('pagador')}")
            else:
                print(f"   Detalhes: {res.get('erro') or res.get('detalhes')}")

        relatorio_geral["resultados_por_arquivo"].append(item_arquivo)

    # Consolidação das Métricas
    print("\n\n" + "#" * 60)
    print("           RELATÓRIO COMPARATIVO CONSOLIDADO")
    print("#" * 60)

    for nome_extrator, _ in extratores:
        tempos = []
        sucessos = 0
        total_campos_extraidos = 0
        total = len(relatorio_geral["resultados_por_arquivo"])

        for item in relatorio_geral["resultados_por_arquivo"]:
            res = item["execucoes"].get(nome_extrator, {})
            if res:
                tempos.append(res.get("tempo_ms", 0.0))
                if res.get("sucesso"):
                    sucessos += 1
                # Conta campos preenchidos
                for campo in ["linha_digitavel", "codigo_barras", "banco", "valor", "vencimento", "beneficiario", "pagador", "nosso_numero"]:
                    if res.get(campo) is not None:
                        total_campos_extraidos += 1

        tempo_medio = round(sum(tempos) / len(tempos), 2) if tempos else 0.0
        taxa_sucesso = round((sucessos / total) * 100, 1) if total > 0 else 0.0
        media_campos = round(total_campos_extraidos / total, 1) if total > 0 else 0.0

        relatorio_geral["metricas_consolidadas"][nome_extrator] = {
            "tempo_medio_ms": tempo_medio,
            "taxa_sucesso_pct": taxa_sucesso,
            "media_campos_extraidos": media_campos
        }

        print(f"\n{nome_extrator}:")
        print(f"  - Tempo Médio: {tempo_medio} ms")
        print(f"  - Taxa de Sucesso: {taxa_sucesso}% ({sucessos}/{total})")
        print(f"  - Média de Campos Extraídos por Boleto: {media_campos}")

    return relatorio_geral


if __name__ == "__main__":
    if len(sys.argv) > 1:
        arquivos = sys.argv[1:]
    else:
        # Busca pasta padrao se nao passado argumento
        pasta_padrao = "boletos_teste"
        if os.path.exists(pasta_padrao):
            arquivos = [
                os.path.join(pasta_padrao, f)
                for f in os.listdir(pasta_padrao)
                if f.lower().endswith(".pdf")
            ]
        else:
            arquivos = []

    if not arquivos:
        print("Uso: python -m extratores_boleto.benchmark caminho/para/boleto1.pdf boleto2.pdf boleto3.pdf")
        print("Ou crie a pasta 'boletos_teste/' com os 3 PDFs e execute novamente.")
    else:
        executar_benchmark(arquivos)
