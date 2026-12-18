import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

export async function POST(req: NextRequest) {
  const apiKey = process.env.TELEMETRY_API_KEY;
  if (apiKey && req.headers.get("x-api-key") !== apiKey) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "Erro ao gravar telemetria", detail: "DATABASE_URL ausente" },
      { status: 500 }
    );
  }

  try {
    const text = await req.text();
    const body = text ? JSON.parse(text) : {};

    const { rows } = await pool.query(
      `INSERT INTO telemetry (temp, brilho, filtro, co2, aquecedor, chiller)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, recorded_at`,
      [
        Number(body.temp ?? 0),
        Number(body.brilho ?? 0),
        Boolean(body.filtro ?? true),
        Boolean(body.co2 ?? false),
        Boolean(body.aquecedor ?? false),
        Boolean(body.chiller ?? false),
      ]
    );
    return NextResponse.json({ ok: true, ...rows[0] }, { status: 201 });
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: "Erro ao gravar telemetria", detail },
      { status: 500 }
    );
  }
}