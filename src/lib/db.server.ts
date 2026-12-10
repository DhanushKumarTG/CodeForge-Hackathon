import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let client: NeonQueryFunction<false, false> | undefined;

/**
 * Neon Postgres over HTTP, for one-shot queries from server code. Uses the pooled DATABASE_URL.
 * Created on first use so the app builds and the landing page renders without a database.
 * Server-only: never import this from a component.
 */
export function db() {
  if (!client) {
    const url = process.env["DATABASE_URL"];
    if (!url)
      throw new Error("DATABASE_URL is not set. Run `neon env pull` or add it to .env.local.");
    client = neon(url);
  }
  return client;
}
