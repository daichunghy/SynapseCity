// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
//! Axum request/response helpers for City routes.

use std::collections::HashMap;

use axum::body::Bytes;
use axum::extract::Request;
use axum::http::{header, HeaderMap, HeaderValue, StatusCode, Uri};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde_json::{Map, Value};

use crate::error::{ApiError, ApiResult};

pub const JSON_BODY_LIMIT: usize = 2 * 1024 * 1024;
pub const PDDL_LICENSE_ID: &str = "PDDL-1.0";
pub const PDDL_LICENSE_URL: &str = "https://opendatacommons.org/licenses/pddl/1.0/";
pub const NGSI_LD_CORE_CONTEXT: &str =
    "https://uri.etsi.org/ngsi-ld/v1/ngsi-ld-core-context-v1.9.jsonld";
pub const SOSA_NAMESPACE: &str = "http://www.w3.org/ns/sosa/";
pub const QUDT_NAMESPACE: &str = "http://qudt.org/schema/qudt/";

pub fn with_pddl_headers(mut response: Response, include_jsonld_context_link: bool) -> Response {
    let headers = response.headers_mut();
    headers.insert("x-data-license", HeaderValue::from_static(PDDL_LICENSE_ID));
    headers.insert("x-lds-license", HeaderValue::from_static(PDDL_LICENSE_ID));
    let link = if include_jsonld_context_link {
        format!(
            "<{PDDL_LICENSE_URL}>; rel=\"license\", <{NGSI_LD_CORE_CONTEXT}>; rel=\"http://www.w3.org/ns/json-ld#context\"; type=\"application/ld+json\""
        )
    } else {
        format!("<{PDDL_LICENSE_URL}>; rel=\"license\"")
    };
    if let Ok(value) = HeaderValue::from_str(&link) {
        headers.insert(header::LINK, value);
    }
    response
}

fn parse_accept_q(accept: &str, target: &str) -> Option<f64> {
    let mut best: Option<f64> = None;
    for part in accept.split(',').map(str::trim).filter(|s| !s.is_empty()) {
        let mut segments = part.split(';').map(str::trim);
        let media = segments.next().unwrap_or("").to_ascii_lowercase();
        let matches = media == target || media == "*/*";
        if !matches {
            continue;
        }
        let mut q = 1.0_f64;
        for seg in segments {
            if let Some(raw_q) = seg.strip_prefix("q=") {
                if let Ok(parsed) = raw_q.trim().parse::<f64>() {
                    if parsed.is_finite() {
                        q = parsed;
                    }
                }
            }
        }
        if media == target {
            best = Some(best.map_or(q, |prev| prev.max(q)));
        } else if best.is_none() {
            best = Some(q * 0.5);
        }
    }
    best
}

pub fn prefers_plain_json(accept: Option<&str>) -> bool {
    let Some(raw) = accept.map(str::trim).filter(|s| !s.is_empty()) else {
        return false;
    };
    let q_ld = parse_accept_q(raw, "application/ld+json").unwrap_or(0.0);
    let q_json = parse_accept_q(raw, "application/json").unwrap_or(0.0);
    q_json > q_ld
}

fn strip_context_recursive(value: &mut Value) {
    match value {
        Value::Object(map) => {
            map.remove("@context");
        }
        Value::Array(items) => {
            for item in items {
                strip_context_recursive(item);
            }
        }
        _ => {}
    }
}

pub fn ngsi_ld_response(
    mut value: Value,
    accept: Option<&str>,
    total: Option<i64>,
    cache: bool,
) -> Response {
    let plain_json = prefers_plain_json(accept);
    if plain_json {
        strip_context_recursive(&mut value);
    }
    let body = serde_json::to_vec(&value).unwrap_or_else(|_| b"[]".to_vec());
    let mut response = Response::new(axum::body::Body::from(body));
    *response.status_mut() = StatusCode::OK;
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static(if plain_json {
            "application/json; charset=utf-8"
        } else {
            "application/ld+json; charset=utf-8"
        }),
    );
    headers.insert("x-lds-context", HeaderValue::from_static(NGSI_LD_CORE_CONTEXT));
    if let Some(count) = total {
        let count_str = count.max(0).to_string();
        if let Ok(v) = HeaderValue::from_str(&count_str) {
            headers.insert("ngsild-results-count", v.clone());
            headers.insert("x-total-count", v);
        }
    }
    if cache {
        headers.insert(
            header::CACHE_CONTROL,
            HeaderValue::from_static("public, max-age=60, stale-while-revalidate=300"),
        );
    }
    with_pddl_headers(response, true)
}

pub fn ngsi_ld_problem(status: StatusCode, error_type: &str, title: &str, detail: &str) -> Response {
    let body = serde_json::to_vec(&serde_json::json!({
        "type": format!("https://uri.etsi.org/ngsi-ld/errors/{error_type}"),
        "title": title,
        "status": status.as_u16(),
        "detail": detail,
    }))
    .unwrap_or_else(|_| b"{}".to_vec());
    let mut response = Response::new(axum::body::Body::from(body));
    *response.status_mut() = status;
    response.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/problem+json; charset=utf-8"),
    );
    response
}

pub async fn raw_body(req: Request, limit: usize) -> ApiResult<(Bytes, HeaderMap, Uri)> {
    let (parts, body) = req.into_parts();
    let bytes = axum::body::to_bytes(body, limit)
        .await
        .map_err(|_| ApiError::too_large("payload_too_large", "The request body is too large."))?;
    Ok((bytes, parts.headers, parts.uri))
}

pub async fn json_body(
    req: Request,
    limit: usize,
) -> ApiResult<(Map<String, Value>, HeaderMap, Uri)> {
    let (bytes, headers, uri) = raw_body(req, limit).await?;
    if bytes.is_empty() {
        return Ok((Map::new(), headers, uri));
    }
    let value: Value = serde_json::from_slice(&bytes).map_err(|_| {
        ApiError::bad_request("invalid_json", "The request body must be a JSON object.")
    })?;
    match value {
        Value::Object(map) => Ok((map, headers, uri)),
        _ => Err(ApiError::bad_request(
            "request_body_must_be_an_object",
            "The request body must be a JSON object.",
        )),
    }
}

pub fn query_map(uri: &Uri) -> HashMap<String, String> {
    let mut values = HashMap::new();
    if let Some(query) = uri.query() {
        for (key, value) in url::form_urlencoded::parse(query.as_bytes()) {
            values.insert(key.into_owned(), value.into_owned());
        }
    }
    values
}

pub fn json_response(value: Value) -> Response {
    (StatusCode::OK, Json(value)).into_response()
}

pub fn status_json(status: StatusCode, value: Value) -> Response {
    (status, Json(value)).into_response()
}

pub fn created(value: Value) -> Response {
    status_json(StatusCode::CREATED, value)
}

pub fn accepted(value: Value) -> Response {
    status_json(StatusCode::ACCEPTED, value)
}

pub fn no_content() -> Response {
    StatusCode::NO_CONTENT.into_response()
}

pub fn text_response(content_type: &str, body: String) -> Response {
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, content_type.to_string())],
        body,
    )
        .into_response()
}

pub fn send_record(data: Map<String, Value>) -> Response {
    let version = data.get("record_version").and_then(Value::as_i64);
    let mut response = json_response(Value::Object(data));
    if let Some(version) = version {
        if let Ok(value) = HeaderValue::from_str(&format!("\"{version}\"")) {
            response.headers_mut().insert(header::ETAG, value);
        }
        if let Ok(value) = HeaderValue::from_str(&version.to_string()) {
            response.headers_mut().insert("x-record-version", value);
        }
    }
    response
}

pub fn send_page(
    mut items: Vec<Value>,
    query: &HashMap<String, String>,
    default_limit: i64,
) -> Response {
    let limit = query
        .get("limit")
        .and_then(|value| value.parse::<f64>().ok())
        .filter(|value| value.is_finite())
        .map(|value| (value.floor() as i64).clamp(0, 500))
        .unwrap_or(default_limit);
    let offset = query
        .get("offset")
        .or_else(|| query.get("skip"))
        .and_then(|value| value.parse::<f64>().ok())
        .filter(|value| value.is_finite())
        .map(|value| (value.floor() as i64).clamp(0, 1_000_000))
        .unwrap_or(0);
    let total = items.len();
    let start = offset as usize;
    let values = if start >= items.len() {
        Vec::new()
    } else {
        items.drain(start..).take(limit.max(0) as usize).collect()
    };
    let mut response = json_response(Value::Array(values));
    response.headers_mut().insert(
        "x-total-count",
        HeaderValue::from_str(&total.to_string()).unwrap_or(HeaderValue::from_static("0")),
    );
    response
}

/// Return an already paginated Tier-2 page. `total` is the upstream dataset
/// total (pre-filter): the service applies a final local redaction pass
/// (public visibility, lifecycle) that can only shrink a page, never grow it.
/// `x-total-count` therefore stays the upstream total so clients paging a
/// large dataset do not stop early; callers must page until an empty page.
/// (Post-filter page length would understate the remaining dataset whenever
/// redaction drops rows from a page.)
pub fn send_page_with_total(
    items: Vec<Value>,
    total: i64,
    truncated: bool,
    cache: bool,
) -> Response {
    let total = total.max(items.len() as i64);
    let mut response = json_response(Value::Array(items));
    response.headers_mut().insert(
        "x-total-count",
        HeaderValue::from_str(&total.to_string()).unwrap_or(HeaderValue::from_static("0")),
    );
    response.headers_mut().insert(
        "x-scan-truncated",
        HeaderValue::from_static(if truncated { "true" } else { "false" }),
    );
    if cache {
        response.headers_mut().insert(
            "cache-control",
            HeaderValue::from_static("public, max-age=60, stale-while-revalidate=300"),
        );
    }
    response
}

pub fn private_input(body: &Map<String, Value>) -> Map<String, Value> {
    match body.get("data") {
        Some(Value::Object(data)) => data.clone(),
        _ => body.clone(),
    }
}

pub fn object_body(value: &Value) -> Result<Map<String, Value>, ApiError> {
    value.as_object().cloned().ok_or_else(|| {
        ApiError::bad_request("request_body_must_be_an_object", "Expected a JSON object.")
    })
}

pub fn required_string(body: &Map<String, Value>, field: &str) -> Result<String, ApiError> {
    body.get(field)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .ok_or_else(|| {
            let code = format!("field_required:{field}");
            ApiError::new(StatusCode::BAD_REQUEST, code.clone(), code)
        })
}

pub fn string_field(body: &Map<String, Value>, field: &str) -> Option<String> {
    body.get(field)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

pub fn bool_field(body: &Map<String, Value>, field: &str) -> Option<bool> {
    let value = body.get(field)?;
    if let Some(boolean) = value.as_bool() {
        return Some(boolean);
    }
    match value.as_str()?.trim().to_ascii_lowercase().as_str() {
        "true" | "1" | "yes" | "on" => Some(true),
        "false" | "0" | "no" | "off" => Some(false),
        _ => None,
    }
}

pub fn number_field(body: &Map<String, Value>, field: &str) -> Option<f64> {
    body.get(field)
        .and_then(|value| {
            value
                .as_f64()
                .or_else(|| value.as_str().and_then(|text| text.parse::<f64>().ok()))
        })
        .filter(|value| value.is_finite())
}

pub fn row_value(map: Map<String, Value>) -> Value {
    Value::Object(map)
}
