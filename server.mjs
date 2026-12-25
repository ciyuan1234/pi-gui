#!/usr/bin/env node
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { PiRpcBridge } from "./lib/pi-rpc.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

const ALLOWED_RPC_TYPES = new Set([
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
]);

function parseArgs(argv) {
  const opts = {
    port: Number(process.env.PI_GUI_PORT || 0),
    cwd: process.cwd(),
    open: false,
    extraArgs: [],
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") {
      opts.extraArgs.push(...argv.slice(i + 1));
      break;
    } else if ((arg === "--port" || arg === "-p") && argv[i + 1]) {
      opts.port = Number(argv[++i]);
    } else if ((arg === "--cwd" || arg === "-C") && argv[i + 1]) {
      opts.cwd = path.resolve(argv[++i]);
    } else if (arg === "--open") {
      opts.open = true;
    } else if (arg === "--no-session") {
      opts.extraArgs.push("--no-session");
    } else if (arg === "--model" && argv[i + 1]) {
      opts.extraArgs.push("--model", argv[++i]);
    } else if (arg === "--provider" && argv[i + 1]) {
      opts.extraArgs.push("--provider", argv[++i]);
    } else if (arg === "--session-dir" && argv[i + 1]) {
      opts.extraArgs.push("--session-dir", argv[++i]);
    } else if (arg === "--help" || arg === "-h") {
      console.log(`pi-gui — minimal local GUI for Pi coding agent

Usage:
  node server.mjs [options] [-- <extra pi args>]

Options:
  --port, -p <num>       Local port on 127.0.0.1 (default: 4321 or auto)
  --cwd, -C <dir>        Working directory for Pi (default: current directory)
  --model <pattern>      Forwarded to pi --model
  --provider <name>      Forwarded to pi --provider
  --session-dir <dir>    Forwarded to pi --session-dir
  --no-session           Forwarded to pi --no-session
  --open                 Open default browser on startup
  --help, -h             Show this help
`);
      process.exit(0);
    }
  }

  return opts;
}

const config = parseArgs(process.argv.slice(2));
const sseClients = new Set();
const recentStderr = [];

function broadcast(eventName, data) {
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

let bridge = createBridge(config.cwd, config.extraArgs);

function createBridge(cwd, extraArgs) {
  const b = new PiRpcBridge({ cwd, extraArgs });
  b.on("event", (record) => {
    broadcast("pi", record);
  });
  b.on("status", (status) => {
    broadcast("status", status);
  });
  b.on("stderr", (line) => {
    recentStderr.push(line);
    if (recentStderr.length > 100) recentStderr.shift();
    broadcast("stderr", { line });
  });
  b.start();
  return b;
}

async function listPiSessions(limit = 40) {
  const agentDir = process.env.PI_CODING_AGENT_DIR || path.join(os.homedir(), ".pi", "agent");
  const sessionsRoot = process.env.PI_CODING_AGENT_SESSION_DIR || path.join(agentDir, "sessions");
  const found = [];

  async function walk(dir, depth = 0) {
    if (depth > 3) return;
    let entries;
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full, depth + 1);
      } else if (entry.isFile() && entry.name.endsWith(".jsonl")) {
        try {
          const stat = await fsp.stat(full);
          found.push({ path: full, mtimeMs: stat.mtimeMs, size: stat.size });
        } catch {
          // ignore
        }
      }
    }
  }

  await walk(sessionsRoot);
  found.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const top = found.slice(0, limit);

  const enriched = await Promise.all(
    top.map(async (item) => {
      let header = null;
      let sessionName = null;
      let preview = "";
      try {
        const handle = await fsp.open(item.path, "r");
        try {
          const buf = Buffer.alloc(Math.min(item.size, 32768));
          const { bytesRead } = await handle.read(buf, 0, buf.length, 0);
          const lines = buf.subarray(0, bytesRead).toString("utf8").split("\n");
          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const obj = JSON.parse(line);
              if (!header && obj.type === "session") {
                header = obj;
              } else if (obj.type === "session_info" && obj.name) {
                sessionName = obj.name;
              } else if (!preview && obj.type === "message" && obj.message?.role === "user") {
                const content = obj.message.content;
                if (typeof content === "string") {
                  preview = content;
                } else if (Array.isArray(content)) {
                  const textBlock = content.find((c) => c.type === "text" && c.text);
                  preview = textBlock?.text || "";
                }
              }
            } catch {
              // ignore partial trailing line
            }
          }
        } finally {
          await handle.close();
        }
      } catch {
        // ignore unreadable file
      }

      return {
        path: item.path,
        id: header?.id || path.basename(item.path, ".jsonl"),
        cwd: header?.cwd || "",
        timestamp: header?.timestamp || new Date(item.mtimeMs).toISOString(),
        mtimeMs: item.mtimeMs,
        size: item.size,
        name: sessionName || "",
        preview: preview.replace(/\s+/g, " ").trim().slice(0, 120),
      };
    })
  );

  return enriched;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function isLocalOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const u = new URL(origin);
    return u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "[::1]";
  } catch {
    return false;
  }
}

async function handleApi(req, res, url) {
  if (!isLocalOrigin(req)) {
    return sendJson(res, 403, { error: "Forbidden origin" });
  }

  if (req.method === "GET" && url.pathname === "/api/events") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.write(`event: ready\ndata: ${JSON.stringify({ cwd: bridge.cwd, running: bridge.running })}\n\n`);
    sseClients.add(res);

    const keepalive = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        clearInterval(keepalive);
        sseClients.delete(res);
      }
    }, 15_000);

    req.on("close", () => {
      clearInterval(keepalive);
      sseClients.delete(res);
    });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/meta") {
    return sendJson(res, 200, {
      cwd: bridge.cwd,
      running: bridge.running,
      extraArgs: bridge.extraArgs,
      stderrTail: recentStderr.slice(-20),
    });
  }

  if (req.method === "GET" && url.pathname === "/api/sessions") {
    const sessions = await listPiSessions(40);
    return sendJson(res, 200, { sessions });
  }

  if (req.method === "POST" && url.pathname === "/api/rpc") {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      return sendJson(res, 400, { success: false, error: err.message });
    }

    if (!body || typeof body.type !== "string" || !ALLOWED_RPC_TYPES.has(body.type)) {
      return sendJson(res, 400, {
        success: false,
        error: `Unsupported RPC command: ${body?.type}`,
      });
    }

    const timeoutMs = body.type === "compact" ? 180_000 : 60_000;
    try {
      const response = await bridge.sendCommand(body, timeoutMs);
      return sendJson(res, 200, response);
    } catch (err) {
      return sendJson(res, 500, { success: false, error: err.message });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/extension-ui") {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      return sendJson(res, 400, { success: false, error: err.message });
    }

    if (!body || body.type !== "extension_ui_response" || typeof body.id !== "string") {
      return sendJson(res, 400, { success: false, error: "Invalid extension_ui_response" });
    }

    try {
      bridge.sendRaw(body);
      return sendJson(res, 200, { success: true });
    } catch (err) {
      return sendJson(res, 500, { success: false, error: err.message });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/restart") {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      return sendJson(res, 400, { success: false, error: err.message });
    }

    const nextCwd = typeof body.cwd === "string" && body.cwd.trim()
      ? path.resolve(body.cwd.trim().replace(/^~(?=$|\/)/, os.homedir()))
      : bridge.cwd;

    try {
      const stat = await fsp.stat(nextCwd);
      if (!stat.isDirectory()) {
        return sendJson(res, 400, { success: false, error: "Path is not a directory" });
      }
    } catch {
      return sendJson(res, 400, { success: false, error: `Directory not found: ${nextCwd}` });
    }

    await bridge.stop();
    config.cwd = nextCwd;
    bridge = createBridge(nextCwd, config.extraArgs);
    return sendJson(res, 200, { success: true, cwd: nextCwd });
  }

  return sendJson(res, 404, { error: "Not found" });
}

async function handleStatic(req, res, url) {
  let reqPath = decodeURIComponent(url.pathname);
  if (reqPath === "/") reqPath = "/index.html";
  const resolved = path.resolve(PUBLIC_DIR, `.${reqPath}`);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const data = await fsp.readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
    } else {
      await handleStatic(req, res, url);
    }
  } catch (err) {
    if (!res.headersSent) sendJson(res, 500, { error: err.message });
    else res.end();
  }
});

const listenPort = Number.isFinite(config.port) && config.port > 0 ? config.port : 4321;

server.on("error", (err) => {
  if (err.code === "EADDRINUSE" && !process.env.PI_GUI_PORT && listenPort === 4321) {
    server.listen(0, "127.0.0.1");
    return;
  }
  console.error(`[pi-gui] Server error: ${err.message}`);
  process.exit(1);
});

server.listen(listenPort, "127.0.0.1", () => {
  const addr = server.address();
  const url = `http://127.0.0.1:${addr.port}`;
  console.log(`pi-gui listening on ${url}`);
  console.log(`cwd: ${config.cwd}`);
  if (config.open && process.platform === "darwin") {
    execFile("open", [url], () => {});
  } else if (config.open && process.platform === "linux") {
    execFile("xdg-open", [url], () => {});
  }
});

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close();
  await bridge.stop();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
