use super::*;

pub(super) fn routes() -> Router<Arc<AppState>> {
    Router::new()
        .route("/mcp", post(handle))
        .route("/.well-known/oauth-protected-resource/mcp", get(metadata))
        .route("/.well-known/oauth-protected-resource", get(metadata))
}

fn resource() -> String {
    std::env::var("PARETO_MCP_HTTP_RESOURCE_URL").unwrap_or_default()
}

async fn metadata(State(state): State<Arc<AppState>>) -> Json<Value> {
    Json(
        json!({"resource":resource(),"authorization_servers":[state.issuer],
        "scopes_supported":["pareto:read"],"bearer_methods_supported":["header"]}),
    )
}

fn catalog() -> Value {
    json!({"tools":[
      {"name":"pareto_companies_list","description":"List authorized Pareto companies.",
       "inputSchema":{"type":"object","properties":{}}},
      {"name":"pareto_query","description":"Read sales, advertising and inventory metrics. Use the company slug returned by pareto_companies_list.",
       "inputSchema":{"type":"object","required":["start_date","end_date","company_slug"],"properties":{
         "start_date":{"type":"string","format":"date"},"end_date":{"type":"string","format":"date"},
         "company_slug":{"type":"string","maxLength":120},"channel":{"type":"string","maxLength":80},
         "sku":{"type":"string","maxLength":120},"inventory_limit":{"type":"integer","minimum":1,"maximum":200}
       }}}
    ]})
}

fn invalid(id: &Value, code: i32, message: &str) -> Response {
    Json(json!({"jsonrpc":"2.0","id":id,"error":{"code":code,"message":message}})).into_response()
}

async fn handle(
    State(state): State<Arc<AppState>>,
    mut headers: HeaderMap,
    Json(req): Json<Value>,
) -> Response {
    match authorize_identity(&headers, &state, "GET").await {
        Ok((_, true, _)) => (),
        Ok(_) => return StatusCode::FORBIDDEN.into_response(),
        Err(mut response) => {
            if response.status() == StatusCode::UNAUTHORIZED {
                let url = resource();
                if let Some(base) = url.trim_end_matches('/').strip_suffix("/mcp") {
                    if let Ok(value) = format!(
                    "Bearer resource_metadata=\"{base}/.well-known/oauth-protected-resource/mcp\""
                )
                    .parse()
                    {
                        response.headers_mut().insert("www-authenticate", value);
                    }
                }
            }
            return response;
        }
    }
    let id = &req["id"];
    let params = &req["params"];
    if req["jsonrpc"] != "2.0" {
        return invalid(id, -32600, "Invalid request");
    }
    let result = match req["method"].as_str().unwrap_or_default() {
        "initialize" => json!({"protocolVersion":match params["protocolVersion"].as_str(){
            Some("2025-11-25")=>"2025-11-25",Some("2025-03-26")=>"2025-03-26",_=>"2025-06-18"},
            "capabilities":{"tools":{}},"serverInfo":{"name":"Pareto","version":"1.0.0"}}),
        m if m.starts_with("notifications/") => return StatusCode::ACCEPTED.into_response(),
        "ping" => json!({}),
        "tools/list" => catalog(),
        "tools/call" => {
            let args = &params["arguments"];
            let response = match params["name"].as_str() {
                Some("pareto_companies_list") => companies(State(state), headers).await,
                Some("pareto_query") => {
                    let Some(slug) = args["company_slug"]
                        .as_str()
                        .map(str::trim)
                        .filter(|v| !v.is_empty() && v.len() <= 120)
                    else {
                        return invalid(
                            id,
                            -32602,
                            "Supply company_slug from pareto_companies_list",
                        );
                    };
                    let Ok(value) = slug.parse() else {
                        return invalid(id, -32602, "Invalid company");
                    };
                    headers.insert("x-company-slug", value);
                    let Ok(query_args) = serde_json::from_value::<QueryParams>(args.clone()) else {
                        return invalid(id, -32602, "Invalid query dates or filters");
                    };
                    query(State(state), headers, Query(query_args)).await
                }
                _ => return invalid(id, -32602, "Unknown tool"),
            };
            match response {
                Ok(Json(data)) => {
                    json!({"content":[{"type":"text","text":data.to_string()}],"isError":false})
                }
                Err(error) => {
                    json!({"content":[{"type":"text","text":format!("Pareto query failed: {}",error.status())}],"isError":true})
                }
            }
        }
        _ => return invalid(id, -32601, "Unknown method"),
    };
    Json(json!({"jsonrpc":"2.0","id":id,"result":result})).into_response()
}

#[test]
fn mcp_http_query_schema_matches_parser() {
    let tools = catalog();
    assert_eq!(tools["tools"][1]["name"], "pareto_query");
    let input = json!({"company_slug":"example","start_date":"2026-12-18","end_date":"2026-12-20"});
    assert!(serde_json::from_value::<QueryParams>(input).is_ok());
}
