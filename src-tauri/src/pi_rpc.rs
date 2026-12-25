use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, VecDeque};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionSummary {
    pub path: String,
    pub id: String,
    pub cwd: String,
    pub timestamp: String,
    #[serde(rename = "mtimeMs")]
    pub mtime_ms: u64,
    pub size: u64,
    pub name: String,
    pub preview: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct MetaInfo {
    pub cwd: String,
    pub running: bool,
    #[serde(rename = "piFound")]
    pub pi_found: bool,
    #[serde(rename = "npmFound")]
    pub npm_found: bool,
    #[serde(rename = "stderrTail")]
    pub stderr_tail: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct EnvStatus {
    #[serde(rename = "piFound")]
    pub pi_found: bool,
    #[serde(rename = "piBin")]
    pub pi_bin: Option<String>,
    #[serde(rename = "npmFound")]
    pub npm_found: bool,
    #[serde(rename = "npmBin")]
    pub npm_bin: Option<String>,
}

struct BridgeInner {
    child: Option<Child>,
    stdin: Option<ChildStdin>,
    cwd: PathBuf,
    running: bool,
    stopping: bool,
    stderr_lines: VecDeque<String>,
}

#[derive(Clone)]
pub struct PiRpcState {
    inner: Arc<Mutex<BridgeInner>>,
    pending: Arc<Mutex<HashMap<String, mpsc::Sender<Result<Value, String>>>>>,
    next_id: Arc<AtomicU64>,
}

impl PiRpcState {
    pub fn new(initial_cwd: PathBuf) -> Self {
        Self {
            inner: Arc::new(Mutex::new(BridgeInner {
                child: None,
                stdin: None,
                cwd: initial_cwd,
                running: false,
                stopping: false,
                stderr_lines: VecDeque::with_capacity(120),
            })),
            pending: Arc::new(Mutex::new(HashMap::new())),
            next_id: Arc::new(AtomicU64::new(1)),
        }
    }

    pub fn find_bin(name: &str, env_override: Option<&str>) -> Option<String> {
        if let Some(var) = env_override {
            if let Ok(bin) = std::env::var(var) {
                if !bin.trim().is_empty() && Path::new(bin.trim()).exists() {
                    return Some(bin.trim().to_string());
                }
            }
        }
        let mut candidates: Vec<PathBuf> = vec![
            PathBuf::from(format!("/opt/homebrew/bin/{name}")),
            PathBuf::from(format!("/usr/local/bin/{name}")),
        ];
        if let Ok(home) = std::env::var("HOME") {
            candidates.push(PathBuf::from(format!("{home}/.local/bin/{name}")));
        }
        for c in candidates {
            if c.is_file() {
                return Some(c.to_string_lossy().to_string());
            }
        }
        // Fallback: search PATH
        let path_env = Self::enhanced_path();
        for dir in path_env.split(':') {
            if dir.is_empty() {
                continue;
            }
            let p = Path::new(dir).join(name);
            if p.is_file() {
                return Some(p.to_string_lossy().to_string());
            }
        }
        None
    }

    pub fn resolve_pi_bin() -> String {
        Self::find_bin("pi", Some("PI_BIN")).unwrap_or_else(|| "pi".to_string())
    }

    pub fn check_env() -> EnvStatus {
        let pi_bin = Self::find_bin("pi", Some("PI_BIN"));
        let npm_bin = Self::find_bin("npm", None);
        EnvStatus {
            pi_found: pi_bin.is_some(),
            pi_bin,
            npm_found: npm_bin.is_some(),
            npm_bin,
        }
    }

    pub fn enhanced_path() -> String {
        let mut parts: Vec<String> = Vec::new();
        if let Ok(home) = std::env::var("HOME") {
            parts.push(format!("{home}/.local/bin"));
            parts.push(format!("{home}/.cargo/bin"));
        }
        parts.push("/opt/homebrew/bin".to_string());
        parts.push("/usr/local/bin".to_string());
        if let Ok(existing) = std::env::var("PATH") {
            parts.push(existing);
        }
        parts.join(":")
    }

    pub fn start(&self, app: AppHandle, cwd: Option<PathBuf>) -> Result<String, String> {
        self.stop();

        let target_cwd = {
            let mut inner = self.inner.lock().map_err(|e| e.to_string())?;
            if let Some(dir) = cwd {
                inner.cwd = dir;
            }
            inner.stopping = false;
            inner.stderr_lines.clear();
            inner.cwd.clone()
        };

        if !target_cwd.is_dir() {
            return Err(format!("Directory not found: {}", target_cwd.display()));
        }

        let pi_bin = Self::resolve_pi_bin();
        let mut cmd = Command::new(&pi_bin);
        cmd.args(["--mode", "rpc"])
            .current_dir(&target_cwd)
            .env("PATH", Self::enhanced_path())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Failed to start {pi_bin}: {e}"))?;

        let pid = child.id();
        let stdin = child.stdin.take();
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();

        {
            let mut inner = self.inner.lock().map_err(|e| e.to_string())?;
            inner.child = Some(child);
            inner.stdin = stdin;
            inner.running = true;
        }

        let _ = app.emit(
            "pi-status",
            serde_json::json!({
                "type": "process_start",
                "cwd": target_cwd.to_string_lossy(),
                "pid": pid
            }),
        );

        // Stdout reader: strict LF framing (never splits on U+2028/U+2029).
        if let Some(out) = stdout {
            let pending = Arc::clone(&self.pending);
            let inner = Arc::clone(&self.inner);
            let app_out = app.clone();
            thread::spawn(move || {
                let mut reader = BufReader::new(out);
                let mut buf = Vec::with_capacity(4096);
                loop {
                    buf.clear();
                    match reader.read_until(b'\n', &mut buf) {
                        Ok(0) => break,
                        Ok(_) => {
                            if buf.ends_with(b"\n") {
                                buf.pop();
                            }
                            if buf.ends_with(b"\r") {
                                buf.pop();
                            }
                            if buf.iter().all(|b| b.is_ascii_whitespace()) {
                                continue;
                            }
                            let Ok(line) = String::from_utf8(buf.clone()) else {
                                continue;
                            };
                            let Ok(record) = serde_json::from_str::<Value>(&line) else {
                                continue;
                            };
                            if record.get("type").and_then(Value::as_str) == Some("response") {
                                if let Some(id) = record.get("id").and_then(Value::as_str) {
                                    let sender = pending.lock().ok().and_then(|mut m| m.remove(id));
                                    if let Some(tx) = sender {
                                        let ok = record
                                            .get("success")
                                            .and_then(Value::as_bool)
                                            .unwrap_or(false);
                                        if ok {
                                            let _ = tx.send(Ok(record));
                                        } else {
                                            let msg = record
                                                .get("error")
                                                .and_then(Value::as_str)
                                                .unwrap_or("RPC command failed")
                                                .to_string();
                                            let _ = tx.send(Err(msg));
                                        }
                                        continue;
                                    }
                                }
                            }
                            let _ = app_out.emit("pi-event", record);
                        }
                        Err(_) => break,
                    }
                }

                // Process exited / stdout closed
                let (expected, exit_code, stderr_tail) = {
                    let mut st = match inner.lock() {
                        Ok(s) => s,
                        Err(_) => return,
                    };
                    st.running = false;
                    st.stdin = None;
                    let code = st.child.as_mut().and_then(|c| c.wait().ok()).and_then(|s| s.code());
                    st.child = None;
                    let tail: Vec<String> = st.stderr_lines.iter().rev().take(10).cloned().collect();
                    (st.stopping, code, tail)
                };

                if let Ok(mut map) = pending.lock() {
                    for (_, tx) in map.drain() {
                        let _ = tx.send(Err("pi process exited".to_string()));
                    }
                }

                let _ = app_out.emit(
                    "pi-status",
                    serde_json::json!({
                        "type": "process_exit",
                        "code": exit_code,
                        "expected": expected,
                        "stderrTail": stderr_tail
                    }),
                );
            });
        }

        // Stderr reader
        if let Some(err_stream) = stderr {
            let inner = Arc::clone(&self.inner);
            let app_err = app;
            thread::spawn(move || {
                let reader = BufReader::new(err_stream);
                for line in reader.lines().map_while(Result::ok) {
                    if line.trim().is_empty() {
                        continue;
                    }
                    if let Ok(mut st) = inner.lock() {
                        if st.stderr_lines.len() >= 100 {
                            st.stderr_lines.pop_front();
                        }
                        st.stderr_lines.push_back(line.clone());
                    }
                    let _ = app_err.emit("pi-stderr", serde_json::json!({ "line": line }));
                }
            });
        }

        Ok(target_cwd.to_string_lossy().to_string())
    }

    pub fn stop(&self) {
        let mut child_opt = None;
        if let Ok(mut inner) = self.inner.lock() {
            inner.stopping = true;
            inner.running = false;
            inner.stdin.take(); // Drop stdin -> EOF for graceful shutdown
            child_opt = inner.child.take();
        }
        if let Some(mut child) = child_opt {
            for _ in 0..10 {
                if let Ok(Some(_)) = child.try_wait() {
                    return;
                }
                thread::sleep(Duration::from_millis(50));
            }
            let _ = child.kill();
            let _ = child.wait();
        }
    }

    pub fn meta(&self) -> MetaInfo {
        let env = Self::check_env();
        let Ok(inner) = self.inner.lock() else {
            return MetaInfo {
                cwd: String::new(),
                running: false,
                pi_found: env.pi_found,
                npm_found: env.npm_found,
                stderr_tail: vec![],
            };
        };
        MetaInfo {
            cwd: inner.cwd.to_string_lossy().to_string(),
            running: inner.running,
            pi_found: env.pi_found,
            npm_found: env.npm_found,
            stderr_tail: inner.stderr_lines.iter().cloned().collect(),
        }
    }

    pub fn send_command(&self, mut payload: Value, timeout_ms: u64) -> Result<Value, String> {
        let id = payload
            .get("id")
            .and_then(Value::as_str)
            .map(str::to_string)
            .unwrap_or_else(|| format!("req-{}", self.next_id.fetch_add(1, Ordering::Relaxed)));

        if let Some(obj) = payload.as_object_mut() {
            obj.insert("id".to_string(), Value::String(id.clone()));
        }

        let encoded = format!("{}\n", serde_json::to_string(&payload).map_err(|e| e.to_string())?);
        let (tx, rx) = mpsc::channel();
        self.pending
            .lock()
            .map_err(|e| e.to_string())?
            .insert(id.clone(), tx);

        let write_result = {
            let mut inner = self.inner.lock().map_err(|e| e.to_string())?;
            if let Some(stdin) = inner.stdin.as_mut() {
                stdin
                    .write_all(encoded.as_bytes())
                    .and_then(|_| stdin.flush())
                    .map_err(|e| e.to_string())
            } else {
                Err("Pi RPC process is not running".to_string())
            }
        };

        if let Err(err) = write_result {
            if let Ok(mut map) = self.pending.lock() {
                map.remove(&id);
            }
            return Err(err);
        }

        match rx.recv_timeout(Duration::from_millis(timeout_ms)) {
            Ok(res) => res,
            Err(_) => {
                if let Ok(mut map) = self.pending.lock() {
                    map.remove(&id);
                }
                Err(format!("RPC timeout after {timeout_ms}ms"))
            }
        }
    }

    pub fn send_raw(&self, payload: Value) -> Result<(), String> {
        let encoded = format!("{}\n", serde_json::to_string(&payload).map_err(|e| e.to_string())?);
        let mut inner = self.inner.lock().map_err(|e| e.to_string())?;
        if let Some(stdin) = inner.stdin.as_mut() {
            stdin
                .write_all(encoded.as_bytes())
                .and_then(|_| stdin.flush())
                .map_err(|e| e.to_string())
        } else {
            Err("Pi RPC process is not running".to_string())
        }
    }
}

pub fn expand_tilde(input: &str) -> PathBuf {
    let trimmed = input.trim();
    if trimmed == "~" {
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home);
        }
    } else if let Some(rest) = trimmed.strip_prefix("~/") {
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home).join(rest);
        }
    }
    PathBuf::from(trimmed)
}

pub fn sessions_root_dir() -> PathBuf {
    let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
    let agent_dir = std::env::var("PI_CODING_AGENT_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from(&home).join(".pi").join("agent"));
    std::env::var("PI_CODING_AGENT_SESSION_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| agent_dir.join("sessions"))
}

pub fn delete_pi_session(session_path: &str) -> Result<(), String> {
    let root = std::fs::canonicalize(sessions_root_dir()).map_err(|e| e.to_string())?;
    let target = std::fs::canonicalize(Path::new(session_path)).map_err(|e| e.to_string())?;
    if !target.starts_with(&root) {
        return Err("Refusing to delete file outside Pi sessions directory".to_string());
    }
    if target.extension().and_then(|s| s.to_str()) != Some("jsonl") {
        return Err("Only .jsonl session files can be deleted".to_string());
    }
    std::fs::remove_file(target).map_err(|e| e.to_string())
}

pub fn list_pi_sessions(limit: usize) -> Vec<SessionSummary> {
    let sessions_root = sessions_root_dir();

    let mut files: Vec<(PathBuf, u64, u64)> = Vec::new();
    collect_jsonl(&sessions_root, 0, &mut files);
    files.sort_by(|a, b| b.1.cmp(&a.1));
    files.truncate(limit);

    files
        .into_iter()
        .map(|(path, mtime_ms, size)| parse_session_summary(path, mtime_ms, size))
        .collect()
}

fn collect_jsonl(dir: &Path, depth: usize, out: &mut Vec<(PathBuf, u64, u64)>) {
    if depth > 3 {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_jsonl(&path, depth + 1, out);
        } else if path.extension().and_then(|s| s.to_str()) == Some("jsonl") {
            if let Ok(meta) = entry.metadata() {
                let mtime_ms = meta
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|d| d.as_millis() as u64)
                    .unwrap_or(0);
                out.push((path, mtime_ms, meta.len()));
            }
        }
    }
}

fn parse_session_summary(path: PathBuf, mtime_ms: u64, size: u64) -> SessionSummary {
    let mut id = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_string();
    let mut cwd = String::new();
    let mut timestamp = String::new();
    let mut name = String::new();
    let mut preview = String::new();

    if let Ok(file) = std::fs::File::open(&path) {
        let mut reader = BufReader::new(file);
        let mut line = String::new();
        let mut read_bytes = 0usize;
        while read_bytes < 32_768 {
            line.clear();
            let Ok(n) = reader.read_line(&mut line) else {
                break;
            };
            if n == 0 {
                break;
            }
            read_bytes += n;
            let Ok(obj) = serde_json::from_str::<Value>(&line) else {
                continue;
            };
            match obj.get("type").and_then(Value::as_str) {
                Some("session") => {
                    if let Some(v) = obj.get("id").and_then(Value::as_str) {
                        id = v.to_string();
                    }
                    if let Some(v) = obj.get("cwd").and_then(Value::as_str) {
                        cwd = v.to_string();
                    }
                    if let Some(v) = obj.get("timestamp").and_then(Value::as_str) {
                        timestamp = v.to_string();
                    }
                }
                Some("session_info") => {
                    if let Some(v) = obj.get("name").and_then(Value::as_str) {
                        name = v.to_string();
                    }
                }
                Some("message") if preview.is_empty() => {
                    let role = obj
                        .get("message")
                        .and_then(|m| m.get("role"))
                        .and_then(Value::as_str);
                    if role == Some("user") {
                        let content = obj.get("message").and_then(|m| m.get("content"));
                        if let Some(s) = content.and_then(Value::as_str) {
                            preview = s.to_string();
                        } else if let Some(arr) = content.and_then(Value::as_array) {
                            for item in arr {
                                if item.get("type").and_then(Value::as_str) == Some("text") {
                                    if let Some(t) = item.get("text").and_then(Value::as_str) {
                                        preview = t.to_string();
                                        break;
                                    }
                                }
                            }
                        }
                    }
                }
                _ => {}
            }
        }
    }

    let cleaned_preview: String = preview
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(120)
        .collect();

    SessionSummary {
        path: path.to_string_lossy().to_string(),
        id,
        cwd,
        timestamp,
        mtime_ms,
        size,
        name,
        preview: cleaned_preview,
    }
}
