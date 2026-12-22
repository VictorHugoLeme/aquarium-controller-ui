import { Pool } from "pg";

// Pool único por instância (reaproveitado entre invocações quentes no Vercel).
// Use a connection string do pooler do Supabase (porta 6543) em DATABASE_URL.
const globalForPg = globalThis as unknown as { pgPool?: Pool };

export function getPool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!globalForPg.pgPool) {
    globalForPg.pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 3,
      idleTimeoutMillis: 10_000,
    });
  }
  return globalForPg.pgPool;
}
