use tiberius::{Config, EncryptionLevel};

pub(super) fn configure(config: &mut Config) {
    config.encryption(EncryptionLevel::Required);
    if let Ok(ca_file) = std::env::var("PARETO_ERP_CA_FILE") {
        if !ca_file.is_empty() {
            config.trust_cert_ca(ca_file);
        }
    }
}

/// Return a safe diagnostic without surfacing connection settings from the driver.
pub(super) fn login_failure(error: &tiberius::error::Error) -> &'static str {
    match error {
        tiberius::error::Error::Tls(_) => "ERP TLS handshake failed",
        tiberius::error::Error::Io { kind: std::io::ErrorKind::InvalidData, .. } => {
            "ERP TLS handshake or protocol validation failed"
        }
        _ => "ERP login failed",
    }
}
