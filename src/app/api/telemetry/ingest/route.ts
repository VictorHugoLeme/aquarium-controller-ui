// Exemplo em Next.js App Router (src/app/api/telemetry/ingest/route.ts)
// Requer: npm install pg @types/pg
import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function POST(req: NextRequest) {
  const apiKey = process.env.TELEMETRY_API_KEY;
  if (apiKey && req.headers.get("x-api-key") !== apiKey) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  try {
    const body = await req.json();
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
  } catch {
    return NextResponse.json({ error: "Erro ao gravar telemetria" }, { status: 500 });
  }
}