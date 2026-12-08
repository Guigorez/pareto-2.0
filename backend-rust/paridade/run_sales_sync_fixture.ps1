param(
    [Parameter(Mandatory = $false)]
    [string] $DatabaseUrl = $env:PARETO_SALES_SYNC_TEST_DATABASE_URL
)

$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($DatabaseUrl)) {
    throw 'Informe uma URL de PostgreSQL local descartável em PARETO_SALES_SYNC_TEST_DATABASE_URL.'
}

$env:PARETO_SALES_SYNC_TEST_DATABASE_URL = $DatabaseUrl
cargo test --locked --offline --bin pareto-sales-api domains::integrations::sales_sync::worker::tests::fixture_worker_persists_retries_and_records_source_failure -- --ignored --exact
if ($LASTEXITCODE -ne 0) {
    throw "Fixture de sincronização de vendas falhou (cargo exit $LASTEXITCODE)."
}
