import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { session } from "./routes/session";
import { audio } from "./routes/audio";
import { conversation } from "./routes/conversation";
import { getStats } from "../scheduler";

const app = new Hono();

// Middleware
app.use("*", logger());
app.use(
  "*",
  cors({
    origin: (origin) => {
      // Allow localhost, LAN IPs, and no origin (same-origin requests)
      if (!origin) return true;
      if (origin.includes("localhost")) return origin;
      if (origin.match(/^https?:\/\/192\.168\.\d+\.\d+/)) return origin;
      if (origin.match(/^https?:\/\/10\.\d+\.\d+\.\d+/)) return origin;
      if (origin.match(/^https?:\/\/172\.(1[6-9]|2\d|3[01])\.\d+\.\d+/)) return origin;
      return false;
    },
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type"],
  })
);

// Health check
app.get("/api/health", (c) => {
  return c.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Status endpoint
app.get("/api/status", (c) => {
  const stats = getStats();
  return c.json({
    ...stats,
    timestamp: new Date().toISOString(),
  });
});

// Mount routes
app.route("/api/session", session);
app.route("/api/audio", audio);
app.route("/api/conversation", conversation);

// 404 handler
app.notFound((c) => {
  return c.json({ error: "Not found" }, 404);
});

// Error handler
app.onError((err, c) => {
  console.error("Server error:", err);
  return c.json({ error: "Internal server error" }, 500);
});

export { app };

// Start server function
export function startServer(port: number = 3000): void {
  console.log(`API server starting on port ${port}...`);

  Bun.serve({
    port,
    hostname: "0.0.0.0", // Listen on all interfaces for LAN access
    fetch: app.fetch,
  });

  console.log(`API server running at http://0.0.0.0:${port}`);
}
