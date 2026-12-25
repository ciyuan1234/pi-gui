#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod pi_rpc;

use pi_rpc::{
    delete_pi_session, expand_tilde, list_pi_sessions, EnvStatus, MetaInfo, PiRpcState,
    SessionSummary,
};
use serde_json::Value;
use std::collections::HashSet;
use std::io::{BufRead, BufReader};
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
