import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export async function POST(req: NextRequest) {
  const apiKey = process.env.TELEMETRY_API_KEY;
  if (apiKey && req.headers.get("x-api-key") !== apiKey) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const pool = getPool();
  if (!pool) {
    return NextResponse.json({ error: "Banco não configurado" }, { status: 503 });
  }

  try {
    const text = await req.text();
    const body = text ? JSON.parse(text) : {};

    // Sensor em falha: o ESP reporta temp desatualizada/0. Não grava para não poluir o gráfico.
    if (body.sensorOk === false) {
      return NextResponse.json({ ok: true, skipped: "sensor_fail" }, { status: 202 });
    }
    // Demo rápida: brilho acelerado não representa o aquário; não grava no histórico.
    if (body.demo === true) {
      return NextResponse.json({ ok: true, skipped: "demo" }, { status: 202 });
    }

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
    // Detalhes só no log do servidor; não expõe erro do banco ao chamador
    console.error("[telemetry/ingest]", err);
    return NextResponse.json({ error: "Erro ao gravar telemetria" }, { status: 500 });
  }
}