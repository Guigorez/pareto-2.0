FROM rust:1-bookworm AS build

WORKDIR /src
COPY backend-rust/Cargo.toml backend-rust/Cargo.lock ./backend-rust/
COPY backend-rust/src ./backend-rust/src
COPY extratores_boleto/rust_extractor/Cargo.toml ./extratores_boleto/rust_extractor/
COPY extratores_boleto/rust_extractor/src ./extratores_boleto/rust_extractor/src
RUN cargo build --release --locked --bin pareto-sales-api --manifest-path backend-rust/Cargo.toml

FROM debian:bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates tzdata \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 pareto \
    && useradd --uid 10001 --gid 10001 --no-create-home --shell /usr/sbin/nologin pareto \
    && install -d -o 10001 -g 10001 /app/uploads /app/uploads/products /app/uploads/purchase /app/uploads/finance

WORKDIR /app
COPY --from=build /src/backend-rust/target/release/pareto-sales-api /usr/local/bin/pareto-sales-api

ENV BIND_ADDR=0.0.0.0:8000 TZ=America/Sao_Paulo PARETO_PRODUCT_PHOTO_DIR=/app/uploads/products
EXPOSE 8000
USER 10001:10001
ENTRYPOINT ["/usr/local/bin/pareto-sales-api"]
