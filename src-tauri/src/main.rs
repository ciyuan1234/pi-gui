#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod pi_rpc;

use pi_rpc::{
    delete_pi_session, expand_tilde, list_pi_sessions, EnvStatus, MetaInfo, PiRpcState,
    SessionSummary,
};
use serde_json::Value;
use std::collections::HashSet;
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State};

fn allowed_rpc_command(cmd_type: &str) -> bool {
    let allowed: HashSet<&'static str> = [
        "prompt",
        "steer",
        "follow_up",
        "abort",
        "clear_queue",
        "new_session",
        "get_state",
        "get_messages",
        "get_entries",
        "get_tree",
        "get_session_stats",
        "set_model",
        "cycle_model",
        "get_available_models",
        "set_thinking_level",
        "cycle_thinking_level",
        "get_available_thinking_levels",
        "set_steering_mode",
        "set_follow_up_mode",
        "compact",
        "set_auto_compaction",
        "set_auto_retry",
        "abort_retry",
        "switch_session",
        "fork",
        "clone",
        "get_fork_messages",
        "get_last_assistant_text",
        "set_session_name",
        "get_commands",
        "export_html",
    ]
    .into_iter()
    .collect();
    allowed.contains(cmd_type)
}

#[tauri::command]
fn get_meta(state: State<'_, PiRpcState>) -> MetaInfo {
    state.meta()
}

#[tauri::command]
fn check_env() -> EnvStatus {
    PiRpcState::check_env()
}

fn is_valid_provider(provider: &str) -> bool {
    !provider.is_empty()
        && provider.len() <= 64
        && provider
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

#[tauri::command]
fn auth_list_logged_in() -> Vec<String> {
    let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
    let agent_dir = std::env::var("PI_CODING_AGENT_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from(&home).join(".pi").join("agent"));
    let auth_path = agent_dir.join("auth.json");
    let Ok(raw) = std::fs::read_to_string(auth_path) else {
        return vec![];
    };
    let Ok(val) = serde_json::from_str::<Value>(&raw) else {
        return vec![];
    };
    // Only return provider keys — NEVER expose secrets/tokens to the webview.
    let mut keys: Vec<String> = val
        .as_object()
        .map(|obj| obj.keys().cloned().collect())
        .unwrap_or_default();
    keys.sort();
    keys
}

#[tauri::command]
async fn auth_login(
    app: AppHandle,
    state: State<'_, PiRpcState>,
    provider: String,
    api_key: Option<String>,
) -> Result<String, String> {
    let provider = provider.trim().to_string();
    if !is_valid_provider(&provider) {
        return Err("Invalid provider name".to_string());
    }
    let pi_bin = PiRpcState::resolve_pi_bin();

    if let Some(key) = api_key.map(|k| k.trim().to_string()).filter(|k| !k.is_empty()) {
        let bridge = state.inner().clone();
        return tauri::async_runtime::spawn_blocking(move || {
            let mut child = Command::new(&pi_bin)
                .args(["auth", "login", &provider, "--api-key"])
                .env("PATH", PiRpcState::enhanced_path())
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .stderr(Stdio::piped())
                .spawn()
                .map_err(|e| format!("Failed to run pi auth login: {e}"))?;

            if let Some(mut stdin) = child.stdin.take() {
                let _ = writeln!(stdin, "{key}");
            }
            let out = child.wait_with_output().map_err(|e| e.to_string())?;
            if !out.status.success() {
                let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
                let msg = if err.is_empty() {
                    String::from_utf8_lossy(&out.stdout).trim().to_string()
                } else {
                    err
                };
                return Err(if msg.is_empty() {
                    format!("pi auth login failed (status {:?})", out.status.code())
                } else {
                    msg
                });
            }
            let _ = bridge.start(app, None);
            Ok("api_key_saved".to_string())
        })
        .await
        .map_err(|e| e.to_string())?;
    }

    // OAuth interactive login: launch in system terminal so browser callback works cleanly.
    #[cfg(target_os = "macos")]
    {
        let script = format!(
            "tell application \"Terminal\" to do script \"{} auth login {}\"\ntell application \"Terminal\" to activate",
            pi_bin.replace('"', "\\\""),
            provider
        );
        Command::new("osascript")
            .args(["-e", &script])
            .spawn()
            .map_err(|e| format!("Failed to open Terminal: {e}"))?;
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args(["/c", "start", "", &pi_bin, "auth", "login", &provider])
            .spawn()
            .map_err(|e| format!("Failed to open terminal: {e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        let shell_cmd = format!("{pi_bin} auth login {provider}; read -p 'Press Enter to close...'");
        Command::new("x-terminal-emulator")
            .args(["-e", "sh", "-c", &shell_cmd])
            .spawn()
            .map_err(|e| format!("Failed to open terminal: {e}"))?;
    }

    Ok("terminal_opened".to_string())
}

#[tauri::command]
async fn auth_logout(
    app: AppHandle,
    state: State<'_, PiRpcState>,
    provider: String,
) -> Result<(), String> {
    let provider = provider.trim().to_string();
    if !is_valid_provider(&provider) {
        return Err("Invalid provider name".to_string());
    }
    let pi_bin = PiRpcState::resolve_pi_bin();
    let bridge = state.inner().clone();

    tauri::async_runtime::spawn_blocking(move || {
        let out = Command::new(&pi_bin)
            .args(["auth", "logout", &provider])
            .env("PATH", PiRpcState::enhanced_path())
            .output()
            .map_err(|e| format!("Failed to run pi auth logout: {e}"))?;
        if !out.status.success() {
            let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
            return Err(if err.is_empty() {
                format!("pi auth logout failed (status {:?})", out.status.code())
            } else {
                err
            });
        }
        let _ = bridge.start(app, None);
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn auth_check(provider: String) -> Result<Value, String> {
    let provider = provider.trim().to_string();
    if !is_valid_provider(&provider) {
        return Err("Invalid provider name".to_string());
    }
    let pi_bin = PiRpcState::resolve_pi_bin();
    tauri::async_runtime::spawn_blocking(move || {
        // NEVER pass --credentials so secrets never leave the CLI process.
        let out = Command::new(&pi_bin)
            .args(["auth", "check", "--provider", &provider, "--json"])
            .env("PATH", PiRpcState::enhanced_path())
            .output()
            .map_err(|e| format!("Failed to run pi auth check: {e}"))?;
        let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if let Ok(parsed) = serde_json::from_str::<Value>(&text) {
            return Ok(parsed);
        }
        let code_status = match out.status.code() {
            Some(0) => "ready",
            Some(2) => "invalid",
            _ => "not_ready",
        };
        Ok(serde_json::json!({ "provider": provider, "status": code_status }))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn trigger_dictation() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        // Trigger macOS native Dictation menu item (Edit -> Start Dictation...)
        let script = r#"
tell application "System Events"
  tell process "pi-gui"
    set frontmost to true
    try
      click menu item "Start Dictation…" of menu "Edit" of menu bar 1
    on error
      try
        click menu item "开始听写…" of menu "编辑" of menu bar 1
      on error
        key code 63
        delay 0.08
        key code 63
      end try
    end try
  end tell
end tell
"#;
        Command::new("osascript")
            .args(["-e", script])
            .spawn()
            .map_err(|e| format!("Failed to trigger dictation: {e}"))?;
        return Ok(());
    }
    #[cfg(not(target_os = "macos"))]
    {
        Err("System dictation trigger is currently supported on macOS only.".to_string())
    }
}

#[tauri::command]
fn list_pi_extensions() -> Vec<Value> {
    let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
    let agent_dir = std::env::var("PI_CODING_AGENT_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from(&home).join(".pi").join("agent"));
    let ext_dir = agent_dir.join("extensions");
    let Ok(entries) = std::fs::read_dir(&ext_dir) else {
        return vec![];
    };
    let mut items = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|s| s.to_str()) else {
            continue;
        };
        if !name.ends_with(".ts") && !name.ends_with(".js") && !name.ends_with(".mjs") {
            continue;
        }
        let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
        items.push(serde_json::json!({
            "name": name,
            "path": path.to_string_lossy(),
            "size": size,
            "enabled": !name.ends_with(".disabled"),
        }));
    }
    items.sort_by(|a, b| {
        a.get("name")
            .and_then(Value::as_str)
            .cmp(&b.get("name").and_then(Value::as_str))
    });
    items
}

#[tauri::command]
async fn probe_openai_gateway(base_url: String) -> Result<Value, String> {
    let trimmed = base_url.trim().trim_end_matches('/').to_string();
    if !trimmed.starts_with("http://127.0.0.1:")
        && !trimmed.starts_with("http://localhost:")
        && !trimmed.starts_with("https://")
        && !trimmed.starts_with("http://")
    {
        return Err("Invalid gateway URL".to_string());
    }
    let models_url = if trimmed.ends_with("/v1") {
        format!("{trimmed}/models")
    } else {
        format!("{trimmed}/v1/models")
    };

    tauri::async_runtime::spawn_blocking(move || {
        let out = Command::new("curl")
            .args(["-sS", "--max-time", "3", &models_url])
            .output()
            .map_err(|e| format!("Failed to probe gateway: {e}"))?;
        if !out.status.success() {
            return Ok(serde_json::json!({
                "ok": false,
                "url": models_url,
                "error": "offline",
                "count": 0,
                "groups": {}
            }));
        }
        let body = String::from_utf8_lossy(&out.stdout);
        let Ok(parsed) = serde_json::from_str::<Value>(&body) else {
            return Ok(serde_json::json!({
                "ok": false,
                "url": models_url,
                "error": "invalid_json",
                "count": 0,
                "groups": {}
            }));
        };
        let arr = parsed
            .get("data")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        let mut groups: std::collections::BTreeMap<String, usize> = std::collections::BTreeMap::new();
        for m in &arr {
            let owner = m
                .get("owned_by")
                .and_then(Value::as_str)
                .unwrap_or("default")
                .to_string();
            *groups.entry(owner).or_insert(0) += 1;
        }
        Ok(serde_json::json!({
            "ok": true,
            "url": models_url,
            "count": arr.len(),
            "groups": groups
        }))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn install_pi(app: AppHandle, state: State<'_, PiRpcState>) -> Result<String, String> {
    let npm_bin = PiRpcState::check_env()
        .npm_bin
        .ok_or_else(|| "npm not found. Please install Node.js >= 20 first.".to_string())?;
    let bridge = state.inner().clone();

    tauri::async_runtime::spawn_blocking(move || {
        let mut child = Command::new(&npm_bin)
            .args(["install", "-g", "@earendil-works/pi-coding-agent"])
            .env("PATH", PiRpcState::enhanced_path())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("Failed to run npm: {e}"))?;

        if let Some(stdout) = child.stdout.take() {
            let app_out = app.clone();
            std::thread::spawn(move || {
                for line in BufReader::new(stdout).lines().map_while(Result::ok) {
                    let _ = app_out.emit("pi-install-log", serde_json::json!({ "line": line }));
                }
            });
        }
        if let Some(stderr) = child.stderr.take() {
            let app_err = app.clone();
            std::thread::spawn(move || {
                for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                    let _ = app_err.emit("pi-install-log", serde_json::json!({ "line": line }));
                }
            });
        }

        let status = child.wait().map_err(|e| e.to_string())?;
        if !status.success() {
            return Err(format!("npm install exited with status {:?}", status.code()));
        }
        bridge.start(app, None)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn list_sessions() -> Vec<SessionSummary> {
    list_pi_sessions(80)
}

#[tauri::command]
fn delete_session(session_path: String) -> Result<(), String> {
    delete_pi_session(&session_path)
}

#[tauri::command]
async fn rpc_send(state: State<'_, PiRpcState>, payload: Value) -> Result<Value, String> {
    let cmd_type = payload
        .get("type")
        .and_then(Value::as_str)
        .ok_or_else(|| "Missing RPC command type".to_string())?
        .to_string();

    if !allowed_rpc_command(&cmd_type) {
        return Err(format!("Unsupported RPC command: {cmd_type}"));
    }

    let timeout_ms = if cmd_type == "compact" { 180_000 } else { 60_000 };
    let bridge = state.inner().clone();
    // Run blocking stdin/stdout wait off the async runtime.
    let result = tauri::async_runtime::spawn_blocking(move || bridge.send_command(payload, timeout_ms))
        .await
        .map_err(|e| e.to_string())??;
    Ok(result)
}

#[tauri::command]
fn extension_ui_respond(state: State<'_, PiRpcState>, payload: Value) -> Result<(), String> {
    if payload.get("type").and_then(Value::as_str) != Some("extension_ui_response") {
        return Err("Invalid extension_ui_response".to_string());
    }
    state.send_raw(payload)
}

#[tauri::command]
async fn restart_pi(
    app: AppHandle,
    state: State<'_, PiRpcState>,
    cwd: Option<String>,
) -> Result<String, String> {
    let next_cwd = cwd.map(|s| expand_tilde(&s));
    let bridge = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || bridge.start(app, next_cwd))
        .await
        .map_err(|e| e.to_string())?
}

fn default_cwd() -> PathBuf {
    if let Ok(home) = std::env::var("HOME") {
        let p = PathBuf::from(home);
        if p.is_dir() {
            return p;
        }
    }
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

fn main() {
    let state = PiRpcState::new(default_cwd());

    let app = tauri::Builder::default()
        .manage(state)
        .setup(|app| {
            #[cfg(target_os = "windows")]
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_decorations(false);
            }
            let handle = app.handle().clone();
            let st = app.state::<PiRpcState>();
            if let Err(err) = st.start(handle, None) {
                eprintln!("[pi-gui] initial pi spawn failed: {err}");
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_meta,
            check_env,
            install_pi,
            auth_list_logged_in,
            auth_login,
            auth_logout,
            auth_check,
            list_pi_extensions,
            probe_openai_gateway,
            trigger_dictation,
            list_sessions,
            delete_session,
            rpc_send,
            extension_ui_respond,
            restart_pi
        ])
        .build(tauri::generate_context!())
        .expect("error while building pi desktop app");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            app_handle.state::<PiRpcState>().stop();
        }
    });
}
