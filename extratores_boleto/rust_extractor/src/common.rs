use std::ffi::CString;
use std::os::raw::c_char;

/// Define functions returning lazily-compiled, process-wide `Regex` statics.
///
/// Compiling a `Regex` on every call is expensive; these helpers keep one
/// `OnceLock<Regex>` per pattern so the pattern is compiled at most once.
#[macro_export]
macro_rules! static_regex {
    ($($(#[$meta:meta])* $name:ident => $pattern:expr;)*) => {
        $(
            $(#[$meta])*
            fn $name() -> &'static ::regex::Regex {
                static RE: ::std::sync::OnceLock<::regex::Regex> = ::std::sync::OnceLock::new();
                RE.get_or_init(|| ::regex::Regex::new($pattern).expect("invalid static regex"))
            }
        )*
    };
}

/// Remove acentos e converte para maiúsculo
pub fn remove_diacritics(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            'á' | 'à' | 'ã' | 'â' | 'ä' | 'Á' | 'À' | 'Ã' | 'Â' | 'Ä' => 'A',
            'é' | 'è' | 'ê' | 'ë' | 'É' | 'È' | 'Ê' | 'Ë' => 'E',
            'í' | 'ì' | 'î' | 'ï' | 'Í' | 'Ì' | 'Î' | 'Ï' => 'I',
            'ó' | 'ò' | 'õ' | 'ô' | 'ö' | 'Ó' | 'Ò' | 'Õ' | 'Ô' | 'Ö' => 'O',
            'ú' | 'ù' | 'û' | 'ü' | 'Ú' | 'Ù' | 'Û' | 'Ü' => 'U',
            'ç' | 'Ç' => 'C',
            _ => c.to_ascii_uppercase(),
        })
        .collect()
}

/// Converte strings numéricas em formato brasileiro ou internacional para f64
pub fn parse_brl_value(text: &str) -> f64 {
    if text.trim().is_empty() {
        return 0.0;
    }

    let mut s = text
        .replace("R$", "")
        .replace('$', "")
        .replace('%', "")
        .trim()
        .to_string();
    s = s
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == '.' || *c == ',' || *c == '-')
        .collect();

    if s.is_empty() || s == "-" {
        return 0.0;
    }

    if s.contains('.') && s.contains(',') {
        let last_comma = s.rfind(',').unwrap_or(0);
        let last_dot = s.rfind('.').unwrap_or(0);
        if last_comma > last_dot {
            // Formato brasileiro: 1.234,56
            s = s.replace('.', "").replace(',', ".");
        } else {
            // Formato internacional: 1,234.56
            s = s.replace(',', "");
        }
    } else if s.contains(',') {
        let parts: Vec<&str> = s.split(',').collect();
        if parts.len() > 1
            && parts.last().map(|p| p.len() == 3).unwrap_or(false)
            && parts[0].len() <= 3
        {
            s = s.replace(',', "");
        } else {
            s = s.replace(',', ".");
        }
    } else if s.contains('.') {
        let parts: Vec<&str> = s.split('.').collect();
        if parts.len() > 1
            && parts.last().map(|p| p.len() == 3).unwrap_or(false)
            && parts[0].len() <= 3
        {
            s = s.replace('.', "");
        }
    }

    s.parse::<f64>().unwrap_or(0.0)
}

/// Converte qualquer valor serializável para ponteiro C-String no heap
pub fn to_json_c_char<T: serde::Serialize>(val: &T) -> *mut c_char {
    let json_str = serde_json::to_string(val).unwrap_or_else(|_| "{}".to_string());
    CString::new(json_str)
        .map(|c| c.into_raw())
        .unwrap_or(std::ptr::null_mut())
}
