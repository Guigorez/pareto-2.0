//! The desktop consumes these endpoints from Rust independently of the Python API.
use serde_json::{json, Value};

pub(super) fn extend(paths: &mut Value) {
    let routes = [
        ("stream", "get"),
        ("channels", "get post"),
        ("channels/{channel_id}/messages", "get post"),
        ("channels/{channel_id}/docs", "get put"),
        ("messages/{message_id}/reactions", "post"),
        ("messages/{message_id}/pin", "patch"),
        ("tasks", "get post"),
        ("tasks/{task_id}", "patch delete"),
        ("events", "get post"),
        ("events/{event_id}", "patch delete"),
        ("chart-snapshots", "get post"),
        ("chart-snapshots/{snapshot_id}", "patch"),
        ("intelligence/overview", "get"),
        ("decisions", "get post"),
        ("decisions/{decision_id}", "patch"),
        ("automations", "get post"),
        ("automations/{automation_id}", "patch"),
        ("number-alerts", "get post"),
    ];
    for (suffix, methods) in routes {
        let route = &mut paths[format!("/api/v1/aurora/{suffix}")];
        let mut parameters = vec![json!({
            "name": "X-Company-Slug", "in": "header", "schema": {"type": "string"},
            "description": "Empresa ativa da sessão"
        })];
        for part in suffix.split('/').filter(|s| s.starts_with('{')) {
            parameters.push(json!({
                "name": part.trim_matches(['{','}']), "in": "path", "required": true,
                "schema": {"type": "integer", "format": "int64"}
            }));
        }
        route["parameters"] = json!(parameters);
        for method in methods.split_whitespace() {
            let code = match method {
                "delete" => "204",
                "post" if !suffix.ends_with("/reactions") => "201",
                _ => "200",
            };
            let mut success = json!({"description":"Operação concluída"});
            if suffix == "stream" {
                success["content"] = json!({"text/event-stream":{"schema":{"type":"string"}}});
            } else if code != "204" {
                success["content"] = json!({"application/json": {"schema": {}}});
            }
            let operation = &mut route[method];
            *operation = json!({
                "tags": ["Aurora"],
                "security": [{"BearerAuth":[]}],
                "responses": {
                    (code): success,
                    "503": {"description":"Módulo indisponível"}
                }
            });
            if matches!(method, "post" | "put" | "patch") {
                let schema = match suffix {
                    "messages/{message_id}/pin" => {
                        json!({"type":"object","properties":{"pinned":{"type":"boolean"}}})
                    }
                    "messages/{message_id}/reactions" => {
                        json!({"type":"object","required":["emoji"],"properties":{"emoji":{"type":"string"}}})
                    }
                    "chart-snapshots/{snapshot_id}" => json!({"type":"object","properties":{
                        "decision_note":{"type":["string","null"]},
                        "owner_name":{"type":["string","null"]},
                        "review_date":{"type":["string","null"],"format":"date"}
                    }}),
                    _ => json!({"type":"object"}),
                };
                operation["requestBody"] =
                    json!({"required":true,"content":{"application/json":{"schema":schema}}});
            }
        }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn exposes_the_desktop_write_methods_and_stream() {
        let doc = super::super::openapi_document();
        let paths = &doc["paths"];
        for route in ["messages/{message_id}/pin", "chart-snapshots/{snapshot_id}"] {
            let item = &paths[format!("/api/v1/aurora/{route}")];
            assert!(item["patch"]["requestBody"].is_object());
            assert!(item.get("post").is_none());
            assert_eq!(item["parameters"][1]["in"], "path");
        }
        assert!(
            paths["/api/v1/aurora/stream"]["get"]["responses"]["200"]["content"]
                ["text/event-stream"]
                .is_object()
        );
    }
}
