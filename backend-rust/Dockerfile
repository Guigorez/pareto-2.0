FROM rust:1-bookworm AS build

WORKDIR /src
COPY backend-rust/Cargo.toml backend-rust/Cargo.lock ./backend-rust/
COPY extratores_boleto/rust_extractor/Cargo.toml ./extratores_boleto/rust_extractor/
COPY extratores_boleto/rust_extractor/src ./extratores_boleto/rust_extractor/src
# Compile third-party dependencies with a stub entrypoint so source edits do not invalidate them.
RUN mkdir -p backend-rust/src \
    && printf 'fn main() {}\n' > backend-rust/src/main.rs \
    && cargo build --release --locked --bin pareto-sales-api --manifest-path backend-rust/Cargo.toml
COPY backend-rust/src ./backend-rust/src
# Ensure Cargo sees a newer entrypoint and remove the stub artifacts before the real build.
RUN touch backend-rust/src/main.rs \
    && rm -f backend-rust/target/release/pareto-sales-api \
        backend-rust/target/release/deps/pareto_sales_api* \
    && cargo build --release --locked --bin pareto-sales-api --manifest-path backend-rust/Cargo.toml

FROM debian:bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates tzdata \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 pareto \
    && useradd --uid 10001 --gid 10001 --no-create-home --shell /usr/sbin/nologin pareto \
    && install -d -o 10001 -g 10001 /app/uploads /app/uploads/products /app/uploads/purchase /app/uploads/finance

WORKDIR /app
COPY --chown=10001:10001 backend-rust/assets/reports ./assets/reports
COPY --from=build /src/backend-rust/target/release/pareto-sales-api /usr/local/bin/pareto-sales-api

ENV BIND_ADDR=0.0.0.0:8000 TZ=America/Sao_Paulo PARETO_PRODUCT_PHOTO_DIR=/app/uploads/products
EXPOSE 8000
USER 10001:10001
ENTRYPOINT ["/usr/local/bin/pareto-sales-api"]
