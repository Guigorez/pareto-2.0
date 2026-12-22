# Pareto

Monorepo: `frontend/` (Next.js + TypeScript + Vitest), `backend-rust/` (Rust + Cargo), `extratores_boleto/rust_extractor/` (biblioteca Rust).

## Verificação
- `frontend/`: `npm run test`, `npm run typecheck`, `npm run lint`
- `backend-rust/`: `cargo test --locked --all-targets`
- Raiz: `node scripts/project.mjs hygiene`

## Regras não-mecânicas
- Preserve alterações alheias no checkout e mantenha o diff restrito ao escopo solicitado.
- Não invente políticas de negócio ou dados ausentes; reporte bloqueios diretamente.
- Relate apenas verificações efetivamente executadas; teste local não valida produção.
