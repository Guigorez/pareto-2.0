"""
Motor Nativo em Rust de Alta Performance (Zero-GC, Sub-milissegundo).
Provê aceleração nativa em nível de CPU para:
- Extração e validação de boletos FEBRABAN
- Extração de Fechamento de Importação (DIs, despesas aduaneiras, impostos)
- Extração de Faturas LisaLog (classificação fixa/variável de serviços)
- Parsing e sumarização vetorial de Shopee Ads CSV
"""

from __future__ import annotations

import ctypes
import json
import os
from typing import Any, Dict, Optional

_RUST_LIB: Optional[ctypes.CDLL] = None
_RUST_LIB_TRIED: bool = False


def _obter_motor_rust() -> Optional[ctypes.CDLL]:
    """Localiza e carrega a biblioteca dinâmica do motor Rust (.dll no Windows, .so no Linux)."""
    global _RUST_LIB, _RUST_LIB_TRIED
    if _RUST_LIB_TRIED:
        return _RUST_LIB
    _RUST_LIB_TRIED = True

    caminhos = []
    # 1. Variável de ambiente explícita
    env_path = os.environ.get("RUST_EXTRACTOR_DLL")
    if env_path:
        caminhos.append(env_path)

    # 2. Relativo à raiz do repositório
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../"))
    caminhos.extend([
        os.path.join(base_dir, "extratores_boleto/rust_extractor/target/release/boleto_extractor_rust.dll"),
        os.path.join(base_dir, "extratores_boleto/rust_extractor/target/release/libboleto_extractor_rust.so"),
        os.path.abspath("extratores_boleto/rust_extractor/target/release/boleto_extractor_rust.dll"),
        os.path.abspath("extratores_boleto/rust_extractor/target/release/libboleto_extractor_rust.so"),
    ])

    for p in caminhos:
        if os.path.exists(p):
            try:
                lib = ctypes.CDLL(p)
                # 1. Boletos
                if hasattr(lib, "rust_extrair_de_pdf_bytes"):
                    lib.rust_extrair_de_pdf_bytes.argtypes = [ctypes.c_char_p, ctypes.c_size_t]
                    lib.rust_extrair_de_pdf_bytes.restype = ctypes.c_void_p

                if hasattr(lib, "rust_validar_linha"):
                    lib.rust_validar_linha.argtypes = [ctypes.c_char_p]
                    lib.rust_validar_linha.restype = ctypes.c_void_p

                if hasattr(lib, "rust_extrair_entidades"):
                    lib.rust_extrair_entidades.argtypes = [ctypes.c_char_p]
                    lib.rust_extrair_entidades.restype = ctypes.c_void_p

                # 2. Fechamento de Importação
                if hasattr(lib, "rust_extrair_fechamento_importacao"):
                    lib.rust_extrair_fechamento_importacao.argtypes = [ctypes.c_char_p, ctypes.c_size_t]
                    lib.rust_extrair_fechamento_importacao.restype = ctypes.c_void_p

                # 3. LisaLog
                if hasattr(lib, "rust_extrair_fatura_lisalog"):
                    lib.rust_extrair_fatura_lisalog.argtypes = [ctypes.c_char_p, ctypes.c_size_t]
                    lib.rust_extrair_fatura_lisalog.restype = ctypes.c_void_p

                # 4. Shopee Ads CSV
                if hasattr(lib, "rust_extrair_shopee_ads_csv"):
                    lib.rust_extrair_shopee_ads_csv.argtypes = [ctypes.c_char_p, ctypes.c_size_t]
                    lib.rust_extrair_shopee_ads_csv.restype = ctypes.c_void_p

                # 5. Free String
                if hasattr(lib, "rust_free_string"):
                    lib.rust_free_string.argtypes = [ctypes.c_void_p]
                    lib.rust_free_string.restype = None

                _RUST_LIB = lib
                break
            except Exception:
                continue

    return _RUST_LIB


def _chamar_funcao_rust(func_name: str, *args) -> Optional[Dict[str, Any]]:
    lib = _obter_motor_rust()
    if not lib or not hasattr(lib, func_name):
        return None

    func = getattr(lib, func_name)
    ptr = func(*args)
    if not ptr:
        return None

    try:
        raw_bytes = ctypes.string_at(ptr)
        data = json.loads(raw_bytes.decode("utf-8"))
        return data
    except Exception:
        return None
    finally:
        if hasattr(lib, "rust_free_string"):
            lib.rust_free_string(ptr)


def is_rust_available() -> bool:
    """Retorna True se a DLL/SO compilada em Rust estiver carregada com sucesso."""
    return _obter_motor_rust() is not None


def extrair_fechamento_importacao_rust(pdf_bytes: bytes) -> Optional[Dict[str, Any]]:
    """Extrai custos, taxas e metadados de Fechamento de Importação via Rust nativo."""
    if not pdf_bytes:
        return None
    return _chamar_funcao_rust("rust_extrair_fechamento_importacao", pdf_bytes, len(pdf_bytes))


def extrair_fatura_lisalog_rust(pdf_bytes: bytes) -> Optional[Dict[str, Any]]:
    """Extrai serviços e categorização fixa/variável de Fatura LisaLog via Rust nativo."""
    if not pdf_bytes:
        return None
    return _chamar_funcao_rust("rust_extrair_fatura_lisalog", pdf_bytes, len(pdf_bytes))


def extrair_shopee_ads_csv_rust(file_bytes: bytes) -> Optional[Dict[str, Any]]:
    """Ingestão e sumarização vetorial de Shopee Ads CSV via Rust nativo."""
    if not file_bytes:
        return None
    return _chamar_funcao_rust("rust_extrair_shopee_ads_csv", file_bytes, len(file_bytes))


def extrair_boleto_rust(pdf_bytes: bytes) -> Optional[Dict[str, Any]]:
    """Extrai linha digitável e dados de boleto bancário via Rust nativo."""
    if not pdf_bytes:
        return None
    return _chamar_funcao_rust("rust_extrair_de_pdf_bytes", pdf_bytes, len(pdf_bytes))


def validar_linha_boleto_rust(linha_digitavel: str) -> Optional[Dict[str, Any]]:
    """Valida e calcula dados matemáticos de linha digitável FEBRABAN via Rust nativo."""
    if not linha_digitavel:
        return None
    return _chamar_funcao_rust("rust_validar_linha", linha_digitavel.encode("utf-8"))


def extrair_entidades_boleto_rust(texto: str) -> Optional[Dict[str, Any]]:
    """Extrai entidades (beneficiário, pagador, CNPJ) via Rust nativo."""
    if not texto:
        return None
    return _chamar_funcao_rust("rust_extrair_entidades", texto.encode("utf-8"))
