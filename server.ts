import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express from "express";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = parseInt(process.env.PORT || "3000", 10);
const BACKEND_HOST = "127.0.0.1";
const BACKEND_PORT = parseInt(process.env.BACKEND_PORT || "8001", 10);
const BACKEND_DIR = path.resolve(__dirname, "backend");

function resolvePythonBin(): string {
  const candidates = [
    path.join(BACKEND_DIR, ".venv", "bin", "python"),
    path.join(BACKEND_DIR, ".venv", "bin", "python3"),
    path.join(BACKEND_DIR, ".venv", "Scripts", "python.exe"),
    path.join(BACKEND_DIR, ".venv", "Scripts", "python"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return process.platform === "win32" ? "python" : "python3";
}

function startBackend(): ChildProcess {
  const pythonBin = resolvePythonBin();
  const proc = spawn(
    pythonBin,
    ["-m", "uvicorn", "app.main:app", "--host", BACKEND_HOST, "--port", String(BACKEND_PORT)],
    {
      cwd: BACKEND_DIR,
      env: { ...process.env },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  proc.stdout?.on("data", (chunk) => {
    process.stdout.write(`[fastapi] ${chunk}`);
  });
  proc.stderr?.on("data", (chunk) => {
    process.stderr.write(`[fastapi] ${chunk}`);
  });

  proc.on("exit", (code) => {
    if (code !== null && code !== 0) {
      console.error(`[fastapi] exited with code ${code}`);
    }
  });

  return proc;
}

async function waitForBackend(timeoutMs = 20000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await new Promise<boolean>((resolve) => {
      const req = http.get(
        `http://${BACKEND_HOST}:${BACKEND_PORT}/api/health`,
        (res) => {
          res.resume();
          resolve(res.statusCode === 200);
        }
      );
      req.on("error", () => resolve(false));
      req.setTimeout(1000, () => {
        req.destroy();
        resolve(false);
      });
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  console.warn("[server] FastAPI backend did not respond before timeout; continuing anyway.");
}

async function createServer() {
  const backendProc = startBackend();

  const cleanup = () => {
    if (!backendProc.killed) {
      backendProc.kill("SIGTERM");
    }
  };
  process.on("SIGINT", () => {
    cleanup();
    process.exit(0);
  });
  process.on("SIGTERM", () => {
    cleanup();
    process.exit(0);
  });
  process.on("exit", cleanup);

  await waitForBackend();

  const app = express();

  // Reverse proxy all /api/* requests directly to FastAPI
  app.use("/api", (req, res) => {
    const targetPath = req.originalUrl;
    const proxyReq = http.request(
      {
        hostname: BACKEND_HOST,
        port: BACKEND_PORT,
        path: targetPath,
        method: req.method,
        headers: {
          ...req.headers,
          host: `${BACKEND_HOST}:${BACKEND_PORT}`,
        },
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res, { end: true });
      }
    );

    proxyReq.on("error", (err) => {
      if (!res.headersSent) {
        res.status(502).json({ detail: `Backend service unavailable: ${err.message}` });
      }
    });

    req.pipe(proxyReq, { end: true });
  });

  if (process.env.NODE_ENV === "production") {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`VerifiFlow AI server running at http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start VerifiFlow AI server:", err);
  process.exit(1);
});
