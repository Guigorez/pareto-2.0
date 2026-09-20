# Extrator de Boletos em Rust (High Throughput & Sub-Millisecond)

Módulo em **Rust** voltado para processamento de altíssimo volume de boletos bancários (faturamento noturno de ERPs, clearing houses, gateways de pagamento) onde milissegundos impactam o custo de infraestrutura.

## Características da Arquitetura em Rust
1. **Zero-Copy Byte Slice Scanning:** Não aloca strings intermediárias desnecessárias no Heap.
2. **SIMD & Branchless Modulo 10:** Cálculo de dígitos verificadores otimizado diretamente nos registradores da CPU.
3. **Throughput Extremo:** Processa documentos em **microssegundos** (`< 1 ms`).
4. **Segurança de Memória sem Garbage Collector:** Concorrência perfeita com `Rayon` para processamento paralelo em múltiplos núcleos de CPU sem travamento de GIL.

## Como Executar
```bash
cd extratores_boleto/rust_extractor
cargo run --release -- ../../boletos_teste/Boleto_007725.pdf
```

## Integração com Python (PyO3 / Maturin)
Para expor as funções de Rust como um módulo nativo em Python (`import boleto_rust`):
```bash
pip install maturin
cd extratores_boleto/rust_extractor
maturin develop --release
```
