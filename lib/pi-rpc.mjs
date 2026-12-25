import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";

/**
 * Strict LF-delimited JSONL bridge over `pi --mode rpc`.
 * Intentionally avoids Node's `readline` because readline also splits on
 * U+2028 / U+2029, which are valid inside JSON strings.
 */
export class PiRpcBridge extends EventEmitter {
  constructor(options = {}) {
    super();
    this.cwd = options.cwd || process.cwd();
    this.piBin = options.piBin || process.env.PI_BIN || "pi";
    this.extraArgs = Array.isArray(options.extraArgs) ? options.extraArgs : [];
    this.child = null;
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = Buffer.alloc(0);
    this.stderrLines = [];
    this.maxStderrLines = 200;
    this.stopping = false;
  }

  get running() {
    return Boolean(this.child && this.child.exitCode === null && !this.child.killed);
  }

  start() {
    if (this.running) return;
    this.stopping = false;
    this.buffer = Buffer.alloc(0);
    this.stderrLines = [];

    const args = ["--mode", "rpc", ...this.extraArgs];
    const child = spawn(this.piBin, args, {
      cwd: this.cwd,
      stdio: ["pipe", "pipe", "pipe"],
      env: process.env,
    });

    this.child = child;

    child.stdout.on("data", (chunk) => this.#onStdoutChunk(chunk));
    child.stderr.on("data", (chunk) => this.#onStderrChunk(chunk));

    child.on("error", (err) => {
      this.#rejectAllPending(new Error(`Failed to start ${this.piBin}: ${err.message}`));
      this.emit("status", { type: "process_error", error: err.message });
    });

    child.on("exit", (code, signal) => {
      const reason = `pi exited (code=${code ?? "null"}, signal=${signal ?? "null"})`;
      this.#rejectAllPending(new Error(reason));
      this.child = null;
      this.emit("status", {
        type: "process_exit",
        code,
        signal,
        expected: this.stopping,
        stderrTail: this.stderrLines.slice(-10),
      });
    });

    this.emit("status", {
      type: "process_start",
      cwd: this.cwd,
      pid: child.pid,
      args,
    });
  }

  #onStdoutChunk(chunk) {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;

    while (true) {
      const newlineIndex = this.buffer.indexOf(0x0a); // LF only
      if (newlineIndex === -1) break;

      let lineEnd = newlineIndex;
      if (lineEnd > 0 && this.buffer[lineEnd - 1] === 0x0d) {
        lineEnd -= 1; // strip optional CR
      }

      const line = this.buffer.subarray(0, lineEnd).toString("utf8");
      this.buffer = this.buffer.subarray(newlineIndex + 1);

      if (!line.trim()) continue;
      this.#handleLine(line);
    }
  }

  #onStderrChunk(chunk) {
    const text = chunk.toString("utf8");
    const lines = text.split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      this.stderrLines.push(line);
      if (this.stderrLines.length > this.maxStderrLines) {
        this.stderrLines.shift();
      }
      this.emit("stderr", line);
    }
  }

  #handleLine(line) {
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      this.emit("stderr", `[pi-gui] non-JSON stdout ignored: ${line.slice(0, 200)}`);
      return;
    }

    if (record.type === "response") {
      if (record.id && this.pending.has(record.id)) {
        const entry = this.pending.get(record.id);
        this.pending.delete(record.id);
        clearTimeout(entry.timer);
        if (record.success) {
          entry.resolve(record);
        } else {
          entry.reject(new Error(record.error || `Command ${record.command} failed`));
        }
        return;
      }
      // Uncorrelated response (e.g., parse error)
      this.emit("event", record);
      return;
    }

    this.emit("event", record);
  }

  sendCommand(command, timeoutMs = 60_000) {
    if (!this.running || !this.child?.stdin?.writable) {
      return Promise.reject(new Error("Pi RPC process is not running"));
    }

    const id = command.id || `req-${this.nextId++}`;
    const payload = { ...command, id };
    const encoded = `${JSON.stringify(payload)}\n`;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.pending.has(id)) return;
        this.pending.delete(id);
        reject(new Error(`RPC timeout after ${timeoutMs}ms for ${command.type}`));
      }, timeoutMs);

      this.pending.set(id, { resolve, reject, timer });

      const ok = this.child.stdin.write(encoded, "utf8", (err) => {
        if (err && this.pending.has(id)) {
          clearTimeout(timer);
          this.pending.delete(id);
          reject(err);
        }
      });

      if (!ok) {
        this.child.stdin.once("drain", () => {});
      }
    });
  }

  sendRaw(record) {
    if (!this.running || !this.child?.stdin?.writable) {
      throw new Error("Pi RPC process is not running");
    }
    this.child.stdin.write(`${JSON.stringify(record)}\n`, "utf8");
  }

  #rejectAllPending(err) {
    for (const [, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    this.pending.clear();
  }

  async stop(graceMs = 3000) {
    this.stopping = true;
    if (!this.child) return;
    const child = this.child;

    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(killTimer);
        resolve();
      };

      child.once("exit", done);

      try {
        if (child.stdin?.writable) child.stdin.end();
      } catch {
        // ignore
      }
      try {
        child.kill("SIGTERM");
      } catch {
        done();
        return;
      }

      const killTimer = setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch {
          // ignore
        }
        done();
      }, graceMs);
    });
  }
}
