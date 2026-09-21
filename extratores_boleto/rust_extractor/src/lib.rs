//! Motor de Extração e Validação de Documentos em Rust de Alta Performance.
//! Execução nativa em nível de CPU sem garbage collection, com throughput de sub-milissegundo.

pub mod common;
pub mod boleto;
pub mod import_closing;
pub mod lisalog;
pub mod ads_csv;

pub use common::*;
pub use boleto::*;
pub use import_closing::*;
pub use lisalog::*;
pub use ads_csv::*;

use std::ffi::{CStr, CString};
use std::os::raw::c_char;

// ============================================================================
// C-ABI EXPORTS PARA PYTHON CTYPES (SUB-MILISSEGUNDO, ZERO GC)
// ============================================================================

/// Extração de boletos bancários diretamente de bytes de PDF
#[no_mangle]
pub extern "C" fn rust_extrair_de_pdf_bytes(data: *const u8, len: usize) -> *mut c_char {
    if data.is_null() || len == 0 {
        return std::ptr::null_mut();
    }
    let slice = unsafe { std::slice::from_raw_parts(data, len) };
    let res = extrair_de_pdf_bytes(slice);
    to_json_c_char(&res)
}

/// Validação e cálculo matemático de linha digitável FEBRABAN
#[no_mangle]
pub extern "C" fn rust_validar_linha(linha_ptr: *const c_char) -> *mut c_char {
    if linha_ptr.is_null() {
        return std::ptr::null_mut();
    }
    let c_str = unsafe { CStr::from_ptr(linha_ptr) };
    let s = c_str.to_string_lossy();
    let res = validar_linha(&s);
    to_json_c_char(&res)
}

/// Extração de entidades (beneficiário, pagador, CNPJ) de texto de boleto
#[no_mangle]
pub extern "C" fn rust_extrair_entidades(texto_ptr: *const c_char) -> *mut c_char {
    if texto_ptr.is_null() {
        return std::ptr::null_mut();
    }
    let c_str = unsafe { CStr::from_ptr(texto_ptr) };
    let s = c_str.to_string_lossy();
    let res = extrair_entidades(&s);
    to_json_c_char(&res)
}

/// Extração de Fechamento de Importação a partir de PDF (custos, frete, impostos, DI)
#[no_mangle]
pub extern "C" fn rust_extrair_fechamento_importacao(data: *const u8, len: usize) -> *mut c_char {
    if data.is_null() || len == 0 {
        return std::ptr::null_mut();
    }
    let slice = unsafe { std::slice::from_raw_parts(data, len) };
    let res = extrair_fechamento_pdf(slice);
    to_json_c_char(&res)
}

/// Extração de Faturas LisaLog a partir de PDF (serviços logísticos, fixo vs variável)
#[no_mangle]
pub extern "C" fn rust_extrair_fatura_lisalog(data: *const u8, len: usize) -> *mut c_char {
    if data.is_null() || len == 0 {
        return std::ptr::null_mut();
    }
    let slice = unsafe { std::slice::from_raw_parts(data, len) };
    let res = extrair_fatura_lisalog(slice);
    to_json_c_char(&res)
}

/// Extração e sumarização de relatórios CSV de Shopee Ads (métricas, campanhas, produtos)
#[no_mangle]
pub extern "C" fn rust_extrair_shopee_ads_csv(data: *const u8, len: usize) -> *mut c_char {
    if data.is_null() || len == 0 {
        return std::ptr::null_mut();
    }
    let slice = unsafe { std::slice::from_raw_parts(data, len) };
    let res = extrair_shopee_ads_csv(slice);
    to_json_c_char(&res)
}

/// Liberação segura de memória de C-Strings alocadas pelo Rust
#[no_mangle]
pub extern "C" fn rust_free_string(s: *mut c_char) {
    if !s.is_null() {
        unsafe {
            let _ = CString::from_raw(s);
        }
    }
}
