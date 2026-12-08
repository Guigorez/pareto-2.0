use boleto_extractor_rust::extrair_de_pdf_bytes;
use std::env;
use std::fs;
use std::path::Path;

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() < 2 {
        println!("Uso: cargo run --release -- <caminho_para_boleto.pdf> [boleto2.pdf ...]");
        return;
    }

    println!("============================================================");
    println!("     BENCHMARK RUST: EXTRATOR DE BOLETOS DE ALTA PERFORMANCE");
    println!("============================================================");

    for path_str in &args[1..] {
        let path = Path::new(path_str);
        if !path.exists() {
            println!("[ERRO] Arquivo não encontrado: {}", path_str);
            continue;
        }

        let bytes = match fs::read(path) {
            Ok(b) => b,
            Err(e) => {
                println!("[ERRO] Falha ao ler {}: {}", path_str, e);
                continue;
            }
        };

        let inicio = std::time::Instant::now();
        let resultado = extrair_de_pdf_bytes(&bytes);
        let tempo_total_micros = inicio.elapsed().as_micros();

        println!("\nArquivo: {}", path.file_name().unwrap().to_string_lossy());
        println!("Tamanho: {:.2} KB", bytes.len() as f64 / 1024.0);
        println!(
            "Status:  {}",
            if resultado.sucesso {
                "✅ SUCESSO"
            } else {
                "❌ FALHA"
            }
        );
        println!(
            "Tempo:   {} µs ({:.3} ms)",
            tempo_total_micros,
            tempo_total_micros as f64 / 1000.0
        );

        if resultado.sucesso {
            println!(
                "Banco:   {} ({})",
                resultado.banco.unwrap_or_default(),
                resultado.banco_nome.unwrap_or_default()
            );
            println!("Linha:   {}", resultado.linha_digitavel.unwrap_or_default());
            println!("Código:  {}", resultado.codigo_barras.unwrap_or_default());
            if let Some(v) = resultado.valor {
                println!("Valor:   R$ {:.2}", v);
            }
            if let Some(vcto) = resultado.vencimento {
                println!("Vcto:    {}", vcto);
            }
            if let Some(b) = resultado.beneficiario {
                println!(
                    "Benefic: {} (CNPJ: {})",
                    b,
                    resultado.beneficiario_cnpj.unwrap_or_else(|| "N/D".into())
                );
            }
            if let Some(p) = resultado.pagador {
                println!(
                    "Pagador: {} (CNPJ: {})",
                    p,
                    resultado.pagador_cnpj.unwrap_or_else(|| "N/D".into())
                );
            }
        } else if let Some(e) = resultado.erro {
            println!("Motivo:  {}", e);
            if let Ok(doc) = lopdf::Document::load_mem(&bytes) {
                let pages: Vec<u32> = doc.get_pages().keys().cloned().collect();
                if let Ok(t) = doc.extract_text(&pages) {
                    println!(
                        "Texto extraído (primeiros 300 chars): {:?}",
                        &t.chars().take(300).collect::<String>()
                    );
                } else {
                    println!("lopdf doc.extract_text falhou!");
                }
            } else {
                println!("lopdf Document::load_mem falhou!");
            }
        }
    }
}
