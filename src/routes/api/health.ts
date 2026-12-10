import { createFileRoute } from "@tanstack/react-router";

import { db } from "@/lib/db.server";

// GET /api/health: proves the server can reach Neon Postgres. Reports reachability and latency only.
export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const started = Date.now();
        try {
          const rows = await db()`select 1 as ok`;
          return Response.json(
            {
              ok: rows[0]?.["ok"] === 1,
              database: "neon-postgres",
              latencyMs: Date.now() - started,
            },
            { headers: { "cache-control": "no-store" } },
          );
        } catch (error) {
          console.error("Database health check failed", error);
          return Response.json(
            { ok: false, database: "neon-postgres", error: "Database unreachable" },
            { status: 503, headers: { "cache-control": "no-store" } },
          );
        }
      },
    },
  },
});
