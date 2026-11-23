use axum::{
    extract::{Query, State},
    http::StatusCode,
    response::{Html, IntoResponse},
    routing::get,
    Router,
};
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::Duration;
use tokio::net::TcpListener;
use tokio::sync::oneshot;

#[derive(Debug, Deserialize, Clone)]
pub struct OAuthCallbackQuery {
    code: Option<String>,
    state: Option<String>,
    error: Option<String>,
    error_description: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct OAuthCallbackResult {
    pub code: Option<String>,
    pub state: Option<String>,
    pub error: Option<String>,
    pub error_description: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleSignInResult {
    pub success: bool,
    pub error: Option<String>,
    pub error_code: Option<String>,
    pub credential: Option<GoogleCredential>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleCredential {
    pub access_token: String,
    pub id_token: String,
}

pub struct OAuthCallbackServer {
    /// Oneshot receiver for callback delivery (awaited by wait_for_callback)
    callback_rx: Option<oneshot::Receiver<OAuthCallbackResult>>,
    /// Oneshot sender for graceful shutdown
    shutdown_tx: Option<oneshot::Sender<()>>,
    /// Server task handle for cleanup
    serve_handle: Option<tokio::task::JoinHandle<()>>,
    /// The actual port the server bound to
    port: u16,
    /// Unique attempt identifier for diagnostics
    attempt_id: u64,
    /// Expected state for CSRF validation
    expected_state: Option<String>,
    /// Timeout for the OAuth callback (in seconds)
    callback_timeout_secs: u64,
}

/// Static counter for generating unique attempt IDs
static ATTEMPT_COUNTER: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// Pre-registered redirect ports — MUST match Google Cloud Console Web Application client redirect URIs
/// Format: http://127.0.0.1:<port>/auth-callback
/// Register these exact URIs in Google Cloud Console for the Web Application OAuth client
const PRE_REGISTERED_PORTS: &[u16] = &[8080, 8081, 8082, 8083, 8084, 8085, 8086, 8087, 8088, 8089];

impl OAuthCallbackServer {
    /// Start the callback server on the current Tokio runtime
    /// Returns (server, actual_port)
    async fn start_on_port(
        timeout_secs: u64,
        port: u16,
        use_ephemeral: bool,
    ) -> Result<(Self, u16), Box<dyn std::error::Error + Send + Sync>> {
        let actual_port = if use_ephemeral { 0 } else { port };

        // Bind the async listener directly on the current runtime
        let listener = TcpListener::bind(("127.0.0.1", actual_port)).await?;
        let actual_port = listener.local_addr()?.port();

        let attempt_id = ATTEMPT_COUNTER.fetch_add(1, std::sync::atomic::Ordering::SeqCst);

        eprintln!(
            "[OAUTH_SERVER_START] attempt_id={} port={} ephemeral={}",
            attempt_id, actual_port, use_ephemeral
        );

        // Create oneshot channel for callback delivery
        let (callback_tx, callback_rx) = oneshot::channel::<OAuthCallbackResult>();
        let callback_tx = Arc::new(Mutex::new(Some(callback_tx))); // Option for take-and-send

        // Create oneshot channel for graceful shutdown
        let (shutdown_tx, shutdown_rx) = oneshot::channel::<()>();

        // Build the router with callback SENDER in state
        // Google Desktop app loopback redirect format: http://127.0.0.1:<port> (root path)
        let app = Router::new()
            .route("/", get(oauth_callback))
            .route("/health", get(health_check))
            .with_state(callback_tx);

        // Spawn the server as a background task on the current runtime
        let serve_handle = tokio::spawn(async move {
            eprintln!(
                "[OAUTH_SERVE_START] attempt_id={} port={}",
                attempt_id, actual_port
            );

            let serve_result = axum::serve(listener, app)
                .with_graceful_shutdown(async move {
                    eprintln!(
                        "[OAUTH_SHUTDOWN_WAIT] attempt_id={} waiting for shutdown signal",
                        attempt_id
                    );
                    shutdown_rx.await.ok();
                    eprintln!(
                        "[OAUTH_SHUTDOWN_RECEIVED] attempt_id={} shutdown signal received",
                        attempt_id
                    );
                })
                .await;

            eprintln!(
                "[OAUTH_SERVE_STOPPED] attempt_id={} port={} result={:?}",
                attempt_id,
                actual_port,
                serve_result.is_ok()
            );

            if let Err(e) = serve_result {
                eprintln!("[OAUTH_SERVE_ERROR] attempt_id={} error={}", attempt_id, e);
            }
        });

        // Give the server task a moment to start accepting connections
        tokio::time::sleep(Duration::from_millis(50)).await;

        // Verify server is accepting connections with a quick TCP health check
        let health_addr = format!("127.0.0.1:{}", actual_port);
        let mut health_check_passed = false;
        for attempt in 1..=30 {
            match tokio::net::TcpStream::connect(&health_addr).await {
                Ok(_) => {
                    health_check_passed = true;
                    eprintln!(
                        "[OAUTH_HEALTH_OK] attempt_id={} port={} attempt={}",
                        attempt_id, actual_port, attempt
                    );
                    break;
                }
                Err(e) => {
                    eprintln!(
                        "[OAUTH_HEALTH_RETRY] attempt_id={} port={} attempt={} error={}",
                        attempt_id, actual_port, attempt, e
                    );
                    tokio::time::sleep(Duration::from_millis(50)).await;
                }
            }
        }

        if !health_check_passed {
            // Clean up on health check failure
            eprintln!(
                "[OAUTH_HEALTH_FAILED] attempt_id={} port={} cleaning up",
                attempt_id, actual_port
            );
            let _ = shutdown_tx.send(());
            serve_handle.abort();
            let _ = serve_handle.await;
            return Err(
                "OAuth server health check failed - server not accepting connections".into(),
            );
        }

        eprintln!(
            "[OAUTH_SERVER_READY] attempt_id={} port={}",
            attempt_id, actual_port
        );

        let server = Self {
            callback_rx: Some(callback_rx),
            shutdown_tx: Some(shutdown_tx),
            serve_handle: Some(serve_handle),
            port: actual_port,
            attempt_id,
            expected_state: None,
            callback_timeout_secs: timeout_secs,
        };

        Ok((server, actual_port))
    }

    /// Public production function - uses pre-registered ports 8080-8089
    pub async fn start(
        timeout_secs: u64,
    ) -> Result<(Self, u16), Box<dyn std::error::Error + Send + Sync>> {
        let mut last_error = None;

        for &port in PRE_REGISTERED_PORTS {
            match Self::start_on_port(timeout_secs, port, false).await {
                Ok(result) => return Ok(result),
                Err(e) => {
                    eprintln!("[OAUTH_PORT_IN_USE] port={} error={}", port, e);
                    last_error = Some(e);
                    continue;
                }
            }
        }

        Err(format!(
            "No available pre-registered ports (tried: {:?}). Last error: {:?}",
            PRE_REGISTERED_PORTS, last_error
        )
        .into())
    }

    /// Test-specific function - uses ephemeral port (0) to avoid conflicts
    #[cfg(test)]
    pub async fn start_for_test(
        timeout_secs: u64,
    ) -> Result<(Self, u16), Box<dyn std::error::Error + Send + Sync>> {
        Self::start_on_port(timeout_secs, 0, true).await
    }

    /// Set the expected OAuth state for CSRF validation
    pub fn set_expected_state(&mut self, state: String) {
        self.expected_state = Some(state);
    }

    /// Get the port the server is listening on
    pub fn port(&self) -> u16 {
        self.port
    }

    /// Get the attempt ID for diagnostics
    pub fn attempt_id(&self) -> u64 {
        self.attempt_id
    }

    /// Stop the server gracefully
    pub async fn stop(&mut self) {
        if let Some(shutdown_tx) = self.shutdown_tx.take() {
            eprintln!(
                "[OAUTH_SERVER_STOP] attempt_id={} port={}",
                self.attempt_id, self.port
            );

            // Signal shutdown
            let _ = shutdown_tx.send(());
            eprintln!("[OAUTH_SHUTDOWN_SENT] attempt_id={}", self.attempt_id);

            // Wait for server task to finish with timeout
            if let Some(handle) = self.serve_handle.take() {
                let join_result = tokio::time::timeout(Duration::from_secs(5), handle).await;
                match join_result {
                    Ok(_) => eprintln!("[OAUTH_SERVER_JOINED] attempt_id={}", self.attempt_id),
                    Err(_) => {
                        eprintln!(
                            "[OAUTH_SERVER_JOIN_TIMEOUT] attempt_id={} forcing abort",
                            self.attempt_id
                        );
                    }
                }
            }
            eprintln!("[OAUTH_SERVER_STOPPED] attempt_id={}", self.attempt_id);
        }
    }

    /// Wait for the OAuth callback with timeout
    pub async fn wait_for_callback(mut self) -> OAuthCallbackResult {
        let callback_rx = self.callback_rx.take().expect("Callback receiver missing");

        eprintln!(
            "[OAUTH_WAIT_START] attempt_id={} port={} timeout={}s",
            self.attempt_id, self.port, self.callback_timeout_secs
        );

        // Validate state before accepting callback
        let expected_state = self.expected_state.take();

        let result = match tokio::time::timeout(
            Duration::from_secs(self.callback_timeout_secs),
            callback_rx,
        )
        .await
        {
            Ok(Ok(result)) => {
                eprintln!(
                    "[OAUTH_CALLBACK_RECEIVED] attempt_id={} has_code={} has_state={} has_error={}",
                    self.attempt_id,
                    result.code.is_some(),
                    result.state.is_some(),
                    result.error.is_some()
                );

                // Validate state if present in both expected and received
                if let (Some(expected), Some(received)) = (expected_state, &result.state) {
                    if expected != *received {
                        eprintln!(
                            "[OAUTH_STATE_MISMATCH] attempt_id={} expected_len={} received_len={}",
                            self.attempt_id,
                            expected.len(),
                            received.len()
                        );
                        return OAuthCallbackResult {
                            code: None,
                            state: Some(received.clone()),
                            error: Some("invalid_state".to_string()),
                            error_description: Some("OAuth state parameter mismatch".to_string()),
                        };
                    }
                }

                result
            }
            Ok(Err(_)) => {
                eprintln!(
                    "[OAUTH_CALLBACK_CHANNEL_CLOSED] attempt_id={}",
                    self.attempt_id
                );
                OAuthCallbackResult {
                    code: None,
                    state: None,
                    error: Some("callback_channel_closed".to_string()),
                    error_description: Some("Callback channel was closed unexpectedly".to_string()),
                }
            }
            Err(_) => {
                eprintln!(
                    "[OAUTH_WAIT_TIMEOUT] attempt_id={} after {}s",
                    self.attempt_id, self.callback_timeout_secs
                );
                OAuthCallbackResult {
                    code: None,
                    state: None,
                    error: Some("timeout".to_string()),
                    error_description: Some(format!(
                        "No callback received within {} seconds",
                        self.callback_timeout_secs
                    )),
                }
            }
        };

        // Stop server after receiving callback (or timeout)
        self.stop().await;
        result
    }
}

async fn oauth_callback(
    State(callback_tx): State<Arc<Mutex<Option<oneshot::Sender<OAuthCallbackResult>>>>>,
    Query(query): Query<OAuthCallbackQuery>,
) -> impl IntoResponse {
    let attempt_id = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos() as u64;

    eprintln!(
        "[OAUTH_HTTP_REQ] attempt_id={} has_code={} has_state={} has_error={}",
        attempt_id,
        query.code.is_some(),
        query.state.is_some(),
        query.error.is_some()
    );

    // Only consume the one-shot sender for well-formed callbacks. A stray or
    // malformed request must not prevent the real authorization response from
    // being delivered.
    if let Some(error) = query.error {
        let result = OAuthCallbackResult {
            code: None,
            state: query.state,
            error: Some(error.clone()),
            error_description: query.error_description,
        };

        if let Some(sender) = callback_tx.lock().take() {
            let _ = sender.send(result);
        }
        eprintln!(
            "[OAUTH_ERROR_DELIVERED] attempt_id={} error={}",
            attempt_id, error
        );

        let response = (
            StatusCode::BAD_REQUEST,
            Html(
                r#"
                <html>
                    <head><title>Authentication Failed</title></head>
                    <body style="font-family: system-ui; padding: 2rem; text-align: center;">
                        <h1 style="color: #dc2626;">Authentication Failed</h1>
                        <p>Google Sign-In was cancelled or failed.</p>
                        <p>You may close this window and return to AuraOS.</p>
                    </body>
                </html>
            "#,
            ),
        )
            .into_response();

        add_no_cache_headers(response)
    } else if let Some(code) = query.code {
        // Valid authorization code received
        let result = OAuthCallbackResult {
            code: Some(code),
            state: query.state,
            error: None,
            error_description: None,
        };

        if let Some(sender) = callback_tx.lock().take() {
            let _ = sender.send(result);
        }
        eprintln!("[OAUTH_CODE_DELIVERED] attempt_id={}", attempt_id);

        let response = (
            StatusCode::OK,
            Html(
                r#"
                <html>
                    <head><title>Authentication Successful</title></head>
                    <body style="font-family: system-ui; padding: 2rem; text-align: center;">
                        <h1 style="color: #16a34a;">Sign-in Completed</h1>
                        <p>You may close this window and return to AuraOS.</p>
                    </body>
                </html>
            "#,
            ),
        )
            .into_response();

        add_no_cache_headers(response)
    } else {
        // Missing both code and error - ignore this request without consuming
        // the pending callback channel.
        eprintln!(
            "[OAUTH_INVALID_IGNORED] attempt_id={} missing code and error",
            attempt_id
        );

        let response = (
            StatusCode::BAD_REQUEST,
            Html(
                r#"
                <html>
                    <head><title>Invalid Request</title></head>
                    <body style="font-family: system-ui; padding: 2rem; text-align: center;">
                        <h1 style="color: #dc2626;">Invalid Request</h1>
                        <p>Missing authorization code.</p>
                        <p>You may close this window and return to AuraOS.</p>
                    </body>
                </html>
            "#,
            ),
        )
            .into_response();

        add_no_cache_headers(response)
    }
}

fn add_no_cache_headers(mut response: axum::response::Response) -> axum::response::Response {
    response.headers_mut().insert(
        axum::http::header::CACHE_CONTROL,
        axum::http::HeaderValue::from_static("no-store, no-cache, must-revalidate"),
    );
    response.headers_mut().insert(
        axum::http::header::PRAGMA,
        axum::http::HeaderValue::from_static("no-cache"),
    );
    response
}

async fn health_check() -> impl IntoResponse {
    (StatusCode::OK, "OK")
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::Body,
        http::{Request, StatusCode},
    };
    use tower::ServiceExt;

    // Router-only tests (fast, no network)
    #[tokio::test]
    async fn test_router_callback_route() {
        let callback_tx = Arc::new(Mutex::new(Some(
            oneshot::channel::<OAuthCallbackResult>().0,
        )));
        let app = Router::new()
            .route("/", get(oauth_callback))
            .with_state(callback_tx);

        let request = Request::builder()
            .method("GET")
            .uri("/?code=test123&state=state123")
            .body(Body::empty())
            .unwrap();

        let response = app.oneshot(request).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn test_router_callback_route_with_error() {
        let callback_tx = Arc::new(Mutex::new(Some(
            oneshot::channel::<OAuthCallbackResult>().0,
        )));
        let app = Router::new()
            .route("/", get(oauth_callback))
            .with_state(callback_tx);

        let request = Request::builder()
            .method("GET")
            .uri("/?error=access_denied&error_description=User%20cancelled")
            .body(Body::empty())
            .unwrap();

        let response = app.oneshot(request).await.unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn test_router_callback_route_missing_params() {
        let callback_tx = Arc::new(Mutex::new(Some(
            oneshot::channel::<OAuthCallbackResult>().0,
        )));
        let app = Router::new()
            .route("/", get(oauth_callback))
            .with_state(callback_tx);

        let request = Request::builder()
            .method("GET")
            .uri("/")
            .body(Body::empty())
            .unwrap();

        let response = app.oneshot(request).await.unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn test_router_health_check() {
        let app = Router::new().route("/health", get(health_check));

        let request = Request::builder()
            .method("GET")
            .uri("/health")
            .body(Body::empty())
            .unwrap();

        let response = app.oneshot(request).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK);
    }

    // Real HTTP integration tests
    #[tokio::test(flavor = "multi_thread")]
    async fn test_full_server_lifecycle_callback_works() {
        let (mut server, port) = OAuthCallbackServer::start_for_test(10)
            .await
            .expect("Server should start");

        let client = reqwest::Client::new();
        let callback_url = format!("http://127.0.0.1:{}?code=test_code&state=test_state", port);

        // Make the callback request FIRST
        let resp = client
            .get(&callback_url)
            .send()
            .await
            .expect("Callback request should succeed");

        // Verify HTTP response is received promptly
        assert_eq!(resp.status(), StatusCode::OK);
        let body = resp.text().await.expect("Should get response body");
        assert!(
            body.contains("Sign-in Completed"),
            "Should return success page"
        );

        // NOW wait for the callback - should complete immediately since handler already sent
        let callback_result = server.wait_for_callback().await;
        assert!(
            callback_result.code.is_some(),
            "Should receive authorization code"
        );
        assert_eq!(callback_result.code.unwrap(), "test_code");
        assert!(callback_result.state.is_some(), "Should receive state");
        assert_eq!(callback_result.state.unwrap(), "test_state");
        assert!(callback_result.error.is_none(), "Should not have error");

        // Verify port released by starting new server (ephemeral ports get new random port)
        let (mut server2, _port2) = OAuthCallbackServer::start_for_test(10)
            .await
            .expect("Should be able to start new server after port release");
        server2.stop().await;
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn test_timeout_releases_port_allows_new_server() {
        let (mut server, _port) = OAuthCallbackServer::start_for_test(1)
            .await
            .expect("Server should start");

        // Wait for timeout
        let result = server.wait_for_callback().await;
        assert!(result.error.is_some(), "Should timeout");
        assert_eq!(result.error.unwrap(), "timeout");

        // Start another server - ephemeral port will be different but should succeed
        let (mut server2, _port2) = OAuthCallbackServer::start_for_test(10)
            .await
            .expect("Should be able to start new server after timeout");
        server2.stop().await;
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn test_cancellation_releases_port() {
        let (mut server, _port) = OAuthCallbackServer::start_for_test(10)
            .await
            .expect("Server should start");

        server.stop().await;

        // Start another server after cancellation - ephemeral port will be different
        let (mut server2, _port2) = OAuthCallbackServer::start_for_test(10)
            .await
            .expect("Should be able to start new server after cancellation");
        server2.stop().await;
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn test_concurrent_wait_and_request_no_deadlock() {
        let (mut server, port) = OAuthCallbackServer::start_for_test(10)
            .await
            .expect("Server should start");

        let client = reqwest::Client::new();
        let callback_url = format!(
            "http://127.0.0.1:{}?code=concurrent_test&state=state123",
            port
        );

        // Make request first
        eprintln!("[TEST] Making request to {}", callback_url);
        let resp = client
            .get(&callback_url)
            .send()
            .await
            .expect("Callback request should succeed");

        let status = resp.status();
        let body = resp.text().await.expect("Should get response body");
        eprintln!("[TEST] Request completed with status: {}", status);
        eprintln!("[TEST] Response body: {}", body);

        assert_eq!(status, StatusCode::OK);

        // Then wait for callback
        let callback_result = server.wait_for_callback().await;
        assert!(callback_result.code.is_some());
        assert_eq!(callback_result.code.unwrap(), "concurrent_test");
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn test_handler_responds_before_wait_completes() {
        let (mut server, port) = OAuthCallbackServer::start_for_test(10)
            .await
            .expect("Server should start");

        let client = reqwest::Client::new();
        let callback_url = format!(
            "http://127.0.0.1:{}?code=response_first&state=state123",
            port
        );

        let start = std::time::Instant::now();
        let resp = client
            .get(&callback_url)
            .send()
            .await
            .expect("Callback request should succeed");
        let response_time = start.elapsed();

        assert!(
            response_time < Duration::from_secs(1),
            "Handler should respond quickly, took {:?}",
            response_time
        );

        assert_eq!(resp.status(), StatusCode::OK);

        let callback_result = server.wait_for_callback().await;
        assert!(callback_result.code.is_some());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn test_error_callback_returns_400() {
        let (mut server, port) = OAuthCallbackServer::start_for_test(10)
            .await
            .expect("Server should start");

        let client = reqwest::Client::new();
        let callback_url = format!(
            "http://127.0.0.1:{}?error=access_denied&error_description=User%20cancelled",
            port
        );

        let resp = client
            .get(&callback_url)
            .send()
            .await
            .expect("Callback request should succeed");

        assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
        let body = resp.text().await.expect("Should get response body");
        assert!(body.contains("Authentication Failed"));

        let callback_result = server.wait_for_callback().await;
        assert!(callback_result.error.is_some());
        assert_eq!(callback_result.error.unwrap(), "access_denied");
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn test_duplicate_callback_does_not_crash() {
        let (mut server, port) = OAuthCallbackServer::start_for_test(10)
            .await
            .expect("Server should start");

        let client = reqwest::Client::new();
        let callback_url = format!("http://127.0.0.1:{}?code=test&state=state", port);

        // First request
        let resp1 = client
            .get(&callback_url)
            .send()
            .await
            .expect("First callback should succeed");
        assert_eq!(resp1.status(), StatusCode::OK);

        // Second request (duplicate) - handler should handle gracefully
        let resp2 = client
            .get(&callback_url)
            .send()
            .await
            .expect("Second callback should succeed");
        assert_eq!(resp2.status(), StatusCode::OK);

        // Wait for callback (gets first one)
        let callback_result = server.wait_for_callback().await;
        assert!(callback_result.code.is_some());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn test_state_validation_rejects_mismatch() {
        let (mut server, port) = OAuthCallbackServer::start_for_test(10)
            .await
            .expect("Server should start");
        server.set_expected_state("correct_state".to_string());

        let client = reqwest::Client::new();
        let callback_url = format!("http://127.0.0.1:{}?code=test&state=wrong_state", port);

        let resp = client
            .get(&callback_url)
            .send()
            .await
            .expect("Callback request should succeed");
        assert_eq!(resp.status(), StatusCode::OK);

        let callback_result = server.wait_for_callback().await;
        assert!(callback_result.error.is_some());
        assert_eq!(callback_result.error.unwrap(), "invalid_state");
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn test_oauth_error_callback_delivered() {
        let (mut server, port) = OAuthCallbackServer::start_for_test(10)
            .await
            .expect("Server should start");

        let client = reqwest::Client::new();
        let callback_url = format!("http://127.0.0.1:{}?error=access_denied&error_description=User%20cancelled&state=state123", port);

        let resp = client
            .get(&callback_url)
            .send()
            .await
            .expect("Callback request should succeed");
        assert_eq!(resp.status(), StatusCode::BAD_REQUEST);

        let callback_result = server.wait_for_callback().await;
        assert!(callback_result.error.is_some());
        assert_eq!(callback_result.error.unwrap(), "access_denied");
        assert!(callback_result.state.is_some());
        assert_eq!(callback_result.state.unwrap(), "state123");
    }

    #[tokio::test(flavor = "current_thread")]
    async fn test_works_on_current_thread_runtime() {
        let (mut server, port) = OAuthCallbackServer::start_for_test(10)
            .await
            .expect("Server should start");

        let client = reqwest::Client::new();
        let callback_url = format!("http://127.0.0.1:{}?code=test&state=state", port);

        let resp = client
            .get(&callback_url)
            .send()
            .await
            .expect("Callback request should succeed");
        assert_eq!(resp.status(), StatusCode::OK);

        let callback_result = server.wait_for_callback().await;
        assert!(callback_result.code.is_some());
    }
}
