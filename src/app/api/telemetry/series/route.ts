import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";
import { verifyRequestAuth } from "@/lib/auth";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

export async function GET(req: NextRequest) {
  if (!verifyRequestAuth(req)) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "DATABASE_URL não configurada no servidor" },
      { status: 503 }
    );
  }

  const rangeParam = req.nextUrl.searchParams.get("range") || "24h";
  const intervalMap: Record<string, string> = {
    "12h": "12 hours",
    "24h": "24 hours",
    "7d": "7 days",
    "30d": "30 days",
    "90d": "90 days",
  };
  const lookback = intervalMap[rangeParam] || "24 hours";

  try {
    const { rows } = await pool.query(
      `
      WITH bucketed AS (
        SELECT
          recorded_at,
          temp,
          brilho,
          filtro,
          co2,
          aquecedor,
          chiller,
          CASE
            WHEN recorded_at >= NOW() - INTERVAL '12 hours' THEN 30
            WHEN recorded_at >= NOW() - INTERVAL '24 hours' THEN 120
            WHEN recorded_at >= NOW() - INTERVAL '7 days'   THEN 600
            ELSE 3600
          END AS step_sec
        FROM telemetry
        WHERE recorded_at >= NOW() - $1::INTERVAL
      )
      SELECT DISTINCT ON (step_sec, (FLOOR(EXTRACT(EPOCH FROM recorded_at) / step_sec))::BIGINT)
        recorded_at,
        temp,
        brilho,
        filtro,
        co2,
        aquecedor,
        chiller
      FROM bucketed
      ORDER BY
        step_sec,
        (FLOOR(EXTRACT(EPOCH FROM recorded_at) / step_sec))::BIGINT DESC,
        recorded_at DESC
      `,
      [lookback]
    );

    const points = rows
      .sort(
        (a, b) =>
          new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
      )
      .map((r) => ({
        recordedAt: new Date(r.recorded_at).toISOString(),
        temp: Number(r.temp),
        brilho: Number(r.brilho),
        filtro: Boolean(r.filtro),
        co2: Boolean(r.co2),
        aquecedor: Boolean(r.aquecedor),
        chiller: Boolean(r.chiller),
      }));

    return NextResponse.json(
      { range: rangeParam, points },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Erro ao consultar série histórica no Supabase" },
      { status: 500 }
    );
  }
}